/** Admin invoice records are immutable billing snapshots, independent of gateway status. */
function createFinanceHandlers({ db, FieldValue, HttpsError }) {
  const requireAdmin = async (request) => {
    if (!request.auth)
      throw new HttpsError("unauthenticated", "Please sign in.");
    const user = await db.doc(`users/${request.auth.uid}`).get();
    if (!user.exists || !["Admin", "Superuser"].includes(user.data().userRole))
      throw new HttpsError(
        "permission-denied",
        "Administrator access is required.",
      );
    return request.auth.uid;
  };
  const issueInvoice = async (request) => {
    const uid = await requireAdmin(request);
    const paymentId = request.data?.paymentId;
    if (
      typeof paymentId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(paymentId)
    )
      throw new HttpsError("invalid-argument", "Invalid payment reference.");
    return db.runTransaction(async (tx) => {
      const invoiceRef = db.doc(`invoices/${paymentId}`);
      const existing = await tx.get(invoiceRef);
      if (existing.exists)
        return { invoiceId: paymentId, number: existing.data().number };
      const payment = await tx.get(db.doc(`payments/${paymentId}`));
      if (
        !payment.exists ||
        payment.data().status !== "completed" ||
        payment.data().environment === "test"
      )
        throw new HttpsError(
          "failed-precondition",
          "Only completed production payments can be invoiced.",
        );
      const p = payment.data();
      if (!Number.isFinite(p.amount) || p.amount <= 0)
        throw new HttpsError(
          "failed-precondition",
          "Payment amount is invalid.",
        );
      const user = await tx.get(db.doc(`users/${p.userId}`));
      const order = p.orderId
        ? await tx.get(db.doc(`paymentOrders/${p.orderId}`))
        : null;
      const settings = await tx.get(db.doc("financeSettings/issuer"));
      const counterRef = db.doc("counters/invoices");
      const counter = await tx.get(counterRef);
      const issuer = settings.exists ? settings.data() : {};
      if (!issuer.name?.trim() || !issuer.address?.trim())
        throw new HttpsError(
          "failed-precondition",
          "Save the organisation name and billing address in Finance settings first.",
        );
      const profile = user.exists ? user.data() : {};
      const billing =
        p.billing || (order?.exists && order.data().billing) || profile;
      if (
        !billing.username?.trim() ||
        !billing.email?.trim() ||
        !billing.street_address?.trim()
      )
        throw new HttpsError(
          "failed-precondition",
          "The member's name, email and address are required before issuing an invoice.",
        );
      const last = counter.exists ? counter.data().lastNumber : 0;
      if (
        !Number.isSafeInteger(last) ||
        last < 0 ||
        last >= Number.MAX_SAFE_INTEGER
      )
        throw new HttpsError("failed-precondition", "Invalid invoice counter.");
      const number = `BAA-INV-${String(last + 1).padStart(6, "0")}`;
      const stamp = FieldValue.serverTimestamp();
      tx.set(counterRef, { lastNumber: last + 1 });
      tx.create(invoiceRef, {
        number,
        userId: p.userId,
        paymentId,
        orderId: p.orderId || "",
        purpose: p.purpose,
        description:
          p.description ||
          order?.data()?.description ||
          `BAA ${p.purpose} payment`,
        amount: p.amount,
        currency: p.currency || "INR",
        paymentDate: p.createdAt || null,
        membershipNumber: profile.membership_number || "",
        status: "issued",
        createdAt: stamp,
        issuedBy: uid,
        issuer: {
          name: issuer.name.trim(),
          address: issuer.address.trim(),
          email: issuer.email || "",
          phone: issuer.phone || "",
        },
        billing: Object.fromEntries(
          [
            "username",
            "email",
            "phone_number",
            "street_address",
            "city",
            "state",
            "country",
            "postal_code",
            "batchyear",
          ].map((k) => [k, billing[k] ?? ""]),
        ),
      });
      return { invoiceId: paymentId, number };
    });
  };
  const voidInvoice = async (request) => {
    const uid = await requireAdmin(request);
    const { invoiceId, reason } = request.data || {};
    if (
      typeof invoiceId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(invoiceId) ||
      typeof reason !== "string" ||
      reason.trim().length < 5 ||
      reason.length > 1000
    )
      throw new HttpsError(
        "invalid-argument",
        "Choose an invoice and give a reason (5–1000 characters).",
      );
    return db.runTransaction(async (tx) => {
      const ref = db.doc(`invoices/${invoiceId}`);
      const snap = await tx.get(ref);
      if (!snap.exists) throw new HttpsError("not-found", "Invoice not found.");
      if (snap.data().status === "void") return { status: "void" };
      tx.update(ref, {
        status: "void",
        voidReason: reason.trim(),
        voidedBy: uid,
        voidedAt: FieldValue.serverTimestamp(),
      });
      return { status: "void" };
    });
  };
  return { requireAdmin, issueInvoice, voidInvoice };
}
module.exports = { createFinanceHandlers };
