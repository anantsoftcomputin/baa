/** Membership access requires a linked LM account or a completed membership purchase. */
export const hasLifetimeMembership = (profile) => profile?.is_member === true && (
  (typeof profile.membership_number === "string" && profile.membership_number.trim().length > 0 && !!profile.membership_claimed_at) ||
  (typeof profile.paymentDetails?.paymentId === "string" && profile.paymentDetails.paymentId.trim().length > 0)
);
