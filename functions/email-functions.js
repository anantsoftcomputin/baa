const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentCreated, onDocumentWritten } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret, defineString } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const nodemailer = require("nodemailer");
const { createEmailService } = require("./email-service");
const { SUPPORT } = require("./email-templates");

module.exports = function emailFunctions(admin) {
  const region = "asia-south1";
  const password = defineSecret("SMTP_PASSWORD");
  const host = defineString("SMTP_HOST", { default: "smtpout.secureserver.net" });
  const port = defineString("SMTP_PORT", { default: "465" });
  const user = defineString("SMTP_USER", { default: SUPPORT });
  const enabled = defineString("EMAIL_ENABLED", { default: "false" });
  let transport;
  const service = createEmailService({
    db: admin.firestore(), auth: { getUser: (uid) => admin.auth().getUser(uid) }, FieldValue: admin.firestore.FieldValue, logger,
    send: async (mail) => {
      if (!transport) transport = nodemailer.createTransport({
        host: host.value(), port: Number(port.value()), secure: Number(port.value()) === 465,
        requireTLS: true, auth: { user: user.value(), pass: password.value() },
        connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
        tls: { minVersion: "TLSv1.2" }, disableFileAccess: true, disableUrlAccess: true,
      });
      const result = await transport.sendMail({ from: { name: "Bhavans Alumni Association", address: user.value() }, ...mail });
      if (!result.accepted?.length) throw Object.assign(new Error("SMTP did not accept the message"), { code: "EENVELOPE" });
    },
  });
  return {
    recordFirstLogin: onCall({ region }, (request) => service.welcome(request, HttpsError)),
    emailEventRegistration: onDocumentWritten({ region, document: "eventRegistrations/{registrationId}", retry: true }, (event) => {
      if (!event.data) return;
      return service.registrationWritten(event.params.registrationId,
        event.data.before.exists ? event.data.before.data() : null,
        event.data.after.exists ? event.data.after.data() : null);
    }),
    emailPaymentReceipt: onDocumentCreated({ region, document: "payments/{paymentId}", retry: true }, (event) => {
      if (event.data) return service.paymentCreated(event.params.paymentId, event.data.data());
    }),
    processAlumniEmails: onSchedule({ region, schedule: "every 5 minutes", timeZone: "Asia/Kolkata",
      secrets: [password], maxInstances: 1, concurrency: 1, timeoutSeconds: 540, retryCount: 0,
    }, async () => {
      if (enabled.value() !== "true") return;
      // A temporary reminder-generation failure must not hold up payment receipts.
      try { await service.reminders(); }
      catch (error) { logger.error("Event reminder generation failed", { code: String(error.code || "unknown").slice(0, 60) }); }
      await service.drain();
    }),
  };
};
