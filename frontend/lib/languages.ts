// All 22 official Indian languages plus English, each shown in its own script.
// `ready: true` languages have a full translation file (rollout stage 1).
export type LangCode = "en" | "ta" | "hi";

export const LANGUAGES: { code: string; native: string; english: string; ready: boolean; dir?: "rtl" }[] = [
  { code: "en", native: "English", english: "English", ready: true },
  { code: "ta", native: "தமிழ்", english: "Tamil", ready: true },
  { code: "hi", native: "हिन्दी", english: "Hindi", ready: true },
  { code: "te", native: "తెలుగు", english: "Telugu", ready: false },
  { code: "kn", native: "ಕನ್ನಡ", english: "Kannada", ready: false },
  { code: "ml", native: "മലയാളം", english: "Malayalam", ready: false },
  { code: "mr", native: "मराठी", english: "Marathi", ready: false },
  { code: "bn", native: "বাংলা", english: "Bengali", ready: false },
  { code: "gu", native: "ગુજરાતી", english: "Gujarati", ready: false },
  { code: "or", native: "ଓଡ଼ିଆ", english: "Odia", ready: false },
  { code: "pa", native: "ਪੰਜਾਬੀ", english: "Punjabi", ready: false },
  { code: "as", native: "অসমীয়া", english: "Assamese", ready: false },
  { code: "ur", native: "اردو", english: "Urdu", ready: false, dir: "rtl" },
  { code: "brx", native: "बड़ो", english: "Bodo", ready: false },
  { code: "doi", native: "डोगरी", english: "Dogri", ready: false },
  { code: "ks", native: "کٲشُر", english: "Kashmiri", ready: false, dir: "rtl" },
  { code: "kok", native: "कोंकणी", english: "Konkani", ready: false },
  { code: "mai", native: "मैथिली", english: "Maithili", ready: false },
  { code: "mni", native: "ꯃꯤꯇꯩꯂꯣꯟ", english: "Manipuri", ready: false },
  { code: "ne", native: "नेपाली", english: "Nepali", ready: false },
  { code: "sa", native: "संस्कृतम्", english: "Sanskrit", ready: false },
  { code: "sat", native: "ᱥᱟᱱᱛᱟᱲᱤ", english: "Santali", ready: false },
  { code: "sd", native: "سنڌي", english: "Sindhi", ready: false, dir: "rtl" },
];
