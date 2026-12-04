/** Real invoice transactions; always use the Firestore emulator. */
const test = require("node:test");
const assert = require("node:assert/strict");
const admin = require("../functions/node_modules/firebase-admin");
const { HttpsError } = require("node:module").createRequire(require.resolve("../functions/package.json"))("firebase-functions/v2/https");
const { createFinanceHandlers } = require("../functions/finance");
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Firestore emulator is required");
const app = admin.initializeApp({ projectId: "baa-finance-test" }, "finance-tests");
const db = app.firestore();
const handlers = createFinanceHandlers({ db, FieldValue: admin.firestore.FieldValue, HttpsError });
const request = data => ({ auth: { uid: "admin" }, data });
test.after(() => app.delete());
test("concurrent invoice transactions issue unique numbers and preserve one invoice per payment", async () => {
  for (const collection of ["users", "payments", "invoices", "financeSettings", "counters"]) {
    const docs = await db.collection(collection).get();
    const batch = db.batch(); docs.forEach(doc => batch.delete(doc.ref)); await batch.commit();
  }
  await db.doc("users/admin").set({ userRole: "Admin" });
  await db.doc("users/member").set({ membership_number: "LM-1005" });
  await db.doc("financeSettings/issuer").set({ name: "BAA", address: "School Road, Vadodara" });
  for (const id of ["cca_a", "cca_b", "cca_c"]) await db.doc(`payments/${id}`).set({
    paymentId: id, userId: "member", status: "completed", environment: "production", amount: 4130, purpose: "membership", currency: "INR",
    billing: { username: "Member Name", email: "member@example.org", street_address: "12 School Road, Vadodara, India", batchyear: 2008 },
  });
  const results = await Promise.all(["cca_a", "cca_b", "cca_c", "cca_a"].map(paymentId => handlers.issueInvoice(request({ paymentId }))));
  assert.equal(new Set(results.map(r => r.number)).size, 3);
  assert.equal(results[0].number, results[3].number);
  assert.equal((await db.doc("counters/invoices").get()).data().lastNumber, 3);
  assert.equal((await db.collection("invoices").get()).size, 3);
  await handlers.voidInvoice(request({ invoiceId: "cca_a", reason: "Wrong billing address" }));
  const invoice = (await db.doc("invoices/cca_a").get()).data();
  assert.equal(invoice.status, "void");
  assert.ok(invoice.createdAt.toMillis()); assert.ok(invoice.voidedAt.toMillis());
  assert.equal((await db.doc("payments/cca_a").get()).data().status, "completed");
});
