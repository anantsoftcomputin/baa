/** Profile fields that make the directory useful; used for the completeness nudges. */
const FIELDS = [
  ["batchyear", "Batch year", (p) => p.batchyear || p.school_graduation_year],
  ["bio", "Bio", (p) => p.bio],
  ["job_title", "Job title", (p) => p.job_title],
  ["company", "Company", (p) => p.company],
  ["city", "City", (p) => p.city],
  ["phone_number", "Phone", (p) => p.phone_number],
  ["profile_picture", "Photo", (p) => p.profile_picture || p.photoURL],
];

/** `{ percent, missing }` where `missing` lists the labels still to fill in. */
export const profileCompleteness = (profile) => {
  const p = profile || {};
  const missing = FIELDS.filter(([, , read]) => !String(read(p) ?? "").trim()).map(([, label]) => label);
  return { percent: Math.round(((FIELDS.length - missing.length) / FIELDS.length) * 100), missing };
};
