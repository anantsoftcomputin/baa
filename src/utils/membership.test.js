import { hasLifetimeMembership } from "./membership";

test.each([null, {}, { is_member: false }, { is_member: true },
  { is_member: true, membership_number: "LM-1" },
  { is_member: false, membership_number: "LM-1", membership_claimed_at: {} },
  { is_member: true, membership_number: " ", membership_claimed_at: {} },
  { is_member: true, paymentDetails: { paymentId: " " } },
])("incomplete membership cannot unlock the website: %j", (profile) => {
  expect(hasLifetimeMembership(profile)).toBe(false);
});

test.each([
  { is_member: true, membership_number: "LM-1", membership_claimed_at: {} },
  { is_member: true, paymentDetails: { paymentId: "cca_paid" } },
])("claimed LM and completed purchases unlock the website: %j", (profile) => {
  expect(hasLifetimeMembership(profile)).toBe(true);
});
