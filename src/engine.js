// FraudShield AI — transparent rule-based scoring engine.
// Har red flag ka ek weight hai; score unhi weights se banta hai aur
// har point ki wajah user ko Hinglish me dikhti hai. Ye engine browser
// me turant chalta hai, isliye pehla result bina internet ke bhi milta hai.

export const RULES = [
  { pattern: /\botp\b|one.?time password|verification code/i, weight: 35, flag: 'OTP/code maanga ja raha hai — bank ya company kabhi OTP nahi maangti.' },
  { pattern: /kyc|account (band|block|freeze|suspend)|band ho jayega/i, weight: 25, flag: 'Account band/KYC ka darr dikhaya ja raha hai — ye sabse common scam trick hai.' },
  { pattern: /upi pin|pin (daalo|dalo|enter)|mpin/i, weight: 35, flag: 'UPI PIN daalne ko kaha ja raha hai — PIN sirf paise BHEJNE ke liye hota hai, lene ke liye kabhi nahi.' },
  { pattern: /cashback|refund|lottery|prize|jeet|winner|inaam/i, weight: 20, flag: 'Cashback/prize/lottery ka laalach diya ja raha hai.' },
  { pattern: /turant|abhi|jaldi|urgent|aaj hi|last chance|24 ghante/i, weight: 12, flag: 'Jaldi machayi ja rahi hai taaki tum sochne ka time na lo.' },
  { pattern: /part.?time job|ghar baithe|roz ke \d+|daily income|task complete/i, weight: 22, flag: 'Part-time job / ghar baithe kamai wala pattern hai.' },
  { pattern: /registration fee|processing fee|advance|pehle .* (bhejo|pay|jama)/i, weight: 28, flag: 'Pehle paisa bhejne ko kaha ja raha hai — asli job/company kabhi pehle paisa nahi maangti.' },
  { pattern: /bit\.ly|tinyurl|cutt\.ly|rb\.gy|shorturl/i, weight: 18, flag: 'Short link hai — asli website chhupi hui hai.' },
  { pattern: /https?:\/\/[^\s]*\.(xyz|top|click|live|online|site|fun)\b/i, weight: 18, flag: 'Link ka domain ajeeb hai — bank/company aise domain use nahi karti.' },
  { pattern: /(sbi|hdfc|icici|paytm|phonepe|gpay|google pay|amazon|flipkart)[^\s]*\.(?!com|in\b)[a-z]{2,}/i, weight: 25, flag: 'Bade brand ke naam jaisa nakli domain lag raha hai.' },
  { pattern: /screen share|anydesk|teamviewer|remote access|app download karo/i, weight: 30, flag: 'Screen share / remote app download karne ko kaha ja raha hai — isse tumhara phone unke control me chala jayega.' },
  { pattern: /customer care|helpline number|is number par call/i, weight: 10, flag: 'Message me diya gaya "customer care" number nakli ho sakta hai — hamesha official app/website se number lo.' },
  { pattern: /aadhaar|pan card|card number|cvv|expiry/i, weight: 22, flag: 'Personal/financial jaankari maangi ja rahi hai.' },
  { pattern: /loan (approved|mil gaya)|pre.?approved|bina documents/i, weight: 16, flag: 'Bina documents loan ka vaada — loan app scam ka pattern hai.' },
  { pattern: /qr code.*(scan|paisa|receive)|scan karke.*(paisa|payment) (lo|milega)|collect request.*approve/i, weight: 30, flag: 'QR scan / collect request approve karke paisa lene ko kaha ja raha hai — QR scan karne se paisa jaata hai, aata nahi.' },
  { pattern: /digital arrest|police.*(giraftar|arrest)|cbi|narcotics|money laundering.*case/i, weight: 38, flag: 'Police/CBI/digital arrest ka darr dikhaya ja raha hai — asli police video call par paisa nahi maangti.' },
  { pattern: /bijli|electricity.*(bill|disconnect|kat)|meter.*disconnect/i, weight: 18, flag: 'Bijli katne ka darr dikha kar bill bharne ko kaha ja raha hai — bill hamesha official app se bharo.' },
  { pattern: /parcel|courier.*(customs|fee|charge)|customs duty/i, weight: 20, flag: 'Parcel/customs fee wala pattern hai — courier company aise link par paisa nahi maangti.' },
  { pattern: /double (paisa|money)|investment.*(guarantee|profit)|trading.*(signal|profit)|crypto.*profit/i, weight: 24, flag: 'Paisa double / guaranteed profit ka vaada hai — asli investment me guarantee kabhi nahi hoti.' },
  { pattern: /sim (upgrade|band|block)|esim|5g upgrade/i, weight: 18, flag: 'SIM upgrade/band hone ka bahana hai — isse tumhara number scammer ke paas ja sakta hai.' },
  { pattern: /account rent|bank account.*(rent|kiraya)|account use karne.*paisa/i, weight: 28, flag: 'Apna bank account kiraye par dene ko kaha ja raha hai — ye money mule fraud hai, case tum par hoga.' },
  { pattern: /gift card|google play.*code|redeem code bhejo/i, weight: 20, flag: 'Gift card/redeem code maanga ja raha hai — ye paisa wapas nahi milta.' },
];

export const SAMPLES = [
  {
    label: 'KYC band wala SMS',
    text: 'Dear customer, aapka SBI account KYC update na hone ke karan aaj band ho jayega. Turant is link par KYC update karein: http://sbi-kyc-update.xyz',
  },
  {
    label: 'UPI cashback scam',
    text: 'Badhaai ho! Aapko PhonePe par Rs 5000 cashback mila hai. Cashback lene ke liye apna UPI PIN daalo aur confirm karo. Jaldi karo, offer aaj hi khatm hoga!',
  },
  {
    label: 'Part-time job scam',
    text: 'Ghar baithe part-time job! Roz ke 3000-5000 kamao, sirf task complete karo. Shuru karne ke liye 499 registration fee bhejo. WhatsApp par sampark karo.',
  },
  {
    label: 'Digital arrest scam',
    text: 'Main CBI officer bol raha hoon. Aapke naam par money laundering case hai, digital arrest ke liye video call par bane raho aur turant verification ke liye paisa bhejo.',
  },
  {
    label: 'QR code scam',
    text: 'Sir, main aapka purana sofa khareedna chahta hoon. Maine payment bhej diya hai, paisa receive karne ke liye ye QR code scan karke UPI PIN daalo.',
  },
  {
    label: 'Lottery prize',
    text: 'Congratulations! Aapne KBC lottery me 25 lakh jeete hain. Prize lene ke liye processing fee ke 8500 pehle jama karein.',
  },
  {
    label: 'OTP fraud message',
    text: 'Main bank se bol raha hoon. Aapke account me fraud transaction hua hai. Use rokne ke liye aapke phone par aaya OTP mujhe turant bataiye.',
  },
  {
    label: 'Asli bank alert (safe)',
    text: 'Your SBI account XX1234 was debited by Rs 250 on 21-Dec at Amazon. Available balance Rs 12,340. If not done by you, call 1800-1234.',
  },
];

const SHORTENERS = ['bit.ly', 'tinyurl.com', 'cutt.ly', 'rb.gy', 'shorturl.at', 't.co'];
const RISKY_TLDS = ['xyz', 'top', 'click', 'live', 'online', 'site', 'fun', 'buzz', 'icu'];
const BRANDS = ['sbi', 'hdfc', 'icici', 'paytm', 'phonepe', 'gpay', 'amazon', 'flipkart', 'axis', 'kotak'];

export function extractLinks(message) {
  const urls = message.match(/https?:\/\/[^\s]+|www\.[^\s]+/gi) || [];
  return urls.map((raw) => {
    const clean = raw.replace(/[).,]+$/, '');
    let host = clean.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].toLowerCase();
    const tld = host.split('.').pop();
    let verdict = 'Domain normal lag raha hai, phir bhi official app se khud kholo.';
    let risky = false;
    if (SHORTENERS.some((s) => host === s || host.endsWith(`.${s}`))) {
      verdict = 'Short link hai — asli website chhupi hai, mat kholo.';
      risky = true;
    } else if (RISKY_TLDS.includes(tld)) {
      verdict = 'Ajeeb domain hai — bank/company aisa domain use nahi karti.';
      risky = true;
    } else if (BRANDS.some((b) => host.includes(b)) && !/\.(com|in|co\.in|bank\.in)$/.test(host)) {
      verdict = 'Brand ke naam jaisa nakli domain lag raha hai.';
      risky = true;
    }
    return { url: clean, host, verdict, risky };
  });
}

export function levelForScore(score) {
  return score >= 45 ? 'danger' : score >= 20 ? 'suspicious' : 'safe';
}

export function analyze(message) {
  const text = String(message || '').trim();
  if (!text) return null;
  let score = 0;
  const flags = [];
  for (const rule of RULES) {
    if (rule.pattern.test(text)) {
      score += rule.weight;
      flags.push(rule.flag);
    }
  }
  score = Math.min(100, score);
  return { score, flags, level: levelForScore(score), links: extractLinks(text) };
}

// AI backend ko bhejne se pehle personal numbers chhupa do:
// OTP jaise code, phone number, lambe account/card number.
export function redact(message) {
  return String(message || '')
    .replace(/\b\d[\d\s-]{8,}\d\b/g, '[number chhupaya]')
    .replace(/\b\d{4,8}\b/g, '[code chhupaya]');
}
