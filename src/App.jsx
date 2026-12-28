import { useEffect, useMemo, useRef, useState } from 'react';
import { RULES, SAMPLES, analyze, fallbackVerdict, levelForScore, redact } from './engine.js';

// ---------------------------------------------------------------
// FraudShield AI — Hinglish scam defence for UPI, WhatsApp & SMS.
// 1) Turant local scan: transparent rule-based score (0-100),
//    red flags Hinglish me, link check — bina internet ke bhi.
// 2) Deep check: /api/analyze. GEMINI_API_KEY ho to Gemini verdict,
//    na ho to wahi endpoint rule-based verdict deta hai. Backend
//    bilkul band ho to browser khud rule-based verdict banata hai.
//    UI hamesha sach batata hai verdict kis source se aaya.
// ---------------------------------------------------------------

const LEVEL_INFO = {
  safe: {
    label: 'Safe lag raha hai',
    tag: 'SAFE',
    advice:
      'Koi bada red flag nahi mila. Phir bhi link par click karne se pehle sender aur domain ek baar check kar lo.',
  },
  suspicious: {
    label: 'Suspicious hai',
    tag: 'SUSPICIOUS',
    advice:
      'Kuch red flags mile hain. Link mat kholo, paisa mat bhejo. Company/bank ki official app ya website se khud verify karo.',
  },
  danger: {
    label: 'Dangerous — scam lag raha hai',
    tag: 'DANGER',
    advice:
      'Ye scam ke pattern se match karta hai. Link mat kholo, OTP/PIN bilkul mat do, number block karo. Paisa ja chuka hai to turant 1930 par call karo.',
  },
};

const RULES_OF_SAFETY = [
  ['OTP / PIN kabhi nahi', 'Bank ya company OTP aur UPI PIN kabhi nahi maangti.'],
  ['Link message se nahi', 'Official app khud kholo, message wala link mat kholo.'],
  ['QR se paisa jaata hai', 'Paisa lene ke liye PIN kabhi nahi lagta — QR scan matlab paisa gaya.'],
  ['Job ke liye pehle paisa = fraud', 'Asli company joining se pehle fee nahi maangti.'],
  ['Fraud ho to 1930', 'Turant 1930 par call karo aur cybercrime.gov.in par report karo.'],
];

function load(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

// Score ko 0 se final tak count-up karo (reduced-motion par turant).
function useCountUp(target, active) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!active) {
      setValue(0);
      return undefined;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / 750);
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, active]);
  return value;
}

// Subtle 3D tilt — sirf hover wale devices par, touch par band.
function useTilt(maxDeg = 7) {
  const ref = useRef(null);
  const onMove = (e) => {
    const el = ref.current;
    if (!el || !window.matchMedia('(hover: hover)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty('--ry', `${(x * maxDeg).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${(-y * maxDeg).toFixed(2)}deg`);
    el.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(1)}%`);
  };
  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };
  return { ref, onPointerMove: onMove, onPointerLeave: onLeave };
}

function ShieldMark({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="fs-shield" x1="6" y1="4" x2="42" y2="44">
          <stop stopColor="#38bdf8" />
          <stop offset="0.55" stopColor="#34d399" />
          <stop offset="1" stopColor="#a3e635" />
        </linearGradient>
      </defs>
      <path
        d="M24 3 40 8.5v12c0 10.6-6.8 19.4-16 24.5C14.8 39.9 8 31.1 8 20.5v-12L24 3Z"
        fill="url(#fs-shield)"
        opacity="0.16"
      />
      <path
        d="M24 3 40 8.5v12c0 10.6-6.8 19.4-16 24.5C14.8 39.9 8 31.1 8 20.5v-12L24 3Z"
        stroke="url(#fs-shield)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="m16.5 24 5.2 5.2L32 18.8"
        stroke="url(#fs-shield)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RiskGauge({ score, level }) {
  // 240° arc gauge, score ke hisaab se bharta hai.
  const r = 64;
  const circumference = 2 * Math.PI * r;
  const arc = circumference * (240 / 360);
  const filled = arc * (score / 100);
  return (
    <svg className="gauge" viewBox="0 0 160 160" role="img" aria-label={`Risk score ${score} out of 100`}>
      <circle
        cx="80" cy="80" r={r} fill="none"
        stroke="rgba(148,163,184,.16)" strokeWidth="11" strokeLinecap="round"
        strokeDasharray={`${arc} ${circumference}`}
        transform="rotate(150 80 80)"
      />
      <circle
        className={`gauge-fill ${level}`}
        cx="80" cy="80" r={r} fill="none"
        strokeWidth="11" strokeLinecap="round"
        strokeDasharray={`${filled} ${circumference}`}
        transform="rotate(150 80 80)"
      />
    </svg>
  );
}

export default function App() {
  const [input, setInput] = useState('');
  const [result, setResult] = useState(null);
  const [ai, setAi] = useState(null); // { state:'loading'|'done', data }
  const [copied, setCopied] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [history, setHistory] = useState(() => load('fs-history', []));
  const resultRef = useRef(null);
  const heroTilt = useTilt(8);
  const resultTilt = useTilt(3.5);

  useEffect(() => {
    try {
      localStorage.setItem('fs-history', JSON.stringify(history));
    } catch {
      // storage full/blocked — history optional hai
    }
  }, [history]);

  // Background orbs ke liye halka parallax.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let frame = 0;
    const onMove = (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        document.documentElement.style.setProperty('--mx', `${(e.clientX / window.innerWidth - 0.5).toFixed(3)}`);
        document.documentElement.style.setProperty('--my', `${(e.clientY / window.innerHeight - 0.5).toFixed(3)}`);
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  const finalScore = useMemo(() => {
    if (!result) return 0;
    if (ai?.state === 'done') return Math.max(result.score, ai.data.aiScore);
    return result.score;
  }, [result, ai]);
  const finalLevel = levelForScore(finalScore);
  const shownScore = useCountUp(finalScore, Boolean(result));
  const verdictSource = ai?.state === 'done' ? ai.data.source : null;
  const isGemini = verdictSource === 'gemini';

  const warning = useMemo(() => {
    if (!result) return '';
    const type = ai?.state === 'done' ? ` (${ai.data.scamType})` : '';
    return `FraudShield AI warning: Ye message ${finalScore}/100 risk score ke saath "${LEVEL_INFO[finalLevel].label}" paya gaya${type}. Link mat kholo, OTP/PIN kisi ko mat do. Shak ho to cybercrime helpline 1930 par call karo.`;
  }, [result, finalScore, finalLevel, ai]);

  async function check(text, { scroll = false } = {}) {
    const local = analyze(text);
    setResult(local);
    setCopied('');
    if (!local) {
      setAi(null);
      return;
    }
    setHistory((h) =>
      [
        { at: Date.now(), score: local.score, level: local.level, snippet: text.trim().slice(0, 90), text: text.trim() },
        ...h,
      ].slice(0, 10),
    );
    if (scroll) {
      requestAnimationFrame(() =>
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      );
    }

    setAi({ state: 'loading' });
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 35000);
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ message: redact(text), ruleScore: local.score, ruleFlags: local.flags }),
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error('backend offline');
      const data = await res.json();
      if (typeof data?.aiScore !== 'number') throw new Error('bad verdict');
      setAi({ state: 'done', data });
    } catch {
      // Backend bilkul band — browser khud rule-based verdict deta hai.
      setAi({ state: 'done', data: fallbackVerdict(text) });
    }
  }

  function speakWarning() {
    if (!('speechSynthesis' in window) || !result) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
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
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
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

  function clearAll() {
    setInput('');
    setResult(null);
    setAi(null);
    setCopied('');
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  return (
    <div className="app">
      <div className="bg" aria-hidden="true">
        <span className="orb orb-a" />
        <span className="orb orb-b" />
        <span className="orb orb-c" />
        <span className="grid-lines" />
      </div>

      <header className="nav">
        <a className="brand" href="#top" aria-label="FraudShield AI home">
          <ShieldMark size={32} />
          <span>FraudShield <em>AI</em></span>
        </a>
        <nav className="nav-links" aria-label="Page sections">
          <a href="#scanner">Scanner</a>
          <a href="#how">Kaise kaam karta hai</a>
          <a href="#rules">5 niyam</a>
        </nav>
        <a className="helpline" href="tel:1930">
          <span className="pulse-dot" aria-hidden="true" /> Cyber helpline 1930
        </a>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">Hindi / Hinglish scam defence</p>
            <h1>
              Scam message check karo,
              <span className="gradient-text"> bina dare.</span>
            </h1>
            <p className="hero-sub">
              Shak wala UPI, WhatsApp ya SMS message paste karo. Turant 0–100 risk score,
              Hinglish me red flags, shak wale link ki jaanch — aur ek deep check jo batata
              hai abhi karna kya hai.
            </p>
            <ul className="hero-points">
              <li><strong>{RULES.length}</strong> transparent red-flag rules, har point ki wajah dikhti hai</li>
              <li>OTP, phone aur account number deep check se pehle chhupaye jate hain</li>
              <li>AI band ho to bhi rule-based verdict — app kabhi atki nahi rehti</li>
            </ul>
            <div className="hero-cta">
              <a className="primary link-btn" href="#scanner">Message check karo</a>
              <button
                className="ghost"
                onClick={() => {
                  setInput(SAMPLES[0].text);
                  check(SAMPLES[0].text, { scroll: true });
                }}
              >
                Ek scam sample dekho
              </button>
            </div>
          </div>

          <div className="hero-visual" {...heroTilt}>
            <div className="shield-stage">
              <span className="ring ring-1" aria-hidden="true" />
              <span className="ring ring-2" aria-hidden="true" />
              <span className="scan-line" aria-hidden="true" />
              <ShieldMark size={132} />
              <span className="float-chip chip-a">OTP maanga? Red flag</span>
              <span className="float-chip chip-b">Nakli domain pakda</span>
              <span className="float-chip chip-c">Risk score 0–100</span>
            </div>
            <div className="stage-status">
              <span className={`status-dot ${result ? finalLevel : 'ready'}`} aria-hidden="true" />
              {result
                ? `Last scan: ${finalScore}/100 — ${LEVEL_INFO[finalLevel].label}`
                : 'Scanner ready hai — message paste karo'}
            </div>
          </div>
        </section>

        <section className="glass scanner" id="scanner">
          <div className="scanner-head">
            <div>
              <h2>Message scanner</h2>
              <p>Pehla scan tumhare device par hi hota hai — turant, bina wait kiye.</p>
            </div>
            <span className="privacy-pill">OTP / number redaction ON</span>
          </div>

          <label htmlFor="msg">Shak wala message paste karo</label>
          <div className={`textarea-wrap ${ai?.state === 'loading' ? 'scanning' : ''}`}>
            <textarea
              id="msg"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && input.trim()) check(input, { scroll: true });
              }}
              placeholder="Jaise: Dear customer, aapka account band ho jayega, turant KYC update karein…"
              rows={5}
              maxLength={4000}
            />
            <span className="char-count">{input.length}/4000</span>
          </div>

          <div className="row">
            <button className="primary" disabled={!input.trim()} onClick={() => check(input, { scroll: true })}>
              Check karo
            </button>
            {input && (
              <button className="ghost" onClick={clearAll}>Saaf karo</button>
            )}
            <span className="muted">Ctrl/⌘ + Enter se bhi scan hota hai</span>
          </div>

          <p className="privacy">
            Deep check me message backend par jata hai, lekin OTP, phone aur account number
            pehle chhupa diye jate hain — frontend par bhi, backend par bhi.
          </p>

          <div className="samples">
            <span className="samples-label">Try karo:</span>
            <div className="chips">
              {SAMPLES.map((s) => (
                <button
                  key={s.label}
                  onClick={() => {
                    setInput(s.text);
                    check(s.text, { scroll: true });
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {result && (
          <section
            ref={resultRef}
            className={`glass result ${finalLevel}`}
            aria-live="polite"
            {...resultTilt}
          >
            <div className="result-top">
              <div className="gauge-wrap">
                <RiskGauge score={shownScore} level={finalLevel} />
                <div className="gauge-center">
                  <strong>{shownScore}</strong>
                  <span>/100 risk</span>
                </div>
              </div>
              <div className="result-head">
                <span className={`level-badge ${finalLevel}`}>{LEVEL_INFO[finalLevel].tag}</span>
                <h2>{LEVEL_INFO[finalLevel].label}</h2>
                <div className="score-breakdown">
                  <span>Local scan <strong>{result.score}/100</strong></span>
                  {ai?.state === 'loading' && <span className="loading-text">Deep check chal raha hai…</span>}
                  {ai?.state === 'done' && (
                    <span>
                      {isGemini ? 'Gemini AI' : 'Rule-based deep check'}{' '}
                      <strong>{ai.data.aiScore}/100</strong>
                    </span>
                  )}
                </div>
                <div className="meter" aria-hidden="true">
                  <div className={`fill ${finalLevel}`} style={{ width: `${finalScore}%` }} />
                </div>
                <p className="advice">{LEVEL_INFO[finalLevel].advice}</p>
              </div>
            </div>

            {ai?.state === 'loading' && (
              <div className="ai-panel loading" aria-hidden="true">
                <span className="skeleton w60" />
                <span className="skeleton w90" />
                <span className="skeleton w75" />
              </div>
            )}

            {ai?.state === 'done' && (
              <div className="ai-panel">
                <div className="ai-panel-head">
                  <h3>{ai.data.scamType}</h3>
                  <span className={`source-pill ${isGemini ? 'gemini' : 'rules'}`}>
                    {isGemini ? 'Gemini AI verdict' : 'Offline rule-based verdict'}
                  </span>
                </div>
                {ai.data.explanation && <p>{ai.data.explanation}</p>}
                {!isGemini && (
                  <p className="muted">
                    AI deep check abhi uplabdh nahi hai, isliye ye verdict transparent
                    red-flag rules se bana hai — score aur wajah dono upar dikh rahe hain.
                  </p>
                )}
                {ai.data.safeSteps.length > 0 && (
                  <>
                    <h4>Abhi ye karo:</h4>
                    <ol className="steps">
                      {ai.data.safeSteps.map((step, i) => (
                        <li key={i}><span>{i + 1}</span>{step}</li>
                      ))}
                    </ol>
                  </>
                )}
              </div>
            )}

            <div className="result-grid">
              <div className="sub-panel">
                <h3>Red flags {result.flags.length > 0 && <span>({result.flags.length})</span>}</h3>
                {result.flags.length > 0 ? (
                  <ul className="flags">
                    {result.flags.map((f, i) => (
                      <li key={i} style={{ animationDelay: `${i * 70}ms` }}>{f}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="ok-text">Local scan me koi red flag nahi mila.</p>
                )}
              </div>

              <div className="sub-panel">
                <h3>Link jaanch</h3>
                {result.links.length > 0 ? (
                  <ul className="links">
                    {result.links.map((link, i) => (
                      <li key={i} className={link.risky ? 'risky' : 'ok'}>
                        <strong>{link.host}</strong>
                        <span>{link.risky ? 'Shak wala domain — ' : 'Domain normal — '}{link.verdict}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="ok-text">Message me koi link nahi hai.</p>
                )}
                <p className="muted">
                  Link safe lage tab bhi message se mat kholo — official app khud kholo.
                </p>
              </div>
            </div>

            <div className="actions">
              <button onClick={() => copyText(warning, 'warning')}>
                {copied === 'warning' ? 'Copy ho gaya ✓' : 'Family warning copy karo'}
              </button>
              <a
                className="action-link"
                href={`https://wa.me/?text=${encodeURIComponent(warning)}`}
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp par bhejo
              </a>
              <button onClick={speakWarning}>{speaking ? 'Warning roko' : 'Warning suno'}</button>
              <a className="action-link danger-link" href="tel:1930">1930 par call karo</a>
            </div>
          </section>
        )}

        <section className="how" id="how">
          <h2 className="section-title">Kaise kaam karta hai</h2>
          <div className="how-grid">
            <article className="glass how-card">
              <span className="step-num">01</span>
              <h3>Turant local scan</h3>
              <p>
                {RULES.length} weighted rules browser me hi chalte hain — OTP/PIN maang,
                KYC darr, cashback laalach, nakli domain, QR trap. Har point ki wajah
                Hinglish me dikhti hai, koi black box nahi.
              </p>
            </article>
            <article className="glass how-card">
              <span className="step-num">02</span>
              <h3>Redaction, phir deep check</h3>
              <p>
                OTP, phone aur account number chhupane ke baad message deep check ke liye
                jata hai. Gemini configured ho to AI verdict, na ho to wahi transparent
                rules ka pura verdict — source hamesha label hota hai.
              </p>
            </article>
            <article className="glass how-card">
              <span className="step-num">03</span>
              <h3>Family ko warn karo</h3>
              <p>
                Ek tap me warning copy ya WhatsApp par bhejo, Hindi voice me sunao,
                aur paisa gaya ho to 1930 helpline ek tap door hai.
              </p>
            </article>
          </div>
        </section>

        {history.length > 0 && (
          <section className="glass history-card">
            <div className="row spread">
              <h2>Pichhle checks</h2>
              <button className="ghost small" onClick={() => setHistory([])}>History saaf karo</button>
            </div>
            <p className="muted">Sirf is device par saved hai, kahin upload nahi hota.</p>
            <ul className="history">
              {history.map((h, i) => (
                <li key={`${h.at}-${i}`}>
                  <button
                    onClick={() => {
                      setInput(h.text);
                      check(h.text, { scroll: true });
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

        <section className="rules-section" id="rules">
          <h2 className="section-title">Scam se bachne ke 5 niyam</h2>
          <div className="rules-grid">
            {RULES_OF_SAFETY.map(([title, body], i) => (
              <article className="glass rule-card" key={title}>
                <span className="rule-num">{i + 1}</span>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer>
        <p>
          Built by <strong>Sudhanshu Tomar</strong> ·{' '}
          <a href="https://github.com/sunnyy2006-prog/fraudshield-ai" target="_blank" rel="noreferrer">GitHub</a>
          {' · '}
          <a href="https://www.sudhanshu.engineer" target="_blank" rel="noreferrer">Portfolio</a>
          {' · '}
          <a href="https://cybercrime.gov.in" target="_blank" rel="noreferrer">cybercrime.gov.in</a>
        </p>
        <p>Ye tool madad ke liye hai — final faisla apni samajh se lo. Shak ho to 1930.</p>
      </footer>
    </div>
  );
}
