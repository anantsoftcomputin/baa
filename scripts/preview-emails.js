/** Generates local previews. --send sends the four clearly labelled previews to the support mailbox. */
const fs = require("fs");
const path = require("path");
const { renderEmail, SUPPORT } = require("../functions/email-templates");
const root = path.join(__dirname, "..", "private-data", "email-previews");
const sample = {
  name: "Bhavanite", amount: 1000, paymentId: "PREVIEW-NO-PAYMENT", date: "2027-01-02", initiativeName: "PREVIEW · Alumni community initiative",
  eventId: "preview", registrationId: "PREVIEW-NOT-A-REAL-REGISTRATION",
  registration: { status: "confirmed", payment_status: "paid", total_amount: 15000, amount_paid: 15000, guests: [{ name: "A fellow Bhavanite" }] },
  event: { name: "PREVIEW · Alumni reunion", description: "Two days of friendship, shared stories, and new memories. This is sample content for reviewing the email design.",
    start_date: "2027-01-02", end_date: "2027-01-03", start_time: "09:00", end_time: "18:00", location: "School campus · sample venue",
    subevents: [
      { name: "A warm welcome", date: "2027-01-02", start_time: "09:00", end_time: "10:00", description: "Check in, collect your badge, and find a familiar face.", location: "Reception" },
      { name: "Back to our classrooms", date: "2027-01-02", start_time: "11:00", description: "A walk down memory lane with the people who shared it.", location: "School campus" },
      { name: "The reunion lunch", date: "2027-01-03", start_time: "12:30", end_time: "14:00", description: "Good food, old friends, and plenty to catch up on.", location: "Main hall" },
      { name: "Until next time", date: "2027-01-03", start_time: "17:00", description: "Batch photographs and a few more memories to take home.", location: "School grounds" },
    ] }, reminderLabel: "begins in three days",
};

async function main() {
  fs.mkdirSync(root, { recursive: true });
  let transport;
  if (process.argv.includes("--send")) {
    if (!process.env.SMTP_PASSWORD) throw new Error("Set SMTP_PASSWORD in the process environment before sending previews.");
    transport = require("../functions/node_modules/nodemailer").createTransport({
      host: process.env.SMTP_HOST || "smtpout.secureserver.net", port: Number(process.env.SMTP_PORT || 465), secure: Number(process.env.SMTP_PORT || 465) === 465,
      requireTLS: true, auth: { user: SUPPORT, pass: process.env.SMTP_PASSWORD }, connectionTimeout: 15000, socketTimeout: 20000, tls: { minVersion: "TLSv1.2" },
    });
    await transport.verify();
  }
  try {
    for (const kind of ["welcome", "contribution", "registration", "reminder"]) {
      const mail = renderEmail(kind, sample);
      fs.writeFileSync(path.join(root, `${kind}.html`), mail.html);
      fs.writeFileSync(path.join(root, `${kind}.txt`), mail.text);
      if (transport) {
        const result = await transport.sendMail({ from: { name: "Bhavans Alumni Association", address: SUPPORT }, to: SUPPORT, replyTo: SUPPORT,
          ...mail, subject: `[TEMPLATE PREVIEW] ${mail.subject}`,
          html: mail.html.replace(/(<body[^>]*>)/, '$1<div style="padding:16px;background:#fff1ce;color:#142d43;text-align:center;font-family:Arial;font-weight:bold">TEMPLATE PREVIEW · No payment or registration was made.</div>'),
          text: `TEMPLATE PREVIEW — No payment or registration was made.\n\n${mail.text}`,
        });
        console.log(`${kind}: ${result.accepted.length ? "accepted by SMTP" : "not accepted"}`);
      }
    }
    console.log(`Previews: ${root}`);
  } finally { transport?.close(); }
}
main().catch((error) => { console.error("Email preview failed", { code: error.code || "unknown", responseCode: error.responseCode || null }); process.exitCode = 1; });
