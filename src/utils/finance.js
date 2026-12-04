import { formatCurrency, formatDate, toDate } from "./format";

export const financeRows = ({ paymentOrders = [], payments = [] }) => {
  const byOrder = new Map(
    payments.filter((p) => p.orderId).map((p) => [p.orderId, p]),
  );
  const orderIds = new Set(paymentOrders.map((o) => o.id));
  const rows = paymentOrders.map((o) => ({
    ...o,
    orderId: o.id,
    paymentId: byOrder.get(o.id)?.id || o.paymentId || "",
    billing: o.billing || byOrder.get(o.id)?.billing,
    status: byOrder.get(o.id)?.status === "completed" ? "paid" : o.status,
  }));
  payments
    .filter((p) => !orderIds.has(p.orderId))
    .forEach((p) =>
      rows.push({
        ...p,
        paymentId: p.id,
        status: p.status === "completed" ? "paid" : p.status,
      }),
    );
  return rows.sort(
    (a, b) =>
      (toDate(b.createdAt)?.getTime() || 0) -
      (toDate(a.createdAt)?.getTime() || 0),
  );
};
export const csvCell = (value) => {
  let text = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};
export const downloadCsv = (name, rows) => {
  const url = URL.createObjectURL(
    new Blob(
      ["\uFEFF", rows.map((row) => row.map(csvCell).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
};
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const invoiceHtml = (invoice) => {
  const i = invoice;
  const b = i.billing || {};
  const issuer = i.issuer || {};
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escape(i.number)}</title><style>body{font:15px Arial,sans-serif;color:#172b24;max-width:800px;margin:40px auto;padding:20px}h1{font-size:28px}table{width:100%;border-collapse:collapse;margin:30px 0}td,th{text-align:left;padding:14px;border-bottom:1px solid #ddd}.address{white-space:pre-line}small{color:#555}@media print{body{margin:0}}</style></head><body>
    <h1>${escape(issuer.name)}</h1><p class="address">${escape(issuer.address)}</p><p>${escape(issuer.email)} ${escape(issuer.phone)}</p><hr>
    <h2>Payment invoice ${escape(i.number)}${i.status === "void" ? " · VOID" : ""}</h2><p>Issued: ${escape(formatDate(i.createdAt))}<br>Payment date: ${escape(formatDate(i.paymentDate))}</p>
    <h3>Bill to</h3><p>${escape(b.username)}<br>${escape(b.email)}<br>${escape(b.phone_number)}</p><p class="address">${escape([b.street_address, b.city, b.state, b.country, b.postal_code].filter(Boolean).join(", "))}</p><p>Batch: ${escape(b.batchyear)} · Membership: ${escape(i.membershipNumber || "—")}</p>
    <table><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody><tr><td>${escape(i.description)}</td><td>${escape(formatCurrency(i.amount))}</td></tr><tr><th>Total paid</th><th>${escape(formatCurrency(i.amount))}</th></tr></tbody></table>
    <p>Payment reference: ${escape(i.paymentId)}<br>Order: ${escape(i.orderId)}</p>${i.status === "void" ? `<p>Voided: ${escape(formatDate(i.voidedAt))}<br>Reason: ${escape(i.voidReason)}</p>` : ""}<small>Issued against a recorded payment. This document does not specify GST or a tax breakdown.</small></body></html>`;
};
export const printInvoice = (invoice) => {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  frame.title = "Invoice print preview";
  frame.onload = () => {
    frame.contentWindow.addEventListener("afterprint", () => frame.remove(), { once: true });
    frame.contentWindow.focus();
    frame.contentWindow.print();
  };
  frame.srcdoc = invoiceHtml(invoice);
  document.body.appendChild(frame);
};
