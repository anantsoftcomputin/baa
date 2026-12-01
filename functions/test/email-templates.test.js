const test = require("node:test");
const assert = require("node:assert/strict");
const { renderEmail, eventDays, dateKey } = require("../email-templates");
const event = { name: "Alumni reunion", description: "Two days together", start_date: "2027-01-02", end_date: "2027-01-03", location: "Campus", start_time: "09:00", end_time: "18:00",
  subevents: [{ name: "Welcome", date: "2027-01-02", start_time: "09:00", location: "Hall" }, { name: "Celebration", date: "2027-01-03", description: "Music and memories" }, { name: "Batch photos" }] };
test("event dates include both days and timestamps use IST", () => {
  assert.deepEqual(eventDays(event), ["2027-01-02", "2027-01-03"]);
  assert.equal(dateKey(new Date("2027-01-01T20:00:00Z")), "2027-01-02");
  assert.deepEqual(eventDays({ start_date: "2027-01-02" }), ["2027-01-02"]);
  assert.deepEqual(eventDays({}), []);
});
test("registration emails include every day, undated activities, guests, venue and payment status", () => {
  const mail = renderEmail("registration", { name: "Member", event, eventId: "event-id", registrationId: "r1", registration: { status: "confirmed", total_amount: 15000, amount_paid: 15000, guests: [{ name: "Spouse" }] } });
  for (const value of ["Welcome", "Celebration", "Batch photos", "Spouse", "Campus", "9:00 AM", "Saturday, 2 January 2027", "Sunday, 3 January 2027", "r1", "₹15,000.00", "Confirmed"]) {
    assert.ok(mail.html.includes(value), value);
    if (!["Confirmed", "₹15,000.00"].includes(value)) assert.ok(mail.text.includes(value), `text: ${value}`);
  }
  assert.ok(mail.html.includes('max-width:600px'));
  assert.ok(mail.html.includes('role="presentation"'));
});
test("pending registrations never claim a confirmed place or a paid fee", () => {
  const mail = renderEmail("registration", { event, eventId: "e1", registration: { status: "pending_payment", total_amount: 5000 } });
  assert.match(mail.subject, /payment pending/);
  assert.match(mail.text, /place not yet confirmed/);
  assert.match(mail.text, /Amount received: ₹0.00/);
  assert.match(mail.text, /Balance due: ₹5,000.00/);
});
test("all templates escape user data and prevent subject header injection", () => {
  const mail = renderEmail("registration", { name: '<script>alert("x")</script>', event: { ...event, name: "Reunion\r\nBcc: attacker@example.test", description: '<img src=x onerror="alert(1)">' }, eventId: "e1", registration: {} });
  assert.ok(!mail.subject.includes("\n"));
  assert.ok(!mail.html.includes("<script>"));
  assert.ok(mail.html.includes("&lt;script&gt;"));
  assert.ok(!mail.html.includes('<img src=x'));
  assert.ok(mail.html.includes("&lt;img src=x"));
});
test("welcome, contribution, membership and reminder templates have useful text alternatives", () => {
  for (const kind of ["welcome", "contribution", "membership", "reminder"]) {
    const mail = renderEmail(kind, { name: "Member", event, eventId: "e1", registration: { status: "confirmed" }, amount: 1000, paymentId: "cca_123", date: "2027-01-02", initiativeName: "Library fund" });
    assert.ok(mail.subject.length > 15);
    assert.ok(mail.text.includes("support@bhavansalumniassociation.org"));
    assert.ok(mail.html.includes("https://bhavansalumniassociation.org"));
    if (["contribution", "membership"].includes(kind)) assert.ok(mail.text.includes("cca_123"));
  }
});
