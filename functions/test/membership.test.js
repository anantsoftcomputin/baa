const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeLM, normalizePhone } = require("../membership");
const { eventTotal } = require("../payments");

test("LM numbers accept display variations without accepting Firestore paths", () => {
  for (const value of ["648", "lm-648", "LM 00648", " LM648 "]) assert.equal(normalizeLM(value), "LM-648");
  for (const value of [null, 648, "LM-0", "LM-1/other", "../users/a", "LM-1.5"]) assert.equal(normalizeLM(value), null);
});
test("phone normalization preserves international country codes", () => {
  assert.equal(normalizePhone("9824043372"), "+919824043372");
  assert.equal(normalizePhone("+91 98240-43372"), "+919824043372");
  assert.equal(normalizePhone("0091 9824043372"), "+919824043372");
  assert.equal(normalizePhone("+1 (434) 548-2039"), "+14345482039");
  assert.equal(normalizePhone("\u202a+254\u00a0712215637\u202c"), "+254712215637");
  assert.equal(normalizePhone("+63 09178381167"), "+639178381167");
  for (const value of [null, "", "123", "call 9824043372", "a".repeat(100)]) assert.equal(normalizePhone(value), null);
});
test("reunion discount starts with 2011 and spouse fee stays the same", () => {
  const event = { amount: 10000, guest_amount: 5000, discount_after_batch: 2010, discount_amount: 7000 };
  assert.equal(eventTotal(event, {}, { batchyear: 2010 }), 10000);
  assert.equal(eventTotal(event, {}, { batchyear: "2011" }), 7000);
  assert.equal(eventTotal(event, { guest_count: 1 }, { batchyear: 2018 }), 12000);
  assert.equal(eventTotal(event, { guest_count: 1 }, { batchyear: 1984 }), 15000);
  assert.equal(eventTotal(event, {}, {}), 10000);
  // Claimed register data is authoritative even if the editable profile year changes.
  assert.equal(eventTotal(event, {}, { membership_batchyear: 1984, batchyear: 2018 }), 10000);
});
