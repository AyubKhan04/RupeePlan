import { test } from "node:test";
import assert from "node:assert/strict";
import { convertLastWord, detectScript, translitText, translitWord } from "./translit.ts";

test("Tamil", () => {
  assert.equal(translitWord("vanakkam", "ta"), "வணக்கம்".replace("ண", "ன"));
  assert.equal(translitWord("amma", "ta"), "அம்ம");
  assert.equal(translitWord("panam", "ta"), "பனம்");
  assert.equal(translitWord("tamizh", "ta"), "தமிழ்");
  assert.equal(translitWord("naan", "ta"), "நான்");
  assert.equal(translitWord("nanri", "ta"), "நன்ரி");
});

test("Hindi", () => {
  assert.equal(translitWord("namaste", "hi"), "नमस्ते");
  assert.equal(translitWord("bharat", "hi"), "भरत");
  assert.equal(translitWord("paisaa", "hi"), "पैसा");
  assert.equal(translitWord("kitna", "hi"), "कित्न");
  assert.equal(translitWord("ghar", "hi"), "घर");
});

test("Other scripts share the table", () => {
  assert.equal(translitWord("namaskara", "kn"), "ನಮಸ್ಕರ");
  assert.equal(translitWord("ammA", "te"), "అమ్మా");
  assert.equal(translitWord("kemcho", "gu"), "કેમ્ચો");
});

test("English and digits stay", () => {
  assert.equal(translitText("SIP 5000 rupees", "en"), "SIP 5000 rupees");
  assert.equal(translitText("12 lakh", "hi"), "12 लख");
});

test("convert the word before the cursor", () => {
  const r = convertLastWord("ghar ", 5, "hi");
  assert.deepEqual(r, { value: "घर ", cursor: 3 });
  assert.equal(convertLastWord("ghar", 4, "hi"), null);
  assert.equal(convertLastWord("घर ", 3, "hi"), null);
});

test("detectScript", () => {
  assert.equal(detectScript("வணக்கம் நண்பா"), "ta");
  assert.equal(detectScript("नमस्ते दोस्त"), "hi");
  assert.equal(detectScript("hello"), null);
  assert.equal(detectScript("అమ్మ నాన్న"), "te");
  assert.equal(detectScript("আমি বাংলায় কথা বলি"), "bn");
  assert.equal(detectScript("মই অসমীয়াত কথা পাতো, ৰাতিপুৱা"), "as");
});
