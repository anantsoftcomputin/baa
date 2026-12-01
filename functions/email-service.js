const crypto = require("crypto");
const { renderEmail, eventDays, dateKey, SUPPORT } = require("./email-templates");
const hash = (...values) => crypto.createHash("sha256").update(JSON.stringify(values)).digest("hex");
const revision = (registration) => String(registration.createdAt?.toMillis?.() || registration.createdAt?.seconds || registration.createdAt || "original");
const confirmed = (r) => r?.status === "confirmed" && ["paid", "free"].includes(r.payment_status);
const nextDay = (day) => new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

function createEmailService({ db, auth, FieldValue, send, logger, now = Date.now, dailyLimit = 450 }) {
  async function enqueue(key, job) {
    const ref = db.doc(`emailOutbox/${hash(key)}`);
    return db.runTransaction(async (tx) => {
      const existing = await tx.get(ref);
      if (existing.exists) return false;
      tx.create(ref, { ...job, status: "queued", attempts: 0, nextAttemptAt: now(), createdAt: FieldValue.serverTimestamp() });
      return true;
    });
  }

  async function welcome(request, HttpsError) {
    if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in to continue.");
    if (request.auth.token.email_verified !== true) throw new HttpsError("permission-denied", "Please verify your email first.");
    const profile = await db.doc(`users/${request.auth.uid}`).get();
    if (!profile.exists) throw new HttpsError("failed-precondition", "Please complete your profile first.");
    const queued = await enqueue(["welcome", request.auth.uid], { kind: "welcome", userId: request.auth.uid });
    return { queued };
  }

  async function registrationWritten(id, before, after) {
    if (!after || !after.userId || !after.eventId) return;
    const stage = confirmed(after) ? "confirmed" : after.status === "pending_payment" ? "pending" : null;
    if (!stage || (before && (stage !== "confirmed" || confirmed(before)))) return;
    await enqueue(["registration", id, revision(after), stage], {
      kind: "registration", userId: after.userId, eventId: after.eventId, registrationId: id,
      registrationRevision: revision(after), stage,
    });
  }

  async function paymentCreated(id, payment) {
    if (payment.status !== "completed" || payment.environment === "test" || !["initiative", "membership"].includes(payment.purpose)) return;
    await enqueue(["payment", id], { kind: payment.purpose === "initiative" ? "contribution" : "membership", userId: payment.userId, paymentId: id });
  }

  async function prepare(job) {
    if (job.kind === "smtp_test") {
      const mail = renderEmail("welcome", { name: "Email delivery test" });
      return { ...mail, to: SUPPORT, subject: "[SMTP SETUP TEST] Bhavans alumni email delivery is connected",
        text: `SMTP SETUP TEST — No member account was created.\n\n${mail.text}`,
        html: mail.html.replace(/(<body[^>]*>)/, '$1<div style="padding:16px;background:#fff1ce;color:#142d43;text-align:center;font-family:Arial;font-weight:bold">SMTP SETUP TEST · No member account was created.</div>') };
    }
    let account;
    try { account = await auth.getUser(job.userId); }
    catch (error) { if (error.code === "auth/user-not-found") return null; throw error; }
    // Recipients come from verified Authentication records, never client-editable profile email fields.
    if (!account.email || !account.emailVerified || account.disabled) return null;
    const profile = await db.doc(`users/${job.userId}`).get();
    const data = { name: profile.exists ? profile.data().username || account.displayName : account.displayName };
    if (["contribution", "membership"].includes(job.kind)) {
      const payment = await db.doc(`payments/${job.paymentId}`).get();
      if (!payment.exists || payment.data().userId !== job.userId || payment.data().status !== "completed" || payment.data().environment === "test") return null;
      const paid = payment.data();
      if ((job.kind === "contribution" && paid.purpose !== "initiative") || (job.kind === "membership" && paid.purpose !== "membership")) return null;
      Object.assign(data, { amount: paid.amount, paymentId: job.paymentId, date: paid.createdAt });
      if (job.kind === "contribution" && paid.refId) {
        const initiative = await db.doc(`initiatives/${paid.refId}`).get();
        data.initiativeName = initiative.exists ? initiative.data().name || "Alumni initiative" : "Alumni initiative";
      }
    }
    if (["registration", "reminder"].includes(job.kind)) {
      const [event, registration] = await Promise.all([db.doc(`events/${job.eventId}`).get(), db.doc(`eventRegistrations/${job.registrationId}`).get()]);
      if (!event.exists || !registration.exists || registration.data().userId !== job.userId || registration.data().eventId !== job.eventId || revision(registration.data()) !== job.registrationRevision) return null;
      const r = registration.data();
      if (event.data().status === "cancelled" || event.data().cancelled === true) return null;
      if (job.kind === "reminder" && (!confirmed(r) || dateKey(event.data().start_date) !== job.eventStartDate || dateKey(event.data().end_date || event.data().start_date) !== job.eventEndDate || now() >= job.expiresAt)) return null;
      if (job.stage === "pending" && r.status !== "pending_payment") return null;
      if (job.stage === "confirmed" && !confirmed(r)) return null;
      Object.assign(data, { event: event.data(), eventId: job.eventId, registration: r, registrationId: job.registrationId, reminderLabel: job.reminderLabel });
    }
    return { to: account.email, ...renderEmail(job.kind, data) };
  }

  async function deliver(id) {
    const ref = db.doc(`emailOutbox/${id}`);
    const today = dateKey(new Date(now()));
    const quotaRef = db.doc(`emailDailyUsage/${today}`);
    const job = await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      if (!snapshot.exists) return null;
      const data = snapshot.data();
      if (!["queued", "sending"].includes(data.status) || data.nextAttemptAt > now()) return null;
      if ((data.attempts || 0) >= 6) {
        tx.update(ref, { status: "failed", nextAttemptAt: FieldValue.delete(), failureCode: "attempt_limit" });
        return null;
      }
      const usage = await tx.get(quotaRef);
      if ((usage.exists ? usage.data().attempts : 0) >= dailyLimit) {
        tx.update(ref, { status: "queued", nextAttemptAt: Date.parse(`${nextDay(today)}T00:05:00+05:30`) });
        return null;
      }
      tx.set(quotaRef, { attempts: (usage.exists ? usage.data().attempts : 0) + 1, updatedAt: FieldValue.serverTimestamp() });
      // A crashed worker becomes retryable after its lease expires. SMTP has no exactly-once API.
      const lease = crypto.randomUUID();
      tx.update(ref, { status: "sending", lease, attempts: (data.attempts || 0) + 1, nextAttemptAt: now() + 3 * 60000 });
      return { ...data, lease, attempts: (data.attempts || 0) + 1 };
    });
    if (!job) return;
    const finish = async (updates) => db.runTransaction(async (tx) => {
      const current = await tx.get(ref);
      if (current.exists && current.data().lease === job.lease) tx.update(ref, { ...updates, lease: FieldValue.delete() });
    });
    try {
      const mail = await prepare(job);
      if (!mail) {
        await finish({ status: "skipped", nextAttemptAt: FieldValue.delete(), skipReason: "recipient_or_source_no_longer_eligible" });
        return;
      }
      await send({ ...mail, messageId: `<${id}@bhavansalumniassociation.org>`, replyTo: SUPPORT });
      await finish({ status: "sent", sentAt: FieldValue.serverTimestamp(), nextAttemptAt: FieldValue.delete() });
    } catch (error) {
      // Do not persist SMTP responses, addresses, credentials, or message bodies in logs.
      const code = /^[A-Z_0-9/-]{1,60}$/i.test(error.code || "") ? error.code : "delivery_failed";
      logger.error("Transactional email delivery failed", { jobId: id, code, responseCode: Number(error.responseCode) || null });
      const terminal = job.attempts >= 6 || (error.code === "EENVELOPE" && Number(error.responseCode) >= 500);
      const backoff = [60000, 5 * 60000, 30 * 60000, 2 * 3600000, 6 * 3600000][Math.min(job.attempts - 1, 4)];
      await finish({ status: terminal ? "failed" : "queued", failureCode: code,
        nextAttemptAt: terminal ? FieldValue.delete() : now() + backoff });
    }
  }

  async function drain() {
    const jobs = await db.collection("emailOutbox").where("nextAttemptAt", "<=", now()).orderBy("nextAttemptAt").limit(20).get();
    for (const job of jobs.docs) await deliver(job.id);
  }

  async function reminders() {
    const instant = new Date(now());
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(instant));
    if (hour < 8 || hour >= 20) return;
    const today = dateKey(instant);
    const marker = db.doc(`emailReminderRuns/${today}`);
    if ((await marker.get()).exists) return;
    let cursor;
    do {
      let query = db.collection("events").orderBy("__name__").limit(100);
      if (cursor) query = query.startAfter(cursor);
      const events = await query.get();
      for (const event of events.docs) {
        const data = event.data();
        const start = dateKey(data.start_date);
        if (!start || data.status === "cancelled" || data.cancelled === true) continue;
        const daysAway = Math.round((Date.parse(`${start}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
        const onDay = eventDays(data).includes(today);
        if (![1, 3].includes(daysAway) && !onDay) continue;
        let registrationCursor;
        do {
          let registrationsQuery = db.collection("eventRegistrations").where("eventId", "==", event.id).orderBy("__name__").limit(100);
          if (registrationCursor) registrationsQuery = registrationsQuery.startAfter(registrationCursor);
          const registrations = await registrationsQuery.get();
          for (const registration of registrations.docs) {
            const r = registration.data();
            if (!confirmed(r)) continue;
            await enqueue(["reminder", registration.id, revision(r), today, start, dateKey(data.end_date || data.start_date)], {
              kind: "reminder", userId: r.userId, registrationId: registration.id, registrationRevision: revision(r), eventId: event.id,
              eventStartDate: start, eventEndDate: dateKey(data.end_date || data.start_date),
              expiresAt: Date.parse(`${today}T23:59:59+05:30`), reminderLabel: onDay ? "is happening today" : `begins in ${daysAway === 1 ? "one day" : "three days"}`,
            });
          }
          registrationCursor = registrations.size === 100 ? registrations.docs.at(-1) : null;
        } while (registrationCursor);
      }
      cursor = events.size === 100 ? events.docs.at(-1) : null;
    } while (cursor);
    await marker.set({ completedAt: FieldValue.serverTimestamp() });
  }

  return { enqueue, welcome, registrationWritten, paymentCreated, prepare, deliver, drain, reminders };
}

module.exports = { createEmailService, revision, hash };
