const test = require("node:test");
const assert = require("node:assert/strict");
const admin = require("../functions/node_modules/firebase-admin");
const { createEmailService } = require("../functions/email-service");
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Firestore emulator is required");
const app = admin.initializeApp({ projectId: "baa-email-test" }, "email-tests");
const db = app.firestore();
const { FieldValue } = admin.firestore;
let clock, sent, failure, account;
const service = createEmailService({ db, FieldValue, now: () => clock, logger: { error() {} }, auth: { getUser: async () => account }, send: async (mail) => { if (failure) throw failure; sent.push(mail); } });
const HttpsError = class extends Error { constructor(code) { super(code); this.code = code; } };
const request = { auth: { uid: "a", token: { email_verified: true } } };
const jobs = async () => (await db.collection("emailOutbox").get()).docs;
const registration = (extra = {}) => ({ userId: "a", eventId: "e1", status: "confirmed", payment_status: "free", total_amount: 0, createdAt: admin.firestore.Timestamp.fromMillis(clock), ...extra });

test.beforeEach(async () => {
  for (const name of ["users", "events", "eventRegistrations", "payments", "initiatives", "emailOutbox", "emailDailyUsage", "emailReminderRuns"]) {
    const docs = await db.collection(name).get();
    const batch = db.batch(); docs.forEach((d) => batch.delete(d.ref)); await batch.commit();
  }
  clock = Date.parse("2027-01-02T08:00:00+05:30"); sent = []; failure = null;
  account = { email: "verified@example.test", emailVerified: true, displayName: "Member" };
  await db.doc("users/a").set({ username: "Member", email: "untrusted@example.test" });
  await db.doc("events/e1").set({ name: "Reunion", start_date: "2027-01-02", end_date: "2027-01-03", subevents: [{ name: "First day", date: "2027-01-02" }, { name: "Second day", date: "2027-01-03" }] });
});
test.after(() => app.delete());

test("welcome requires verified login and simultaneous calls queue only one email", async () => {
  await assert.rejects(service.welcome({}, HttpsError), { code: "unauthenticated" });
  await assert.rejects(service.welcome({ auth: { uid: "a", token: {} } }, HttpsError), { code: "permission-denied" });
  const results = await Promise.all([service.welcome(request, HttpsError), service.welcome(request, HttpsError)]);
  assert.equal(results.filter((r) => r.queued).length, 1);
  await service.drain(); await service.drain();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "verified@example.test");
  assert.equal((await jobs())[0].data().status, "sent");
});
test("SMTP diagnostics can only send to the association support mailbox", async () => {
  await service.enqueue(["smtp-test"], { kind: "smtp_test", to: "untrusted@example.test" });
  await service.drain();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "support@bhavansalumniassociation.org");
  assert.match(sent[0].subject, /SMTP SETUP TEST/);
});
test("contribution and membership receipts require completed production payments", async () => {
  const payment = { userId: "a", status: "completed", purpose: "initiative", environment: "production", amount: 1000, refId: "library", createdAt: admin.firestore.Timestamp.fromMillis(clock) };
  await service.paymentCreated("test", { ...payment, environment: "test" });
  await service.paymentCreated("pending", { ...payment, status: "pending" });
  assert.equal((await jobs()).length, 0);
  await db.doc("payments/p1").set(payment);
  await db.doc("initiatives/library").set({ name: "Library fund" });
  await Promise.all([service.paymentCreated("p1", payment), service.paymentCreated("p1", payment)]);
  await service.drain();
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /Library fund/);
  assert.match(sent[0].text, /₹1,000.00/);
});
test("pending registration and confirmation each send once with the whole schedule", async () => {
  const pending = registration({ status: "pending_payment", payment_status: "pending" });
  await db.doc("eventRegistrations/e1_a").set(pending);
  await service.registrationWritten("e1_a", null, pending);
  await service.drain();
  assert.match(sent[0].subject, /payment pending/);
  const paid = { ...pending, status: "confirmed", payment_status: "paid", total_amount: 5000, amount_paid: 5000 };
  await db.doc("eventRegistrations/e1_a").set(paid);
  await service.registrationWritten("e1_a", pending, paid);
  await service.registrationWritten("e1_a", paid, paid);
  await service.drain();
  assert.equal(sent.length, 2);
  assert.match(sent[1].subject, /confirmed/);
  assert.match(sent[1].text, /First day/); assert.match(sent[1].text, /Second day/);
});
test("stale pending and cancelled registrations are skipped before delivery", async () => {
  const pending = registration({ status: "pending_payment", payment_status: "pending" });
  await service.registrationWritten("e1_a", null, pending);
  await db.doc("eventRegistrations/e1_a").set(registration());
  await service.drain();
  assert.equal(sent.length, 0);
  await service.registrationWritten("e1_a", pending, registration());
  await db.doc("eventRegistrations/e1_a").delete();
  await service.drain();
  assert.equal(sent.length, 0);
});
test("concurrent workers lease the job and deliver once", async () => {
  await service.welcome(request, HttpsError);
  const id = (await jobs())[0].id;
  await Promise.all([service.deliver(id), service.deliver(id)]);
  assert.equal(sent.length, 1);
});
test("SMTP failures retry later without affecting the source record", async () => {
  await service.welcome(request, HttpsError);
  failure = Object.assign(new Error("sensitive response"), { code: "ECONNECTION" });
  await service.drain();
  let job = (await jobs())[0].data();
  assert.equal(job.status, "queued"); assert.equal(job.attempts, 1);
  assert.equal(job.failureCode, "ECONNECTION");
  assert.equal(JSON.stringify(job).includes("sensitive response"), false);
  assert.ok(job.nextAttemptAt > clock);
  failure = null; clock += 5 * 60000;
  await service.drain();
  assert.equal(sent.length, 1);
  assert.equal((await db.doc("users/a").get()).data().username, "Member");
});
test("daily cap defers delivery and unverified recipients are skipped", async () => {
  await service.welcome(request, HttpsError);
  await db.doc("emailDailyUsage/2027-01-02").set({ attempts: 450 });
  await service.drain();
  assert.equal(sent.length, 0);
  assert.ok((await jobs())[0].data().nextAttemptAt > clock + 3600000);
  clock += 86400000; account.emailVerified = false;
  await service.drain();
  assert.equal(sent.length, 0);
  assert.equal((await jobs())[0].data().status, "skipped");
});
test("reminders cover every event day and exclude unpaid registrations", async () => {
  await db.doc("eventRegistrations/e1_a").set(registration());
  await db.doc("eventRegistrations/e1_b").set(registration({ userId: "b", status: "pending_payment", payment_status: "pending" }));
  await service.reminders(); await service.reminders();
  assert.equal((await jobs()).length, 1);
  await service.drain(); assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /Reminder/);
  clock += 86400000;
  await service.reminders(); await service.drain();
  assert.equal(sent.length, 2);
});
test("reminders send three days and one day before and do not send expired or rescheduled reminders", async () => {
  await db.doc("eventRegistrations/e1_a").set(registration());
  clock -= 3 * 86400000;
  await service.reminders(); await service.drain();
  assert.equal(sent.length, 1); assert.match(sent[0].text, /three days/);
  clock += 2 * 86400000;
  await service.reminders();
  await db.doc("events/e1").update({ start_date: "2027-01-10", end_date: "2027-01-11" });
  await service.drain(); assert.equal(sent.length, 1);
});
