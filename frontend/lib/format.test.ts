import { test } from "node:test";
import assert from "node:assert/strict";
import { formatINR, formatShort, parseAmount, fill } from "./format.ts";

const words = { lakh: "lakh", crore: "crore" };

test("Indian digit grouping", () => {
  assert.equal(formatINR(0), "₹0");
  assert.equal(formatINR(999), "₹999");
  assert.equal(formatINR(1000), "₹1,000");
  assert.equal(formatINR(100000), "₹1,00,000");
  assert.equal(formatINR(1234567), "₹12,34,567");
  assert.equal(formatINR(10000000), "₹1,00,00,000");
  assert.equal(formatINR(-150000), "-₹1,50,000");
});

test("lakh and crore", () => {
  assert.equal(formatShort(250000, words), "₹2.5 lakh");
  assert.equal(formatShort(12000000, words), "₹1.2 crore");
  assert.equal(formatShort(5000, words), "₹5,000");
  assert.equal(formatShort(100000, { lakh: "லட்சம்", crore: "கோடி" }), "₹1 லட்சம்");
});

test("reading typed amounts", () => {
  assert.equal(parseAmount("25,000"), 25000);
  assert.equal(parseAmount("₹ 1,00,000"), 100000);
  assert.equal(parseAmount("25 thousand rupees"), 25000);
  assert.equal(parseAmount("2 லட்சம் ரூபாய்"), 200000);
  assert.equal(parseAmount("5 हज़ार रुपये"), 5000);
  assert.equal(parseAmount("1.5 crores"), 15000000);
  assert.equal(parseAmount("10 ஆயிரம்"), 10000);
  assert.equal(parseAmount("2.5 lakh"), 250000);
  assert.equal(parseAmount("1cr"), 10000000);
  assert.equal(parseAmount("5k"), 5000);
  assert.equal(parseAmount("2 लाख"), 200000);
  assert.equal(parseAmount("abc"), null);
  assert.equal(parseAmount(""), null);
});

test("fill", () => {
  assert.equal(fill("Question {n} of {total}", { n: 2, total: 8 }), "Question 2 of 8");
  assert.equal(fill("Save {amount}", { amount: "₹5,400" }), "Save \u200E₹5,400");
});

test("parseAmount reads lakh, crore and thousand words in every supported language", () => {
  assert.equal(parseAmount("2 లక్షలు"), 200000);
  assert.equal(parseAmount("3 ಲಕ್ಷ ರೂಪಾಯಿ"), 300000);
  assert.equal(parseAmount("1.5 ലക്ഷം രൂപ"), 150000);
  assert.equal(parseAmount("5 লাখ টাকা"), 500000);
  assert.equal(parseAmount("2 કરોડ રૂપિયા"), 20000000);
  assert.equal(parseAmount("5 ଲକ୍ଷ ଟଙ୍କା"), 500000);
  assert.equal(parseAmount("3 ਲੱਖ ਰੁਪਏ"), 300000);
  assert.equal(parseAmount("20 হাজাৰ টকা"), 20000);
  assert.equal(parseAmount("2 لاکھ روپے"), 200000);
  assert.equal(parseAmount("۲۵٬۰۰۰"), 25000);
  assert.equal(parseAmount("50 హాజార్"), null);
  assert.equal(parseAmount("25 હજાર"), 25000);
  assert.equal(parseAmount("10 ಸಾವಿರ"), 10000);
  assert.equal(parseAmount("1 కోటి"), 10000000);
  assert.equal(parseAmount("3 lacs"), 300000);
});
