/** Create-only import. No login accounts are created and existing claims are never overwritten.
 * node scripts/import-members.js --project demo-baa --input private-data/members.json [--apply]
 * For production use ADC credentials; for emulators set FIRESTORE_EMULATOR_HOST.
 */
const fs = require("node:fs");
const admin = require("../functions/node_modules/firebase-admin");
const { normalizeLM, normalizePhone, validName } = require("../functions/membership");
const args = process.argv.slice(2);
const argument = (name) => args[args.indexOf(name) + 1];
const project = args.includes("--project") && argument("--project");
const input = args.includes("--input") && argument("--input");
if (!project || !input) throw new Error("Provide --project and --input. Add --apply after reviewing the dry run.");
const apply = args.includes("--apply");
let eventId = args.includes("--event-id") ? argument("--event-id") : null;
if (eventId && !/^[a-zA-Z0-9_-]{1,80}$/.test(eventId)) throw new Error("Invalid --event-id");
admin.initializeApp({ projectId: project });
const db = (() => {
  if (!args.includes("--gcloud-auth")) return admin.firestore();
  const { GoogleAuth, OAuth2Client } = require("../functions/node_modules/google-auth-library");
  const { Firestore } = require("../functions/node_modules/@google-cloud/firestore");
  const client = new OAuth2Client();
  const token = require("node:child_process").execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  client.setCredentials({ access_token: token, expiry_date: Date.now() + 3000000 });
  return new Firestore({ projectId: project, auth: new GoogleAuth({ authClient: client }) });
})();
const { FieldValue } = admin.firestore;

async function main() {
  if (!eventId) {
    const candidates = await db.collection("events").where("start_date", "==", "2027-01-16").get();
    if (candidates.size > 1) throw new Error("Multiple events on reunion date; provide --event-id explicitly");
    eventId = candidates.empty ? "grand-reunion-2027" : candidates.docs[0].id;
  }
  const inputData = JSON.parse(fs.readFileSync(input, "utf8"));
  if (inputData.schemaVersion !== 1 || !Array.isArray(inputData.members)) throw new Error("Unsupported member file");
  const seen = new Set();
  const records = inputData.members.map((m) => {
    if (normalizeLM(m.membershipNumber) !== m.membershipNumber || seen.has(m.membershipNumber)) throw new Error("Invalid or duplicate LM number");
    seen.add(m.membershipNumber);
    if (m.phone && normalizePhone(m.phone) !== m.phone) throw new Error(`Invalid canonical phone for ${m.membershipNumber}`);
    if (m.claimEnabled && (!validName(m.name) || !m.phone)) throw new Error(`Claim-ready record lacks details: ${m.membershipNumber}`);
    if (m.batchyear !== null && (!Number.isInteger(m.batchyear) || m.batchyear < 1950 || m.batchyear > new Date().getFullYear())) throw new Error(`Invalid batch: ${m.membershipNumber}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.membershipDate)) throw new Error(`Invalid membership date: ${m.membershipNumber}`);
    return { ...m, offlineEventPayments: (m.offlineEventPayments || []).map((p) => ({ ...p, eventId })),
      claimedBy: null, claimedAt: null, importedAt: FieldValue.serverTimestamp(), importVersion: 1 };
  });
  const existing = await db.collection("legacyMembers").get();
  const existingIds = new Set(existing.docs.map((d) => d.id));
  const newRecords = records.filter((m) => !existingIds.has(m.membershipNumber));
  const eventRef = db.doc(`events/${eventId}`);
  const event = await eventRef.get();
  const membershipRef = db.doc("websiteContent/membership");
  const membership = await membershipRef.get();
  const summary = { project, apply, sourceRecords: records.length, newRecords: newRecords.length,
    existingRecordsPreserved: records.length - newRecords.length,
    readyToClaim: records.filter((m) => m.claimEnabled).length,
    eventId, eventExists: event.exists, membershipFeeBefore: membership.exists ? membership.data().amount : null,
    membershipFeeAfter: 4130,
    reunionPricing: { standard: 10000, afterBatch2010: 7000, spouse: 5000 } };
  console.log(JSON.stringify(summary, null, 2));
  if (!apply) return;
  // Pricing is explicit and reviewed in the dry run. Preserve existing event content.
  await db.runTransaction(async (tx) => {
    const currentEvent = await tx.get(eventRef);
    const stamp = FieldValue.serverTimestamp();
    tx.set(membershipRef, { amount: 4130, updatedAt: stamp }, { merge: true });
    const pricing = { amount: 10000, guest_amount: 5000, discount_after_batch: 2010, discount_amount: 7000, spouse_only: true, updatedAt: stamp };
    if (currentEvent.exists) tx.update(eventRef, pricing);
    else tx.create(eventRef, { ...pricing, name: "Grand Reunion 2027", description: "Two-day alumni reunion, 16–17 January 2027. Registration fees include GST.",
      start_date: "2027-01-16", end_date: "2027-01-17", location: "", createdAt: stamp });
  });
  for (let offset = 0; offset < newRecords.length; offset += 300) {
    const batch = db.batch();
    newRecords.slice(offset, offset + 300).forEach((m) => batch.create(db.doc(`legacyMembers/${m.membershipNumber}`), m));
    await batch.commit();
  }
  const verification = await db.collection("legacyMembers").get();
  const imported = new Set(verification.docs.map((d) => d.id));
  if (records.some((m) => !imported.has(m.membershipNumber))) throw new Error("Import verification failed");
  console.log(`Verified ${records.length} LM numbers. Existing records and claimed ownership preserved.`);
}
main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(async () => { await db.terminate(); await admin.app().delete(); });
