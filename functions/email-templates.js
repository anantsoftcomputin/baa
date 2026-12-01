const SITE = "https://bhavansalumniassociation.org";
const SUPPORT = "support@bhavansalumniassociation.org";
const escape = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clean = (v) => String(v ?? "").replace(/[\r\n]/g, " ").trim();
const dateKey = (value) => {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = value.toDate?.() || new Date(value.seconds ? value.seconds * 1000 : value);
  if (!Number.isFinite(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
};
const dayLabel = (value) => {
  const key = dateKey(value);
  return key ? new Date(`${key}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : "To be announced";
};
const time = (v) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(v || "");
  return m ? `${Number(m[1]) % 12 || 12}:${m[2]} ${Number(m[1]) >= 12 ? "PM" : "AM"}` : clean(v);
};
const timeRange = (start, end) => [time(start), time(end)].filter(Boolean).join(" – ");
const money = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value) || 0);
const eventDays = (event) => {
  const start = dateKey(event.start_date);
  const end = dateKey(event.end_date) || start;
  if (!start) return [];
  const days = [];
  for (let day = start; day <= end && days.length < 31; ) {
    days.push(day);
    day = new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  }
  return days;
};
const p = (text) => `<p style="margin:0 0 18px;font-size:16px;line-height:1.8;color:#526070">${text}</p>`;
const fact = (label, value) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e6e9ed;font-size:13px;color:#687583;vertical-align:top;width:35%">${escape(label)}</td><td style="padding:10px 0 10px 14px;border-bottom:1px solid #e6e9ed;font-size:14px;line-height:1.6;color:#182d42;font-weight:600;overflow-wrap:anywhere;word-break:break-word">${escape(value)}</td></tr>`;
const facts = (rows) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 26px;table-layout:fixed">${rows.filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => fact(k, v)).join("")}</table>`;
const section = (title) => `<h2 style="font-family:Georgia,serif;font-size:25px;line-height:1.3;color:#182d42;margin:30px 0 16px">${escape(title)}</h2>`;

function layout({ eyebrow, title, intro, body, cta = "Visit your alumni home", url = `${SITE}/dashboard`, preheader }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(title)}</title><style>@media only screen and (max-width:600px){.outer{padding:12px 8px!important}.content{padding:28px 22px!important}.hero{padding:36px 22px!important}.title{font-size:34px!important}.button{display:block!important;text-align:center!important}}</style></head><body style="margin:0;padding:0;background:#f3f1ec;font-family:Arial,Helvetica,sans-serif;overflow-wrap:anywhere;word-break:break-word;-webkit-text-size-adjust:100%"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escape(preheader || intro)}</div><table role="presentation" cellpadding="0" cellspacing="0" width="100%" bgcolor="#f3f1ec" style="table-layout:fixed"><tr><td class="outer" align="center" style="padding:36px 16px"><table role="presentation" cellpadding="0" cellspacing="0" width="640" style="width:100%;max-width:640px;table-layout:fixed;background:#fff;border-radius:16px;overflow:hidden"><tr><td style="padding:22px 30px;border-top:5px solid #e8851f"><table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td width="58"><img src="${SITE}/BAA.png" width="46" height="46" alt="BAA" style="display:block;object-fit:contain"></td><td style="color:#182d42;font-weight:700;font-size:15px;line-height:1.5">BHAVANS ALUMNI<br><span style="font-size:11px;letter-spacing:3px;color:#79848c">ASSOCIATION</span></td></tr></table></td></tr><tr><td class="hero" bgcolor="#142d43" style="padding:42px 38px"><p style="margin:0 0 16px;color:#f5b66d;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase">${escape(eyebrow)}</p><h1 class="title" style="font-family:Georgia,'Times New Roman',serif;margin:0 0 18px;font-size:42px;line-height:1.15;font-weight:400;color:#fff">${escape(title)}</h1><p style="margin:0;color:#d7e0e7;font-size:16px;line-height:1.8">${escape(intro)}</p></td></tr><tr><td class="content" style="padding:36px 38px">${body}<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 10px" width="100%"><tr><td><a class="button" href="${escape(url)}" style="display:inline-block;background:#e8851f;color:#142d43;text-decoration:none;padding:16px 25px;border-radius:6px;font-size:14px;font-weight:700">${escape(cta)} &rarr;</a></td></tr></table>${p('<span style="font-size:12px">Button not working? <a style="color:#355e7c" href="' + escape(url) + '">Open this link</a>.</span>')}</td></tr><tr><td class="content" bgcolor="#f7f8fa" style="padding:26px 38px;border-top:1px solid #e6e9ed"><p style="margin:0 0 8px;font-family:Georgia,serif;color:#182d42;font-size:19px">Our school. Our stories. Our community.</p><p style="margin:0;font-size:12px;color:#6d7985;line-height:1.8">Bhavans Alumni Association<br>Questions? Reply to this email or write to <a href="mailto:${SUPPORT}" style="color:#355e7c">${SUPPORT}</a>.<br>This is a service email about your alumni account, contribution, or event registration.</p></td></tr></table><p style="font-size:11px;color:#7c858c;margin:20px 0 0">With warm regards, your Bhavans alumni family.</p></td></tr></table></body></html>`;
}

function schedule(event) {
  const activities = Array.isArray(event.subevents) ? event.subevents : [];
  const days = [...new Set([...eventDays(event), ...activities.map((s) => dateKey(s.date)).filter(Boolean)])].sort();
  const block = (s) => `<tr><td style="padding:14px 16px;border-bottom:1px solid #e6e9ed"><p style="margin:0 0 5px;color:#182d42;font-size:16px;font-weight:700">${escape(s.name || "Activity")}</p>${s.description ? `<p style="margin:0 0 8px;color:#526070;font-size:14px;line-height:1.7;white-space:pre-line">${escape(s.description)}</p>` : ""}<p style="margin:0;color:#7c561e;font-size:12px;line-height:1.8">${escape([timeRange(s.start_time, s.end_time), s.location, Number(s.max_participants) > 0 ? `Up to ${s.max_participants} participants` : ""].filter(Boolean).join(" · "))}</p></td></tr>`;
  let html = section("Your programme, day by day");
  let text = "\nYOUR PROGRAMME, DAY BY DAY\n";
  for (const [i, day] of days.entries()) {
    const entries = activities.filter((s) => dateKey(s.date) === day);
    html += `<h3 style="font-size:15px;line-height:1.6;color:#182d42;margin:24px 0 10px">DAY ${i + 1} &nbsp;·&nbsp; ${escape(dayLabel(day))}</h3>`;
    html += entries.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f7f8fa">${entries.map(block).join("")}</table>` : p("The detailed programme for this day will be announced on the event page.");
    text += `\nDay ${i + 1}: ${dayLabel(day)}\n${entries.length ? entries.map((s) => [s.name, s.description, timeRange(s.start_time, s.end_time), s.location].filter(Boolean).join(" — ")).join("\n") : "Detailed programme to be announced."}\n`;
  }
  const undated = activities.filter((s) => !dateKey(s.date));
  if (undated.length) {
    html += section("Activities · dates to be announced") + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f7f8fa">${undated.map(block).join("")}</table>`;
    text += "\nActivities — dates to be announced\n" + undated.map((s) => [s.name, s.description, timeRange(s.start_time, s.end_time), s.location].filter(Boolean).join(" — ")).join("\n");
  }
  if (!days.length && !undated.length) html += p("The programme will be announced on the event page.");
  return { html, text };
}

function renderEmail(kind, data) {
  const name = data.name || "Bhavanite";
  const greeting = `Dear ${escape(name)},`;
  if (kind === "welcome") {
    const title = "Once a Bhavanite. Always connected.";
    return { subject: "Welcome to your Bhavans alumni family", html: layout({ eyebrow: "A familiar place. A new beginning.", title,
      intro: "Thank you for being part of the Bhavans Alumni Association.", body: p(greeting) + p("Some connections stay with us long after the last school bell. We’re so glad to welcome you to a community built on shared memories, lasting friendships, and the spirit of giving back.") + section("Make yourself at home") + facts([["01 · Reconnect", "Complete your profile and find your batchmates."], ["02 · Come together", "Discover reunions and events, and make new memories."], ["03 · Give back", "Support the initiatives that matter to our alumni community."]]) + p("Already a lifetime member? Claim your LM account from the Membership page using your LM number. You do not need to pay for membership again.") }),
      text: `Dear ${name},\n\nThank you for being part of the Bhavans Alumni Association. ${title}\nComplete your profile, reconnect with batchmates, discover events and support community initiatives.\nAlready a lifetime member? Claim your LM account on the Membership page without paying again.\n${SITE}/dashboard\nQuestions: ${SUPPORT}` };
  }
  if (kind === "contribution" || kind === "membership") {
    const contribution = kind === "contribution";
    const title = contribution ? "Your generosity makes a difference." : "A lifetime of belonging.";
    const rows = [["For", data.initiativeName || "Alumni membership"], ["Amount received", money(data.amount)], ["Payment reference", data.paymentId], ["Date", dayLabel(data.date)]];
    return { subject: contribution ? "Thank you for your contribution to Bhavans Alumni Association" : "Your Bhavans alumni membership is confirmed",
      html: layout({ eyebrow: contribution ? "A little kindness. A lasting impact." : "Membership confirmed", title,
        intro: contribution ? "Thank you for helping our alumni community move forward." : "Thank you for becoming a member of the Bhavans Alumni Association.",
        body: p(greeting) + p(contribution ? "We have received your contribution. Your support helps turn our community’s shared intentions into meaningful action." : "Your membership payment has been received and your account has been updated. We look forward to many more connections, conversations, and celebrations together.") + facts(rows) + p("Please keep this email for your records. For any questions about your payment, reply with the payment reference above.") }),
      text: `Dear ${name},\n\n${title}\n${rows.map(([k, v]) => `${k}: ${v || "—"}`).join("\n")}\nThis acknowledges your payment; it is not a tax-exemption certificate.\n${SITE}/dashboard\nQuestions: ${SUPPORT}` };
  }
  const event = data.event || {};
  const registration = data.registration || {};
  const reminder = kind === "reminder";
  const confirmed = registration.status === "confirmed";
  const title = reminder ? "See you soon, Bhavanite." : confirmed ? "You’re on the guest list." : "Your reunion starts here.";
  const eventName = event.name || event.title || "Alumni event";
  const rows = [["Event", eventName], ["From", dayLabel(event.start_date)], ["Through", dayLabel(event.end_date || event.start_date)],
    ["Time (IST)", timeRange(event.start_time, event.end_time) || "To be announced"], ["Venue", event.location || "To be announced"],
    ["Registration", confirmed ? "Confirmed" : "Payment pending — place not yet confirmed"], ["Registration ID", data.registrationId],
    ["Guests", (registration.guests || []).map((g) => g.name).join(", ") || "No guests"], ["Total fee", money(registration.total_amount)],
    ["Amount received", money(registration.amount_paid || registration.offline_amount_paid || 0)],
    ["Balance due", money(Math.max(0, Number(registration.total_amount || 0) - Number(registration.amount_paid || registration.offline_amount_paid || 0)))]];
  const programme = schedule(event);
  const url = `${SITE}/events/${encodeURIComponent(data.eventId)}`;
  const intro = reminder ? `${eventName} ${data.reminderLabel || "is coming up"}. Here’s everything you need to plan your visit.` : `${eventName} · ${confirmed ? "Your registration is confirmed. We can’t wait to welcome you." : "We’ve received your registration. Complete payment to confirm your place."}`;
  return { subject: clean(`${reminder ? "Reminder" : confirmed ? "Registration confirmed" : "Registration received — payment pending"}: ${eventName}`),
    html: layout({ eyebrow: reminder ? "Good memories are just around the corner" : "Let’s make more memories", title, intro,
      body: p(greeting) + (event.description ? p(escape(event.description).replace(/\n/g, "<br>")) : "") + facts(rows) + programme.html + p("All times are in Indian Standard Time (IST). The event page carries the latest programme and venue details. Keep your registration ID handy when you arrive."),
      cta: confirmed ? "View event details" : "View event & complete registration", url }),
    text: `Dear ${name},\n\n${intro}\n${event.description || ""}\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n${programme.text}\nAll times are IST. Check the event page for the latest details.\n${url}\nQuestions: ${SUPPORT}` };
}

module.exports = { renderEmail, eventDays, dateKey, dayLabel, SITE, SUPPORT };
