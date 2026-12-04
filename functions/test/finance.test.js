const test = require("node:test");
const assert = require("node:assert/strict");
const { createFinanceHandlers } = require("../finance");
class HttpsError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
const docs = new Map();
const db = {
  doc: (path) => ({
    path,
    get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
  }),
  async runTransaction(fn) {
    for (;;) {
      const reads = new Map();
      const writes = [];
      let wrote = false;
      const result = await fn({
        get: async (ref) => {
          assert.equal(wrote, false);
          const data = docs.get(ref.path);
          reads.set(ref.path, data);
          return { exists: data !== undefined, data: () => data };
        },
        set: (ref, value) => {
          wrote = true;
          writes.push(() => docs.set(ref.path, value));
        },
        create: (ref, value) => {
          wrote = true;
          writes.push(() => {
            assert.equal(docs.has(ref.path), false);
            docs.set(ref.path, value);
          });
        },
        update: (ref, value) => {
          wrote = true;
          writes.push(() =>
            docs.set(ref.path, { ...docs.get(ref.path), ...value }),
          );
        },
      });
      if ([...reads].some(([path, value]) => docs.get(path) !== value))
        continue;
      writes.forEach((write) => write());
      return result;
    }
  },
};
const handlers = createFinanceHandlers({
  db,
  HttpsError,
  FieldValue: { serverTimestamp: () => "now" },
});
const req = (data, uid = "admin") => ({ auth: { uid }, data });
const billing = {
  username: "Member Name",
  email: "member@example.org",
  street_address: "12 School Road, Vadodara, Gujarat",
  batchyear: 2008,
};
test.beforeEach(() => {
  docs.clear();
  docs.set("users/admin", { userRole: "Admin" });
  docs.set("users/member", {
    ...billing,
    membership_number: "LM-1005",
    userRole: "User",
  });
  docs.set("financeSettings/issuer", {
    name: "BAA",
    address: "School Road, Vadodara",
    email: "support@example.org",
  });
  docs.set("payments/cca_1", {
    userId: "member",
    paymentId: "cca_1",
    amount: 4130,
    currency: "INR",
    purpose: "membership",
    status: "completed",
    environment: "production",
    billing,
    createdAt: "paid-date",
  });
});
test("invoice operations enforce admin access and validate references", async () => {
  await assert.rejects(
    handlers.issueInvoice({ data: { paymentId: "cca_1" } }),
    { code: "unauthenticated" },
  );
  await assert.rejects(
    handlers.issueInvoice(req({ paymentId: "cca_1" }, "member")),
    { code: "permission-denied" },
  );
  await assert.rejects(
    handlers.voidInvoice(
      req({ invoiceId: "cca_1", reason: "Invalid document" }, "member"),
    ),
    { code: "permission-denied" },
  );
  await assert.rejects(handlers.issueInvoice(req({ paymentId: "../cca_1" })), {
    code: "invalid-argument",
  });
});
test("only completed real payments can receive invoices", async () => {
  for (const overrides of [
    { status: "pending" },
    { environment: "test" },
    { amount: -1 },
  ]) {
    docs.set("payments/invalid", {
      ...docs.get("payments/cca_1"),
      ...overrides,
    });
    await assert.rejects(handlers.issueInvoice(req({ paymentId: "invalid" })), {
      code: "failed-precondition",
    });
    assert.equal(docs.has("invoices/invalid"), false);
    assert.equal(docs.has("counters/invoices"), false);
  }
});
test("issuance is idempotent and freezes the billing snapshot and issuer", async () => {
  const result = await handlers.issueInvoice(req({ paymentId: "cca_1" }));
  assert.equal(result.number, "BAA-INV-000001");
  docs.set("users/member", { username: "Changed name" });
  docs.set("financeSettings/issuer", {
    name: "Changed issuer",
    address: "Changed",
  });
  assert.deepEqual(
    await handlers.issueInvoice(req({ paymentId: "cca_1" })),
    result,
  );
  const invoice = docs.get("invoices/cca_1");
  assert.equal(invoice.billing.username, "Member Name");
  assert.equal(invoice.issuer.name, "BAA");
  assert.equal(invoice.membershipNumber, "LM-1005");
  assert.equal(docs.get("counters/invoices").lastNumber, 1);
});
test("simultaneous invoice issuance uses unique numbers and deduplicates the same payment", async () => {
  docs.set("payments/cca_2", {
    ...docs.get("payments/cca_1"),
    paymentId: "cca_2",
  });
  const [a, b, duplicate] = await Promise.all(
    ["cca_1", "cca_2", "cca_1"].map((paymentId) =>
      handlers.issueInvoice(req({ paymentId })),
    ),
  );
  assert.equal(a.number, duplicate.number);
  assert.notEqual(a.number, b.number);
  assert.equal(docs.get("counters/invoices").lastNumber, 2);
});
test("void keeps the invoice and original payment with an audit reason", async () => {
  await handlers.issueInvoice(req({ paymentId: "cca_1" }));
  await assert.rejects(
    handlers.voidInvoice(req({ invoiceId: "cca_1", reason: "" })),
    { code: "invalid-argument" },
  );
  await handlers.voidInvoice(
    req({ invoiceId: "cca_1", reason: "Incorrect billing details" }),
  );
  const invoice = docs.get("invoices/cca_1");
  assert.equal(invoice.status, "void");
  assert.equal(invoice.voidedBy, "admin");
  assert.equal(invoice.voidReason, "Incorrect billing details");
  assert.equal(docs.get("payments/cca_1").status, "completed");
  assert.equal(
    (await handlers.issueInvoice(req({ paymentId: "cca_1" }))).number,
    invoice.number,
  );
});
test("issuer address and customer address must exist before issuance", async () => {
  docs.set("financeSettings/issuer", { name: "BAA" });
  await assert.rejects(handlers.issueInvoice(req({ paymentId: "cca_1" })), {
    code: "failed-precondition",
  });
  docs.set("financeSettings/issuer", { name: "BAA", address: "School Road" });
  docs.set("payments/cca_1", {
    ...docs.get("payments/cca_1"),
    billing: { username: "Member", email: "member@example.org" },
  });
  await assert.rejects(handlers.issueInvoice(req({ paymentId: "cca_1" })), {
    code: "failed-precondition",
  });
  assert.equal(docs.has("counters/invoices"), false);
});
