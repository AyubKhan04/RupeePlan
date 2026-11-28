// All 22 official Indian languages plus English, each shown in its own script.
// `ready: true` languages have a full translation file (rollout stages 1 to 3).
export type LangCode = "en" | "ta" | "hi" | "te" | "kn" | "ml" | "mr" | "bn" | "gu" | "or" | "pa" | "as" | "ur";

export const LANGUAGES: { code: string; native: string; english: string; ready: boolean; dir?: "rtl" }[] = [
  { code: "en", native: "English", english: "English", ready: true },
  { code: "ta", native: "தமிழ்", english: "Tamil", ready: true },
  { code: "hi", native: "हिन्दी", english: "Hindi", ready: true },
  { code: "te", native: "తెలుగు", english: "Telugu", ready: true },
  { code: "kn", native: "ಕನ್ನಡ", english: "Kannada", ready: true },
  { code: "ml", native: "മലയാളം", english: "Malayalam", ready: true },
  { code: "mr", native: "मराठी", english: "Marathi", ready: true },
  { code: "bn", native: "বাংলা", english: "Bengali", ready: true },
  { code: "gu", native: "ગુજરાતી", english: "Gujarati", ready: true },
  { code: "or", native: "ଓଡ଼ିଆ", english: "Odia", ready: true },
  { code: "pa", native: "ਪੰਜਾਬੀ", english: "Punjabi", ready: true },
  { code: "as", native: "অসমীয়া", english: "Assamese", ready: true },
  { code: "ur", native: "اردو", english: "Urdu", ready: true, dir: "rtl" },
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
