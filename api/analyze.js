// FraudShield AI backend — Vercel serverless function.
// The Gemini API key lives ONLY in the GEMINI_API_KEY environment variable
// on the server. It is never sent to the browser.
//
// Kaam: message ka deep check. Frontend pehle turant rule-based score
// dikhata hai; GEMINI_API_KEY ho to ye backend Gemini ki samajh jodta
// hai — scam ki type, Hinglish explanation aur safe steps. Key na ho ya
// Gemini fail ho jaye to yehi endpoint 200 ke saath transparent
// rule-based verdict deta hai (source: "rule-based"), taaki app kabhi
// 503 par atke nahi aur UI sach bata sake ki verdict AI ka hai ya rules ka.

import { fallbackVerdict } from '../src/engine.js';

const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
const UPSTREAM_TIMEOUT_MS = 25000;
const STAGGER_MS = 4000;

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

// Personal numbers AI ko bhejne se pehle chhupa do (frontend bhi karta hai,
// ye dusri safety layer hai).
function redact(message) {
  return String(message || '')
    .replace(/\b\d[\d\s-]{8,}\d\b/g, '[number chhupaya]')
    .replace(/\b\d{4,8}\b/g, '[code chhupaya]');
}

function buildBody({ message, ruleScore, ruleFlags }, withThinking) {
  const systemPrompt = [
    'You are FraudShield, an expert at detecting Indian UPI, WhatsApp and SMS scams.',
    'Analyze the message and reply ONLY with a JSON object, no markdown, with exactly these keys:',
    '"scamType" (short Hinglish name of the scam type, or "Koi scam nahi lag raha" if genuine),',
    '"aiScore" (integer 0-100, how likely this is a scam),',
    '"explanation" (2-3 short sentences in Hinglish, Roman Hindi mixed with English, explaining why),',
    '"redFlags" (array of up to 5 short Hinglish strings),',
    '"safeSteps" (array of up to 4 short Hinglish strings telling the user exactly what to do now).',
    'Be careful: genuine bank alerts (debit/credit info, balance, no link, no OTP/PIN request) are SAFE and must score low.',
    'Never ask the user to share OTP, PIN or personal details. If money may be lost, include calling 1930 in safeSteps.',
  ].join(' ');

  const userText = [
    `Message: """${message}"""`,
    `Rule-based engine score: ${ruleScore}/100.`,
    ruleFlags.length ? `Rule red flags: ${ruleFlags.join(' | ')}` : 'Rule red flags: none.',
  ].join('\n');

  const generationConfig = {
    temperature: 0.3,
    maxOutputTokens: 700,
    responseMimeType: 'application/json',
  };
  if (withThinking) {
    generationConfig.thinkingConfig = { thinkingLevel: 'low' };
  }

  return {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userText }] }],
    generationConfig,
  };
}

async function attempt({ apiKey, model, body, controllers }) {
  const controller = new AbortController();
  controllers.push(controller);
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      },
    );
  } catch {
    clearTimeout(timer);
    throw { status: 0, message: '' };
  }
  if (!response.ok) {
    clearTimeout(timer);
    let message = '';
    try {
      const errBody = await response.clone().json();
      message = String(errBody?.error?.message || '').slice(0, 300);
    } catch {
      message = '';
    }
    throw { status: response.status, message };
  }
  return { response, controller, timer };
}

// Staggered race: lite model pehle, 4 second me jawab na aaye to backup
// model bhi shuru; jo pehle jawab de wahi jeet-ta hai. 503 par ek retry,
// thinking option reject (400) ho to bina uske retry.
async function acquire({ apiKey, message, ruleScore, ruleFlags }) {
  let withThinking = true;
  let retried503 = false;
  let lastError = { status: 0, message: '' };

  for (;;) {
    const body = buildBody({ message, ruleScore, ruleFlags }, withThinking);
    const controllers = [];
    const errors = [];
    const launch = (model) =>
      attempt({ apiKey, model, body, controllers }).catch((e) => {
        errors.push(e);
        throw e;
      });

    const first = launch(MODELS[0]);
    let winner = null;
    const firstOutcome = await Promise.race([
      first.then(
        (r) => ({ ok: true, result: r }),
        () => ({ ok: false }),
      ),
      delay(STAGGER_MS).then(() => ({ ok: false, pending: true })),
    ]);

    if (firstOutcome.ok) {
      winner = firstOutcome.result;
    } else {
      const second = launch(MODELS[1]);
      try {
        winner = await Promise.any([first, second]);
      } catch {
        winner = null;
      }
    }

    if (winner) {
      for (const c of controllers) {
        if (c !== winner.controller) c.abort();
      }
      return winner;
    }

    lastError = errors[errors.length - 1] || lastError;
    if (withThinking && errors.some((e) => e.status === 400)) {
      withThinking = false;
      continue;
    }
    if (!retried503 && errors.some((e) => e.status === 503)) {
      retried503 = true;
      await delay(2000);
      continue;
    }
    throw lastError;
  }
}

function cleanResult(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const aiScore = Math.max(0, Math.min(100, Math.round(Number(raw.aiScore) || 0)));
  const strings = (value, max) =>
    (Array.isArray(value) ? value : [])
      .map((v) => String(v || '').trim())
      .filter(Boolean)
      .slice(0, max);
  return {
    scamType: String(raw.scamType || 'AI analysis').slice(0, 120),
    aiScore,
    explanation: String(raw.explanation || '').slice(0, 600),
    redFlags: strings(raw.redFlags, 5),
    safeSteps: strings(raw.safeSteps, 4),
  };
}

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');
  const apiKey = process.env.GEMINI_API_KEY;

  // Health check: redeploy ke baad browser me /api/analyze kholkar
  // confirm kar sakte ho ki key Vercel tak pahunchi ya nahi.
  // Key ki value kabhi return nahi hoti, sirf hai ya nahi.
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      service: 'FraudShield AI analyze',
      aiConfigured: Boolean(apiKey),
      mode: apiKey ? 'gemini' : 'rule-based-fallback',
    });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { message, ruleScore = 0, ruleFlags = [] } = req.body || {};
  if (!message || typeof message !== 'string' || !message.trim() || message.length > 4000) {
    return res.status(400).json({ error: 'Invalid message' });
  }

  // Key nahi hai to bhi pura verdict do — rule-based, sach ke saath.
  if (!apiKey) {
    // Verdict message ko echo nahi karta, isliye rules original text par
    // chalte hain (redaction sirf Gemini ko bhejne se pehle hoti hai).
    return res.status(200).json(fallbackVerdict(message));
  }

  let acquired;
  try {
    acquired = await acquire({
      apiKey,
      message: redact(message),
      ruleScore: Math.max(0, Math.min(100, Number(ruleScore) || 0)),
      ruleFlags: (Array.isArray(ruleFlags) ? ruleFlags : []).slice(0, 10),
    });
  } catch {
    // Gemini busy/down hai — user ko error nahi, rule-based verdict do.
    return res.status(200).json(fallbackVerdict(message));
  }

  try {
    const data = await acquired.response.json();
    const text =
      data?.candidates?.[0]?.content?.parts
        ?.filter((p) => p && !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('') || '';
    const parsed = cleanResult(JSON.parse(text.replace(/```json|```/g, '').trim()));
    if (!parsed) return res.status(200).json(fallbackVerdict(message));
    return res.status(200).json({ ...parsed, source: 'gemini' });
  } catch {
    return res.status(200).json(fallbackVerdict(message));
  } finally {
    clearTimeout(acquired.timer);
  }
}
