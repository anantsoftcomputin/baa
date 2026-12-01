/** Private LM registry and atomic, one-account-only claims. */
const { eventTotal } = require("./payments");

const normalizeLM = (value) => {
  if (typeof value !== "string" || value.length > 32) return null;
  const match = value.trim().toUpperCase().match(/^(?:LM\s*-?\s*)?0*([1-9]\d{0,6})$/);
  return match ? `LM-${Number(match[1])}` : null;
};
const normalizePhone = (value) => {
  if (typeof value !== "string" || value.length > 64 || /[^\d\s+().\-\u200e\u200f\u202a-\u202e\u00a0]/u.test(value)) return null;
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  // The supplied Philippines record includes the domestic trunk zero after +63.
  if (digits.startsWith("630") && digits.length === 13) digits = `63${digits.slice(3)}`;
  // Ten digits without an explicit country prefix represent an Indian number.
  if (digits.length === 10 && !value.trim().startsWith("+") && !value.trim().startsWith("00")) digits = `91${digits}`;
  return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
};
const validName = (value) => typeof value === "string" && value.trim().length >= 2 && value.length <= 200 &&
  !["mrx", "mrxx", "xxxxx", "xxx", "unknown"].includes(value.toLowerCase().replace(/[^a-z]/g, ""));
const requireVerified = (request, HttpsError) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in to continue.");
  if (request.auth.token.email_verified !== true) throw new HttpsError("permission-denied", "Please verify your email first.");
  return request.auth.uid;
};

function createMembershipHandlers({ db, FieldValue, Timestamp, HttpsError, now = Date.now }) {
  const mismatch = () => new HttpsError("failed-precondition", "We couldn't match an available LM account. Check your LM number and registered phone, or contact the association office.");
  const alreadyClaimed = () => new HttpsError("failed-precondition", "This LM number is already claimed. There might be a mistake. If you are already a lifetime member, please contact support to get your LM number.");
  // Imported records disabled solely for a missing phone can be completed by the member.
  const available = (member, uid) => validName(member.name) && (!member.claimedBy || member.claimedBy === uid) &&
    (member.claimEnabled || (!normalizePhone(member.phone) && Array.isArray(member.issues) &&
      member.issues.length === 1 && member.issues[0] === "missing_phone"));
  const reserveAttempt = async (uid) => {
    // Persist attempt reservations before checking the registry; failed requests count too.
    await db.runTransaction(async (tx) => {
      const ref = db.doc(`membershipClaimAttempts/${uid}`);
      const snap = await tx.get(ref);
      const current = snap.exists ? snap.data() : {};
      const start = Number(current.windowStart) || 0;
      const inWindow = now() - start < 15 * 60 * 1000;
      const attempts = inWindow ? Number(current.attempts) || 0 : 0;
      if (attempts >= 5) throw new HttpsError("resource-exhausted", "Too many attempts. Please try again in 15 minutes or contact the association office.");
      tx.set(ref, { windowStart: inWindow ? start : now(), attempts: attempts + 1 });
    });
  };
  const lookupLifetimeMembership = async (request) => {
    const uid = requireVerified(request, HttpsError);
    await reserveAttempt(uid);
    const number = normalizeLM(request.data?.membershipNumber);
    if (!number) throw mismatch();
    const snap = await db.doc(`legacyMembers/${number}`).get();
    if (!snap.exists) throw mismatch();
    const member = snap.data();
    if (member.claimedBy && member.claimedBy !== uid) throw alreadyClaimed();
    if (!available(member, uid)) throw mismatch();
    // Never return private contact details or payment records to the lookup form.
    return { membershipNumber: number, name: member.name.trim(), batchyear: member.batchyear || null,
      hasPhone: !!normalizePhone(member.phone) };
  };
  const claimLifetimeMembership = async (request) => {
    const uid = requireVerified(request, HttpsError);
    const number = normalizeLM(request.data?.membershipNumber);
    const phone = normalizePhone(request.data?.phone);
    await reserveAttempt(uid);
    if (!number || !phone) throw mismatch();
    return db.runTransaction(async (tx) => {
      const memberRef = db.doc(`legacyMembers/${number}`);
      const userRef = db.doc(`users/${uid}`);
      const memberSnap = await tx.get(memberRef);
      const userSnap = await tx.get(userRef);
      if (!memberSnap.exists || !userSnap.exists) throw mismatch();
      const member = memberSnap.data();
      const user = userSnap.data();
      if (member.claimedBy && member.claimedBy !== uid) throw alreadyClaimed();
      if (!available(member, uid)) throw mismatch();
      const registeredPhone = normalizePhone(member.phone);
      const email = typeof request.data?.email === "string" ? request.data.email.trim() : "";
      if (registeredPhone && registeredPhone !== phone) throw mismatch();
      if (!registeredPhone && (request.data?.detailsConfirmed !== true || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        throw new HttpsError("invalid-argument", "Confirm your name and batch, then enter a valid phone number and email to claim your account.");
      }
      if (user.membership_number && user.membership_number !== number) throw new HttpsError("already-exists", "Your login is already linked to an LM account.");
      if (member.claimedBy === uid) return { membershipNumber: number, alreadyClaimed: true };

      const paymentsByEvent = new Map();
      for (const payment of member.offlineEventPayments || []) {
        if (!/^[a-zA-Z0-9_-]{1,80}$/.test(payment.eventId) || !Number.isFinite(payment.amount) || payment.amount <= 0) continue;
        paymentsByEvent.set(payment.eventId, [...(paymentsByEvent.get(payment.eventId) || []), payment]);
      }
      const registrations = [];
      for (const [eventId, receipts] of paymentsByEvent) {
        const event = await tx.get(db.doc(`events/${eventId}`));
        const ref = db.doc(`eventRegistrations/${eventId}_${uid}`);
        const existing = await tx.get(ref);
        if (!event.exists) throw new HttpsError("failed-precondition", "The association must finish setting up your event record. Please contact the office.");
        const previous = existing.exists ? existing.data() : {};
        const total = eventTotal(event.data(), previous, { batchyear: member.batchyear });
        const offlineAmount = receipts.reduce((sum, p) => sum + p.amount, 0);
        // Do not overwrite an already paid online registration; receipts remain in the private register.
        if (previous.payment_status !== "paid") registrations.push({ ref, data: {
          ...previous, eventId, eventName: event.data().name || "", eventDate: event.data().start_date || null,
          userId: uid, username: member.name, email: request.auth.token.email || user.email || "",
          guests: previous.guests || [], guest_count: previous.guest_count || 0,
          total_amount: total, offline_amount_paid: offlineAmount, offline_receipts: receipts,
          amount_paid: offlineAmount, payment_status: offlineAmount >= total ? "paid" : "pending",
          status: offlineAmount >= total ? "confirmed" : "pending_payment",
          createdAt: previous.createdAt || FieldValue.serverTimestamp(), payment_source: "offline_register",
        } });
      }
      const claimedAt = FieldValue.serverTimestamp();
      const updates = {
        username: member.name.trim(), phone_number: phone, is_member: true,
        membership_number: number, membership_source: "legacy_register", membership_claimed_at: claimedAt,
        membership_batchyear: member.batchyear || null,
        membershipDate: member.membershipDate ? Timestamp.fromDate(new Date(`${member.membershipDate}T00:00:00+05:30`)) : claimedAt,
        updatedAt: claimedAt,
      };
      if (member.batchyear) updates.batchyear = member.batchyear;
      if (member.address && !user.street_address) updates.street_address = member.address;
      const contactEmail = registeredPhone ? member.email : email;
      if (contactEmail && contactEmail !== user.email && (!user.alternative_email || !registeredPhone)) updates.alternative_email = contactEmail;
      tx.update(memberRef, { claimedBy: uid, claimedAt, ...(!registeredPhone ? {
        phone, email, claimEnabled: true, issues: [], contactDetailsUpdatedBy: uid, contactDetailsUpdatedAt: claimedAt,
      } : {}) });
      tx.update(userRef, updates);
      registrations.forEach(({ ref, data }) => tx.set(ref, data));
      return { membershipNumber: number, alreadyClaimed: false };
    });
  };

  const updateLegacyMember = async (request) => {
    const uid = requireVerified(request, HttpsError);
    const number = normalizeLM(request.data?.membershipNumber);
    const name = request.data?.name;
    const phone = normalizePhone(request.data?.phone);
    const batchyear = request.data?.batchyear === "" || request.data?.batchyear == null ? null : Number(request.data.batchyear);
    if (!number || !validName(name) || !phone || (batchyear !== null && (!Number.isInteger(batchyear) || batchyear < 1950 || batchyear > new Date(now()).getFullYear()))) {
      throw new HttpsError("invalid-argument", "Enter a member name, valid phone with country code, and valid batch year.");
    }
    return db.runTransaction(async (tx) => {
      const admin = await tx.get(db.doc(`users/${uid}`));
      if (!admin.exists || !["Admin", "Superuser"].includes(admin.data().userRole)) throw new HttpsError("permission-denied", "Administrator access is required.");
      const ref = db.doc(`legacyMembers/${number}`);
      const member = await tx.get(ref);
      if (!member.exists) throw new HttpsError("not-found", "LM record not found.");
      if (member.data().claimedBy) throw new HttpsError("failed-precondition", "This LM account has already been claimed. Edit the linked user profile instead.");
      tx.update(ref, { name: name.trim(), phone, batchyear, claimEnabled: true, issues: [],
        updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
      return { membershipNumber: number };
    });
  };
  return { lookupLifetimeMembership, claimLifetimeMembership, updateLegacyMember };
}

module.exports = { normalizeLM, normalizePhone, validName, createMembershipHandlers };
