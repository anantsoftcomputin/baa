export const paymentProfileErrors = (profile = {}) => {
  const errors = {};
  if (
    typeof profile.username !== "string" ||
    profile.username.trim().length < 3
  )
    errors.username = "Enter your full name (at least 3 characters).";
  const year = Number(profile.batchyear ?? profile.school_graduation_year);
  if (!Number.isInteger(year) || year < 1950 || year > new Date().getFullYear())
    errors.batchyear = "Enter a valid batch year.";
  if (
    typeof profile.phone_number !== "string" ||
    !/^[+\d\s().-]+$/.test(profile.phone_number) ||
    !/^\d{8,15}$/.test(profile.phone_number.replace(/\D/g, ""))
  )
    errors.phone_number = "Enter a valid phone number with country code.";
  if (
    typeof profile.email !== "string" ||
    !/^\S+@\S+\.\S+$/.test(profile.email)
  )
    errors.email = "A valid account email is required.";
  if (
    typeof profile.street_address !== "string" ||
    profile.street_address.trim().length < 10
  )
    errors.street_address =
      "Enter your complete postal address (at least 10 characters).";
  return errors;
};
