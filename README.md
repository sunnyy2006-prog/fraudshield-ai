# 🛡️ FraudShield AI

**Hinglish scam defence for UPI, WhatsApp & SMS — scam message check karo, bina dare.**

FraudShield AI is a Hindi/Hinglish scam-message detector built for Indian
students and families. Paste any suspicious UPI, WhatsApp or SMS message and
get a **risk score (0–100)**, the **red flags explained in Hinglish**, an
**AI deep check** (scam type, explanation, safe steps) and a **copyable
family warning** — with the cybercrime helpline **1930** one tap away.

Built by **Sudhanshu Tomar**, B.Tech CSE (AI & ML) student.

## ✨ Features

- **Turant local scan** — 25 weighted red-flag rules run in the browser:
  OTP/PIN requests, KYC/account-block threats, cashback & lottery lures,
  part-time job scams, advance-fee fraud, QR-code scams, digital-arrest
  threats, short links, lookalike brand domains, screen-share traps,
  loan scams, investment-doubling, SIM-upgrade, money-mule, nakli APK and
  like/subscribe task traps.
- **AI deep check** — a Vercel serverless backend (`/api/analyze`) asks
  Gemini for the scam type, an AI risk score, a Hinglish explanation and
  exact safe steps. The final score is whichever engine sees more risk.
- **Link check** — every link in the message is listed with its domain
  verdict (short link, risky TLD, lookalike brand domain).
- **Privacy first** — the local scan never leaves the device. Before the
  AI check, OTP-like codes and phone/account numbers are redacted, on
  both the frontend and the backend.
- **Family warning** — copy it or send it straight on WhatsApp; a spoken
  warning (Hindi voice) helps elders.
- **Check history** — last 10 checks saved on the device, one tap to re-run.
- **8 sample messages** — one-tap testing, including a genuine bank alert
  that correctly scores Safe.
- **Graceful fallback** — if `GEMINI_API_KEY` is not configured or Gemini
  is busy/down, `/api/analyze` still returns HTTP 200 with a transparent
  rule-based verdict (`source: "rule-based"`); if the backend is entirely
  unreachable the browser builds the same verdict itself. The UI always
  labels whether a verdict came from Gemini or from the rules — it never
  presents rules as AI, and it never blocks on a 503.

## 🛠 Tech Stack

| Layer    | Technology                                          |
| -------- | --------------------------------------------------- |
| Frontend | React 18 + Vite                                     |
| Styling  | Plain CSS — dark glassmorphism, aurora glow, 3D tilt |
| Engine   | Transparent weighted rules + Gemini AI deep check   |
| Backend  | Vercel serverless function (`api/analyze.js`)       |
| Hosting  | Vercel                                              |

> **Honest note:** the local score is a transparent rule-based system —
> every point comes from a named red flag shown to the user. The AI deep
> check is a second opinion on top, not a replacement.

## 🚀 How to Run

```bash
git clone https://github.com/sunnyy2006-prog/fraudshield-ai.git
cd fraudshield-ai
npm install
npm run dev
```

The local scan and the rule-based deep check work with no setup at all.
For the Gemini AI deep check, deploy on Vercel and add one environment
variable (Production + Preview), then redeploy:

```
GEMINI_API_KEY=<your Google AI Studio key>
```

Get a free key from [Google AI Studio](https://aistudio.google.com/apikey).
The key lives only in Vercel's environment variables — never in frontend
code, GitHub or chat. See `.env.example`.

**Verify after redeploy:** open `/api/analyze` in the browser. It returns
`{"ok":true,"aiConfigured":true,"mode":"gemini"}` when the key reached
Vercel, or `"aiConfigured":false,"mode":"rule-based-fallback"` when it did
not (the key value itself is never returned). Without a key the app still
works fully on the rule-based verdict.

## 🏗 Architecture

```
fraudshield-ai/
├── api/
│   └── analyze.js   # Gemini backend: staggered model race, JSON verdict
├── index.html
├── package.json
├── vite.config.js
└── src/
    ├── main.jsx
    ├── App.jsx      # UI: scan, AI panel, history, share, voice warning
    ├── engine.js    # 25 red-flag rules, link check, redaction, samples, fallback verdict
    └── styles.css
```

**How scoring works:** each rule is a pattern with a weight and a Hinglish
explanation. Matched weights add up (capped at 100); 45+ is Dangerous,
20–44 Suspicious, below 20 Safe. The AI deep check returns its own score;
the final score shown is the higher of the two.

**Backend speed:** the fast Gemini lite model starts first; if it has not
answered in 4 seconds the backup model starts too and the first answer
wins, with one retry on free-tier high-demand (503) errors.

## 🔮 Future Scope

- Screenshot/OCR scanning of scam messages.
- Hindi voice input for elders.
- Community-reported scam number lookup.

## 👨‍💻 Author

**Sudhanshu Tomar** — B.Tech CSE (AI & ML), Lloyd Institute of Engineering
and Technology (expected 2028)

- GitHub: [github.com/sunnyy2006-prog](https://github.com/sunnyy2006-prog)
- Portfolio: [sudhanshu.engineer](https://www.sudhanshu.engineer)
- LinkedIn: [linkedin.com/in/sudhanshu-tomar-3b922b312](https://www.linkedin.com/in/sudhanshu-tomar-3b922b312)

## 📄 License

MIT — see [LICENSE](LICENSE).
