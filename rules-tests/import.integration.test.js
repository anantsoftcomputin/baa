const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const admin = require("../functions/node_modules/firebase-admin");
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Firestore emulator is required");
const project = "baa-import-test";
const app = admin.initializeApp({ projectId: project }, "import-tests");
const db = app.firestore();
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "baa-import-"));
const input = path.join(directory, "members.json");
const member = { membershipNumber: "LM-1", name: "Original Member", phone: "+919824043372", batchyear: 2011,
  membershipDate: "2023-07-01", claimEnabled: true, sources: [],
  offlineEventPayments: [{ eventId: "grand-reunion-2027", amount: 10000 }] };
const run = (apply = false) => execFileSync(process.execPath, [path.join(__dirname, "../scripts/import-members.js"),
  "--project", project, "--input", input, ...(apply ? ["--apply"] : [])], { encoding: "utf8", timeout: 30000 });
test.after(async () => { await app.delete(); fs.rmSync(directory, { recursive: true, force: true }); });

test("import reuses the existing reunion, and reruns preserve claims and administrator fixes", async () => {
  for (const collection of ["legacyMembers", "events", "websiteContent"]) {
    const docs = await db.collection(collection).get();
    const batch = db.batch();
    docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  await db.doc("events/existing-reunion").set({ name: "Existing Event", start_date: "2027-01-16", description: "Keep this content" });
  fs.writeFileSync(input, JSON.stringify({ schemaVersion: 1, members: [member] }));
  const preview = JSON.parse(run());
  assert.equal(preview.eventId, "existing-reunion");
  assert.equal((await db.collection("legacyMembers").get()).size, 0);
  run(true);
  const ref = db.doc("legacyMembers/LM-1");
  assert.equal((await ref.get()).data().offlineEventPayments[0].eventId, "existing-reunion");
  assert.equal((await db.doc("events/existing-reunion").get()).data().description, "Keep this content");
  assert.equal((await db.collection("events").get()).size, 1);
  assert.equal((await db.doc("websiteContent/membership").get()).data().amount, 4130);
  await ref.update({ claimedBy: "claimed-user", name: "Corrected Name", phone: "+14345482039" });
  run(true);
  const preserved = (await ref.get()).data();
  assert.equal(preserved.claimedBy, "claimed-user");
  assert.equal(preserved.name, "Corrected Name");
  assert.equal(preserved.phone, "+14345482039");
});
