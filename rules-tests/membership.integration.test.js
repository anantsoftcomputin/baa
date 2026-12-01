/** Real Firestore transactions: run via npm run test:rules, never against production. */
const test = require("node:test");
const assert = require("node:assert/strict");
const admin = require("../functions/node_modules/firebase-admin");
const { HttpsError } = require("node:module").createRequire(require.resolve("../functions/package.json"))("firebase-functions/v2/https");
const { createMembershipHandlers } = require("../functions/membership");
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Firestore emulator is required");
const app = admin.initializeApp({ projectId: "baa-membership-test" }, "membership-tests");
const db = app.firestore();
let clock = Date.now();
const handlers = createMembershipHandlers({ db, FieldValue: admin.firestore.FieldValue, Timestamp: admin.firestore.Timestamp, HttpsError, now: () => clock });
const request = (uid, data = {}) => ({ auth: { uid, token: { email_verified: true, email: `${uid}@example.test` } }, data });
const claim = (uid, number = "LM-648", phone = "+1 4345482039") => handlers.claimLifetimeMembership(request(uid, { membershipNumber: number, phone }));

test.beforeEach(async () => {
  for (const collection of ["users", "legacyMembers", "membershipClaimAttempts", "eventRegistrations", "events"]) {
    const docs = await db.collection(collection).get();
    const batch = db.batch();
    docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  await db.doc("users/a").set({ email: "a@example.test", username: "Google name", userRole: "User", is_member: false });
  await db.doc("users/b").set({ email: "b@example.test", userRole: "User", is_member: false });
  await db.doc("users/admin").set({ userRole: "Admin" });
  await db.doc("legacyMembers/LM-648").set({ name: "Registered Member", phone: "+14345482039", batchyear: 1984, membershipDate: "2026-10-20", claimEnabled: true, claimedBy: null });
  await db.doc("events/grand-reunion-2027").set({ name: "Reunion", amount: 10000, guest_amount: 5000, discount_after_batch: 2010, discount_amount: 7000 });
});
test.after(() => app.delete());

test("claim copies registered details while preserving login identity and role", async () => {
  assert.equal((await claim("a")).membershipNumber, "LM-648");
  const user = (await db.doc("users/a").get()).data();
  assert.equal(user.membership_number, "LM-648");
  assert.equal(user.username, "Registered Member");
  assert.equal(user.phone_number, "+14345482039");
  assert.equal(user.batchyear, 1984);
  assert.equal(user.membership_batchyear, 1984);
  assert.equal(user.email, "a@example.test");
  assert.equal(user.userRole, "User");
  assert.equal(user.is_member, true);
  assert.equal((await db.doc("legacyMembers/LM-648").get()).data().claimedBy, "a");
  assert.equal((await claim("a")).alreadyClaimed, true);
});
test("simultaneous claims can grant the LM account to only one login", async () => {
  const results = await Promise.allSettled([claim("a"), claim("b")]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(results.filter((r) => r.status === "rejected").length, 1);
  const users = await db.collection("users").get();
  assert.equal(users.docs.filter((d) => d.data().membership_number === "LM-648").length, 1);
});
test("lookup returns only name, batch and phone availability", async () => {
  await db.doc("legacyMembers/LM-648").update({ email: "private@example.test", address: "Private address" });
  assert.deepEqual(await handlers.lookupLifetimeMembership(request("a", { membershipNumber: "648" })), {
    membershipNumber: "LM-648", name: "Registered Member", batchyear: 1984, hasPhone: true,
  });
  await claim("a");
  await assert.rejects(handlers.lookupLifetimeMembership(request("b", { membershipNumber: "648" })), {
    code: "failed-precondition",
    message: "This LM number is already claimed. There might be a mistake. If you are already a lifetime member, please contact support to get your LM number.",
  });
});
test("missing-phone records can be completed with confirmed details and contact email", async () => {
  await db.doc("legacyMembers/LM-648").update({ phone: "", claimEnabled: false, issues: ["missing_phone"] });
  assert.equal((await handlers.lookupLifetimeMembership(request("a", { membershipNumber: "648" }))).hasPhone, false);
  const data = { membershipNumber: "648", phone: "9876543210", email: "contact@example.test" };
  await assert.rejects(handlers.claimLifetimeMembership(request("a", data)), { code: "invalid-argument" });
  await assert.rejects(handlers.claimLifetimeMembership(request("a", { ...data, detailsConfirmed: true, email: "invalid" })), { code: "invalid-argument" });
  await handlers.claimLifetimeMembership(request("a", { ...data, detailsConfirmed: true }));
  const member = (await db.doc("legacyMembers/LM-648").get()).data();
  const user = (await db.doc("users/a").get()).data();
  assert.equal(member.phone, "+919876543210");
  assert.equal(member.email, "contact@example.test");
  assert.equal(member.claimedBy, "a");
  assert.equal(user.phone_number, member.phone);
  assert.equal(user.alternative_email, member.email);
  assert.equal(user.email, "a@example.test");
  assert.equal(user.membership_number, "LM-648");
});
test("contact completion cannot bypass a registered phone or an incomplete name", async () => {
  const data = { membershipNumber: "648", phone: "9876543210", email: "contact@example.test", detailsConfirmed: true };
  await assert.rejects(handlers.claimLifetimeMembership(request("a", data)), { code: "failed-precondition" });
  await db.doc("legacyMembers/LM-648").update({ phone: "", name: "Unknown", claimEnabled: false, issues: ["missing_phone", "missing_name"] });
  await assert.rejects(handlers.lookupLifetimeMembership(request("a", { membershipNumber: "648" })), { code: "failed-precondition" });
  await assert.rejects(handlers.claimLifetimeMembership(request("a", data)), { code: "failed-precondition" });
});
test("wrong phone, unknown LM, and disabled record fail without granting membership", async () => {
  await assert.rejects(claim("a", "LM-648", "9999999999"), { code: "failed-precondition" });
  await assert.rejects(claim("a", "LM-999"), { code: "failed-precondition" });
  await db.doc("legacyMembers/LM-648").update({ claimEnabled: false, phone: "" });
  await assert.rejects(claim("a"), { code: "failed-precondition" });
  assert.equal((await db.doc("users/a").get()).data().is_member, false);
});
test("verified authentication is mandatory and failed guesses are throttled", async () => {
  await assert.rejects(handlers.claimLifetimeMembership({ data: {} }), { code: "unauthenticated" });
  await assert.rejects(handlers.claimLifetimeMembership({ ...request("a"), auth: { uid: "a", token: { email_verified: false } } }), { code: "permission-denied" });
  for (let i = 0; i < 5; i++) await assert.rejects(claim("a", "bad"), { code: "failed-precondition" });
  await assert.rejects(claim("a"), { code: "resource-exhausted" });
  clock += 16 * 60 * 1000;
  await claim("a");
});
test("a login cannot claim a second member's LM account", async () => {
  await claim("a");
  await db.doc("legacyMembers/LM-647").set({ name: "Other Member", phone: "+14345482039", claimEnabled: true });
  await assert.rejects(claim("a", "LM-647"), { code: "already-exists" });
  assert.equal((await db.doc("legacyMembers/LM-647").get()).data().claimedBy, undefined);
});
test("admins complete missing details; ordinary users cannot enable claims", async () => {
  const data = { membershipNumber: "LM-648", name: "Complete Name", phone: "9824043372", batchyear: 2011 };
  await assert.rejects(handlers.updateLegacyMember(request("a", data)), { code: "permission-denied" });
  await handlers.updateLegacyMember(request("admin", data));
  await claim("a", "LM-648", "+91 9824043372");
  await assert.rejects(handlers.updateLegacyMember(request("admin", data)), { code: "failed-precondition" });
});
test("offline event receipts become confirmed or partially paid registrations atomically", async () => {
  await db.doc("legacyMembers/LM-648").update({ offlineEventPayments: [{ eventId: "grand-reunion-2027", amount: 5870, date: "2026-05-19" }] });
  await claim("a");
  const reg = (await db.doc("eventRegistrations/grand-reunion-2027_a").get()).data();
  assert.equal(reg.status, "pending_payment");
  assert.equal(reg.total_amount, 10000);
  assert.equal(reg.offline_amount_paid, 5870);
  assert.equal(reg.total_amount - reg.offline_amount_paid, 4130);
  await db.doc("legacyMembers/LM-647").set({ name: "Other Member", phone: "+919824043372", batchyear: 2011, claimEnabled: true,
    offlineEventPayments: [{ eventId: "grand-reunion-2027", amount: 10000 }] });
  await claim("b", "LM-647", "9824043372");
  const full = (await db.doc("eventRegistrations/grand-reunion-2027_b").get()).data();
  assert.equal(full.status, "confirmed");
  assert.equal(full.amount_paid, 10000);
});


test("a number claimed after lookup returns support guidance without changing ownership", async () => {
  await handlers.lookupLifetimeMembership(request("b", { membershipNumber: "648" }));
  await claim("a");
  await assert.rejects(claim("b"), {
    code: "failed-precondition",
    message: "This LM number is already claimed. There might be a mistake. If you are already a lifetime member, please contact support to get your LM number.",
  });
  assert.equal((await db.doc("legacyMembers/LM-648").get()).data().claimedBy, "a");
  assert.equal((await db.doc("users/b").get()).data().is_member, false);
});
