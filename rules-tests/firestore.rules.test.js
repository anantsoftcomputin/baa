/**
 * Firestore security rules tests.
 * Run with:  npm run test:rules   (starts the Firestore emulator automatically)
 */
const test = require("node:test");
const fs = require("fs");
const path = require("path");
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require("@firebase/rules-unit-testing");
const {
  doc,
  getDoc,
  getDocs,
  getCountFromServer,
  collection,
  setDoc,
  updateDoc,
  deleteDoc,
  arrayUnion,
  increment,
} = require("firebase/firestore");

let env;

const verified = (uid) => env.authenticatedContext(uid, { email_verified: true }).firestore();
const unverified = (uid) => env.authenticatedContext(uid, { email_verified: false }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

const seed = async (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: "baa-rules-test",
    firestore: {
      rules: fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8"),
      host: "127.0.0.1",
      port: 8485,
    },
  });
});

test.beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    await setDoc(doc(db, "users/alice"), { username: "alice", userRole: "User", is_member: false, followers: [] });
    await setDoc(doc(db, "users/bob"), { username: "bob", userRole: "User", is_member: false, followers: [] });
    await setDoc(doc(db, "users/admin"), { username: "admin", userRole: "Admin", is_member: true });
    await setDoc(doc(db, "users/root"), { username: "root", userRole: "Superuser", is_member: true });
    await setDoc(doc(db, "posts/p1"), { user_id: "alice", content: "hi", likesCount: 0, commentsCount: 0, sharesCount: 0 });
    await setDoc(doc(db, "events/free"), { name: "Free meetup" });
    await setDoc(doc(db, "events/paid"), { name: "Gala", amount: 500 });
  });
});

test("finance invoices and settings are private and invoice writes require the backend", async () => {
  await seed(async db => {
    await setDoc(doc(db, "invoices/inv1"), { number: "BAA-INV-000001", userId: "alice" });
    await setDoc(doc(db, "financeSettings/issuer"), { name: "BAA", address: "School Road" });
    await setDoc(doc(db, "counters/invoices"), { lastNumber: 1 });
  });
  const { getDoc } = require("firebase/firestore");
  await assertFails(getDoc(doc(anon(), "invoices/inv1")));
  await assertFails(getDoc(doc(verified("alice"), "invoices/inv1")));
  await assertSucceeds(getDoc(doc(verified("admin"), "invoices/inv1")));
  await assertFails(setDoc(doc(verified("admin"), "invoices/inv1"), { status: "void" }));
  await assertFails(getDoc(doc(verified("alice"), "financeSettings/issuer")));
  await assertFails(setDoc(doc(verified("alice"), "financeSettings/issuer"), { name: "Forged" }));
  await assertSucceeds(setDoc(doc(verified("admin"), "financeSettings/issuer"), { name: "BAA", address: "School Road" }));
  await assertFails(setDoc(doc(verified("admin"), "counters/invoices"), { lastNumber: 0 }));
});

test.after(async () => {
  await env.cleanup();
});

// ---------- users ----------
test("new user can create own profile as a regular non-member", async () => {
  await assertSucceeds(setDoc(doc(verified("carol"), "users/carol"), { username: "carol", userRole: "User", is_member: false }));
});

test("new user cannot create profile as Superuser or member", async () => {
  await assertFails(setDoc(doc(verified("carol"), "users/carol"), { username: "carol", userRole: "Superuser" }));
  await assertFails(setDoc(doc(verified("dave"), "users/dave"), { username: "dave", is_member: true }));
});

test("owner can edit profile but not role or membership", async () => {
  const db = verified("alice");
  await assertSucceeds(updateDoc(doc(db, "users/alice"), { bio: "hello" }));
  await assertFails(updateDoc(doc(db, "users/alice"), { userRole: "Superuser" }));
  await assertFails(updateDoc(doc(db, "users/alice"), { is_member: true }));
});

test("LM register is private and claiming metadata cannot be forged even by admins", async () => {
  await seed(async (db) => {
    await setDoc(doc(db, "legacyMembers/LM-1"), { name: "Member", phone: "+919999999999", claimEnabled: true });
    await setDoc(doc(db, "membershipClaimAttempts/alice"), { attempts: 1 });
  });
  await assertFails(getDoc(doc(verified("alice"), "legacyMembers/LM-1")));
  await assertFails(getDoc(doc(anon(), "legacyMembers/LM-1")));
  await assertSucceeds(getDoc(doc(verified("admin"), "legacyMembers/LM-1")));
  await assertSucceeds(getDocs(collection(verified("admin"), "legacyMembers")));
  await assertSucceeds(getCountFromServer(collection(verified("admin"), "legacyMembers")));
  await assertFails(getDocs(collection(verified("alice"), "legacyMembers")));
  await assertFails(updateDoc(doc(verified("admin"), "legacyMembers/LM-1"), { claimedBy: "alice" }));
  await assertFails(getDoc(doc(verified("alice"), "membershipClaimAttempts/alice")));
  for (const field of ["membership_number", "membership_source", "membership_claimed_at", "membership_batchyear"]) {
    await assertFails(updateDoc(doc(verified("alice"), "users/alice"), { [field]: "forged" }));
    await assertFails(updateDoc(doc(verified("admin"), "users/alice"), { [field]: "forged" }));
  }
  await assertFails(setDoc(doc(verified("carol"), "users/carol"), { userRole: "User", membership_number: "LM-1" }));
});

test("event registrations cannot forge offline credits", async () => {
  await seed((db) => updateDoc(doc(db, "users/alice"), { is_member: true, paymentDetails: { paymentId: "cca_membership" } }));
  await assertFails(setDoc(doc(verified("alice"), "eventRegistrations/paid_alice"), {
    userId: "alice", eventId: "paid", status: "pending_payment", payment_status: "pending", offline_amount_paid: 500,
  }));
  await seed(async (db) => {
    await setDoc(doc(db, "eventRegistrations/paid_alice"), { userId: "alice", eventId: "paid", payment_status: "pending", status: "pending_payment", offline_amount_paid: 100 });
  });
  await assertFails(deleteDoc(doc(verified("alice"), "eventRegistrations/paid_alice")));
});

test("admin can grant membership but only superuser can change roles", async () => {
  await assertSucceeds(updateDoc(doc(verified("admin"), "users/alice"), { is_member: true }));
  await assertFails(updateDoc(doc(verified("admin"), "users/alice"), { userRole: "Admin" }));
  await assertSucceeds(updateDoc(doc(verified("root"), "users/alice"), { userRole: "Admin" }));
});

test("users can follow others only as themselves", async () => {
  const db = verified("bob");
  await assertSucceeds(updateDoc(doc(db, "users/alice"), { followers: arrayUnion("bob") }));
  await assertFails(updateDoc(doc(db, "users/alice"), { followers: arrayUnion("mallory") }));
  await assertFails(updateDoc(doc(db, "users/alice"), { bio: "hacked" }));
});

// ---------- posts ----------
test("verified users can post; unverified cannot", async () => {
  const post = { user_id: "bob", content: "x", likesCount: 0, commentsCount: 0, sharesCount: 0 };
  await assertSucceeds(setDoc(doc(verified("bob"), "posts/p2"), post));
  await assertFails(setDoc(doc(unverified("bob"), "posts/p3"), post));
  await assertFails(setDoc(doc(verified("bob"), "posts/p4"), { ...post, user_id: "alice" }));
});

test("other users can move a counter by one, nothing else", async () => {
  const db = verified("bob");
  await assertSucceeds(updateDoc(doc(db, "posts/p1"), { likesCount: increment(1) }));
  await assertFails(updateDoc(doc(db, "posts/p1"), { likesCount: increment(5) }));
  await assertFails(updateDoc(doc(db, "posts/p1"), { content: "edited by bob" }));
});

test("post author can edit content but not forge counters", async () => {
  const db = verified("alice");
  await assertSucceeds(updateDoc(doc(db, "posts/p1"), { content: "edited" }));
  await assertFails(updateDoc(doc(db, "posts/p1"), { content: "x", likesCount: 99 }));
});

test("likes must use the postId_userId document id", async () => {
  const db = verified("bob");
  await assertSucceeds(setDoc(doc(db, "likes/p1_bob"), { postId: "p1", userId: "bob" }));
  await assertFails(setDoc(doc(db, "likes/p1_alice"), { postId: "p1", userId: "bob" }));
});

// ---------- events ----------
const grantClaimedMembership = () => seed((db) => updateDoc(doc(db, "users/bob"), {
  is_member: true, membership_number: "LM-2", membership_claimed_at: new Date(),
}));

test("free and paid registration require claimed or purchased lifetime membership", async () => {
  const db = verified("bob");
  const pending = { eventId: "paid", userId: "bob", status: "pending_payment", payment_status: "pending" };
  const free = { eventId: "free", userId: "bob", status: "confirmed", payment_status: "free" };
  for (const changes of [{ is_member: false }, { is_member: true }, { membership_number: "LM-2" }]) {
    await seed((db) => updateDoc(doc(db, "users/bob"), changes));
    await assertFails(setDoc(doc(db, "eventRegistrations/paid_bob"), pending));
    await assertFails(setDoc(doc(db, "eventRegistrations/free_bob"), free));
  }
  await seed((db) => updateDoc(doc(db, "users/bob"), { paymentDetails: { paymentId: "cca_membership" } }));
  await assertSucceeds(setDoc(doc(db, "eventRegistrations/paid_bob"), pending));
  await assertSucceeds(setDoc(doc(db, "eventRegistrations/free_bob"), free));
});

test("free events can be confirmed directly", async () => {
  await grantClaimedMembership();
  await assertSucceeds(
    setDoc(doc(verified("bob"), "eventRegistrations/free_bob"), {
      eventId: "free", userId: "bob", status: "confirmed", payment_status: "free",
    })
  );
});

test("paid events cannot be self-confirmed, only left pending", async () => {
  await grantClaimedMembership();
  const db = verified("bob");
  await assertFails(
    setDoc(doc(db, "eventRegistrations/paid_bob"), {
      eventId: "paid", userId: "bob", status: "confirmed", payment_status: "free",
    })
  );
  await assertFails(
    setDoc(doc(db, "eventRegistrations/paid_bob"), {
      eventId: "paid", userId: "bob", status: "confirmed", payment_status: "paid",
    })
  );
  await assertSucceeds(
    setDoc(doc(db, "eventRegistrations/paid_bob"), {
      eventId: "paid", userId: "bob", status: "pending_payment", payment_status: "pending",
    })
  );
  await assertSucceeds(deleteDoc(doc(db, "eventRegistrations/paid_bob")));
});

test("members can check for their own registration before it exists", async () => {
  await assertSucceeds(getDoc(doc(verified("bob"), "eventRegistrations/free_bob")));
});

test("users cannot read other people's registrations", async () => {
  await seed((db) => setDoc(doc(db, "eventRegistrations/free_alice"), { eventId: "free", userId: "alice" }));
  await assertFails(getDoc(doc(verified("bob"), "eventRegistrations/free_alice")));
  await assertSucceeds(getDoc(doc(verified("admin"), "eventRegistrations/free_alice")));
});

// ---------- payments & content ----------
test("clients cannot write payment records", async () => {
  await assertFails(setDoc(doc(verified("admin"), "payments/x"), { userId: "admin", amount: 1 }));
  await assertFails(setDoc(doc(verified("bob"), "contributions/x"), { userId: "bob", amount: 1 }));
});

test("email jobs and delivery counters are private and cannot be forged by clients", async () => {
  for (const name of ["emailOutbox", "emailDailyUsage", "emailReminderRuns"]) {
    await seed((db) => setDoc(doc(db, `${name}/test`), { userId: "bob", status: "queued" }));
    for (const db of [anon(), verified("bob"), verified("admin")]) {
      await assertFails(getDoc(doc(db, `${name}/test`)));
      await assertFails(setDoc(doc(db, `${name}/forged`), { userId: "bob", status: "queued" }));
    }
  }
});

test("committee and website content are admin-managed and publicly readable", async () => {
  await assertSucceeds(setDoc(doc(verified("admin"), "committee/m1"), { name: "M" }));
  await assertFails(setDoc(doc(verified("bob"), "committee/m2"), { name: "M" }));
  await assertSucceeds(getDoc(doc(anon(), "committee/m1")));
  await assertSucceeds(getDoc(doc(anon(), "websiteContent/aboutUs")));
});

test("anyone can submit the contact form; only admins can read it", async () => {
  await assertSucceeds(setDoc(doc(anon(), "contactSubmissions/c1"), { name: "A", email: "a@b.c" }));
  await assertFails(getDoc(doc(anon(), "contactSubmissions/c1")));
  await assertSucceeds(getDoc(doc(verified("admin"), "contactSubmissions/c1")));
});
