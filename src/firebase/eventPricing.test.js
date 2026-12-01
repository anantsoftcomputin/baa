import { eventAlumniFee, eventRegistrationTotal, DEFAULT_MEMBERSHIP_FEE } from "./firestore";
jest.mock("./config", () => ({ db: {} }));

const reunion = { amount: 10000, guest_amount: 5000, discount_after_batch: 2010, discount_amount: 7000 };
test("displayed reunion totals agree with batch cutoff and spouse pricing", () => {
  expect(DEFAULT_MEMBERSHIP_FEE).toBe(4130);
  expect(eventAlumniFee(reunion, { batchyear: 2010 })).toBe(10000);
  expect(eventAlumniFee(reunion, { batchyear: "2011" })).toBe(7000);
  expect(eventRegistrationTotal(reunion, 1, { batchyear: 2011 })).toBe(12000);
  expect(eventRegistrationTotal(reunion, 1, { membership_batchyear: 1984, batchyear: 2018 })).toBe(15000);
  expect(eventAlumniFee(reunion, {})).toBe(10000);
  expect(eventAlumniFee({ ...reunion, discount_amount: "" }, { batchyear: 2011 })).toBe(10000);
});
