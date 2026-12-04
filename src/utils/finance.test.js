import { csvCell, financeRows, invoiceHtml } from "./finance";
test("the finance ledger merges settled orders and payments without double counting", () => {
  const rows = financeRows({
    paymentOrders: [{ id: "order1", status: "created", amount: 4130 }],
    payments: [
      { id: "pay1", orderId: "order1", status: "completed", amount: 4130 },
      { id: "historic", status: "completed", amount: 500 },
    ],
  });
  expect(rows).toHaveLength(2);
  expect(rows.find((r) => r.orderId === "order1")).toMatchObject({
    paymentId: "pay1",
    status: "paid",
    amount: 4130,
  });
  expect(rows.reduce((sum, r) => sum + r.amount, 0)).toBe(4630);
});
test("CSV export escapes delimiters and prevents spreadsheet formula execution", () => {
  expect(csvCell('a,"b')).toBe('"a,""b"');
  expect(csvCell("=HYPERLINK(1)")).toBe('"\'=HYPERLINK(1)"');
  expect(csvCell("+919876543210")).toBe('"\'+919876543210"');
});
test("printable invoices escape billing content and include void audit details", () => {
  const html = invoiceHtml({
    number: "BAA-INV-000001",
    status: "void",
    issuer: { name: "BAA" },
    billing: { username: '<script>alert("x")</script>' },
    amount: 4130,
    voidReason: "Incorrect address",
  });
  expect(html).not.toContain("<script>");
  expect(html).toContain("&lt;script&gt;");
  expect(html).toContain("Incorrect address");
  expect(html).toContain("VOID");
});
