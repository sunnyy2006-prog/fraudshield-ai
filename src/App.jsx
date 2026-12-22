import { useEffect, useMemo, useState } from 'react';
import { SAMPLES, analyze, levelForScore, redact } from './engine.js';

// ---------------------------------------------------------------
// FraudShield AI
// Hindi/Hinglish UPI, WhatsApp aur SMS scam detector.
// 1) Turant local scan: transparent rule-based score (0-100),
//    red flags Hinglish me, link check — bina internet ke bhi.
// 2) AI deep check: backend (/api/analyze, Gemini) scam ki type,
//    explanation aur safe steps deta hai. Backend band ho to
//    local result hi final rehta hai.
// ---------------------------------------------------------------

const LEVEL_INFO = {
  safe: { label: 'Safe lag raha hai', emoji: '✅', advice: 'Koi bada red flag nahi mila. Phir bhi link par click karne se pehle sender aur domain ek baar check kar lo.' },
  suspicious: { label: 'Suspicious hai', emoji: '⚠️', advice: 'Kuch red flags mile hain. Link mat kholo, paisa mat bhejo. Company/bank ki official app ya website se khud verify karo.' },
  danger: { label: 'Dangerous — scam lag raha hai', emoji: '🚨', advice: 'Ye scam ke pattern se match karta hai. Link mat kholo, OTP/PIN bilkul mat do, number block karo. Paisa ja chuka hai to turant 1930 par call karo.' },
};

function load(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [input, setInput] = useState('');
  const [result, setResult] = useState(null);
  const [ai, setAi] = useState(null); // { state: 'loading'|'done'|'offline', data }
  const [copied, setCopied] = useState('');
  const [history, setHistory] = useState(() => load('fs-history', []));

  useEffect(() => {
    try {
      localStorage.setItem('fs-history', JSON.stringify(history));
    } catch {
      // storage full/blocked — history optional hai
    }
  }, [history]);

  // Final score: rule score aur AI score me se jo zyada khatra dikhaye.
  const finalScore = useMemo(() => {
    if (!result) return 0;
    if (ai?.state === 'done') return Math.max(result.score, ai.data.aiScore);
    return result.score;
  }, [result, ai]);
  const finalLevel = levelForScore(finalScore);

  const warning = useMemo(() => {
    if (!result) return '';
    return `⚠️ FraudShield AI warning: Ye message ${finalScore}/100 risk score ke saath "${LEVEL_INFO[finalLevel].label}" paya gaya${ai?.state === 'done' ? ` (${ai.data.scamType})` : ''}. Link mat kholo, OTP/PIN kisi ko mat do. Shak ho to cybercrime helpline 1930 par call karo.`;
  }, [result, finalScore, finalLevel, ai]);

  async function check(text) {
    const local = analyze(text);
    setResult(local);
    setCopied('');
    if (!local) {
      setAi(null);
      return;
    }
    setHistory((h) =>
      [
        {
          at: Date.now(),
          score: local.score,
          level: local.level,
          snippet: text.trim().slice(0, 90),
          text: text.trim(),
        },
        ...h,
      ].slice(0, 10),
    );

    // AI deep check background me — local result turant dikhta hai.
    setAi({ state: 'loading' });
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 35000);
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: redact(text),
          ruleScore: local.score,
          ruleFlags: local.flags,
        }),
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error('ai offline');
      const data = await res.json();
      setAi({ state: 'done', data });
    } catch {
      setAi({ state: 'offline' });
    }
  }

  function speakWarning() {
    if (!('speechSynthesis' in window) || !result) return;
    window.speechSynthesis.cancel();
    const text = `${LEVEL_INFO[finalLevel].label}. Risk score ${finalScore} by 100. ${LEVEL_INFO[finalLevel].advice}`;
    const utter = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const voice =
      voices.find((v) => v.lang === 'hi-IN') ||
      voices.find((v) => v.lang && v.lang.startsWith('hi')) ||
      voices.find((v) => v.lang === 'en-IN') ||
      null;
    utter.lang = voice ? voice.lang : 'hi-IN';
    if (voice) utter.voice = voice;
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  }

  async function copyText(text, tag) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(tag);
    } catch {
      setCopied('');
    }
  }

  return (
    <div className="app">
      <header className="hero">
        <div className="shield" aria-hidden="true">🛡️</div>
        <h1>FraudShield AI</h1>
        <p>Scam message yahan paste karo — turant risk score, phir AI deep check, sab Hinglish me.</p>
      </header>

      <main>
        <section className="card">
          <label htmlFor="msg">Shak wala message paste karo</label>
          <textarea
            id="msg"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Jaise: Dear customer, aapka account band ho jayega, turant KYC update karein…"
            rows={5}
            maxLength={4000}
          />
          <div className="row">
            <button className="primary" disabled={!input.trim()} onClick={() => check(input)}>
              🛡️ Check karo
            </button>
            {input && (
              <button
                className="ghost"
                onClick={() => {
                  setInput('');
                  setResult(null);
                  setAi(null);
                }}
              >
                Saaf karo
              </button>
            )}
            <span className="muted">{input.length}/4000</span>
          </div>
          <p className="privacy">
            🔒 Pehla scan tumhare phone par hi hota hai. AI deep check me message backend par jata hai,
            lekin OTP/phone/account number pehle chhupa diye jate hain.
          </p>
          <div className="chips">
            {SAMPLES.map((s) => (
              <button
                key={s.label}
                onClick={() => {
                  setInput(s.text);
                  check(s.text);
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </section>

        {result && (
          <section className={`card result ${finalLevel}`} aria-live="polite">
            <div className="score-row">
              <div className="score">{finalScore}<span>/100</span></div>
              <div>
                <h2>{LEVEL_INFO[finalLevel].emoji} {LEVEL_INFO[finalLevel].label}</h2>
                <p className="muted">
                  Local scan: {result.score}/100
                  {ai?.state === 'done' && ` · AI deep check: ${ai.data.aiScore}/100`}
                  {ai?.state === 'loading' && ' · AI deep check chal raha hai…'}
                </p>
              </div>
            </div>
            <div className="meter">
              <div className={`fill ${finalLevel}`} style={{ width: `${finalScore}%` }} />
            </div>

            {ai?.state === 'loading' && (
              <p className="ai-loading">🤖 AI message ko gehrai se check kar raha hai…</p>
            )}
            {ai?.state === 'done' && (
              <div className="ai-panel">
                <h3>🤖 AI deep check: {ai.data.scamType}</h3>
                {ai.data.explanation && <p>{ai.data.explanation}</p>}
                {ai.data.safeSteps.length > 0 && (
                  <>
                    <h4>Abhi ye karo:</h4>
                    <ol>
                      {ai.data.safeSteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </>
                )}
              </div>
            )}
            {ai?.state === 'offline' && (
              <p className="muted">AI deep check abhi uplabdh nahi hai — upar wala local result hi final hai.</p>
            )}

            {result.flags.length > 0 ? (
              <>
                <h3>Red flags mile:</h3>
                <ul>
                  {result.flags.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p>Local scan me koi red flag nahi mila.</p>
            )}

            {result.links.length > 0 && (
              <>
                <h3>Link check:</h3>
                <ul className="links">
                  {result.links.map((link, i) => (
                    <li key={i}>
                      <strong>{link.host}</strong> — {link.risky ? '🚨 ' : '✅ '}{link.verdict}
                    </li>
                  ))}
                </ul>
              </>
            )}

            <p className="advice">{LEVEL_INFO[finalLevel].advice}</p>
            <div className="actions">
              <button onClick={() => copyText(warning, 'warning')}>
                {copied === 'warning' ? '✓ Copy ho gaya' : '📋 Family warning copy karo'}
              </button>
              <a
                className="action-link"
                href={`https://wa.me/?text=${encodeURIComponent(warning)}`}
                target="_blank"
                rel="noreferrer"
              >
                💬 WhatsApp par bhejo
              </a>
              <button onClick={speakWarning}>🔊 Warning suno</button>
              <a className="action-link danger-link" href="tel:1930">📞 1930 par call karo</a>
            </div>
          </section>
        )}

        {history.length > 0 && (
          <section className="card">
            <div className="row spread">
              <h2>🕘 Pichhle checks</h2>
              <button className="ghost" onClick={() => setHistory([])}>History saaf karo</button>
            </div>
            <ul className="history">
              {history.map((h, i) => (
                <li key={`${h.at}-${i}`}>
                  <button
                    onClick={() => {
                      setInput(h.text);
                      check(h.text);
                    }}
                  >
                    <span className={`badge ${h.level}`}>{h.score}/100</span>
                    <span className="snippet">{h.snippet}…</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="card">
          <h2>Scam se bachne ke 5 niyam</h2>
          <ol>
            <li>OTP aur UPI PIN kisi ko mat do — bank bhi nahi maangta.</li>
            <li>Link message se mat kholo; official app khud kholo.</li>
            <li>Paisa lene ke liye PIN kabhi nahi lagta, QR scan se paisa jaata hai.</li>
            <li>Job ke liye pehle paisa maange to wo fraud hai.</li>
            <li>Fraud ho jaye to turant <strong>1930</strong> par call karo aur{' '}
              <a href="https://cybercrime.gov.in" target="_blank" rel="noreferrer">cybercrime.gov.in</a>{' '}
              par report karo.</li>
          </ol>
        </section>
      </main>

      <footer>
        <p>
          Built by <strong>Sudhanshu Tomar</strong> ·{' '}
          <a href="https://github.com/sunnyy2006-prog/fraudshield-ai" target="_blank" rel="noreferrer">GitHub</a>
          {' · '}
          <a href="https://www.sudhanshu.engineer" target="_blank" rel="noreferrer">Portfolio</a>
        </p>
        <p>Ye tool madad ke liye hai — final faisla apni samajh se lo.</p>
      </footer>
    </div>
  );
}
