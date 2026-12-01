import { httpsCallable } from "firebase/functions";
import { functions } from "./config";

export const lookupLifetimeMembership = async (membershipNumber) => {
  const { data } = await httpsCallable(functions, "lookupLifetimeMembership")({ membershipNumber });
  return data;
};

export const claimLifetimeMembership = async (membershipNumber, phone, details = {}) => {
  const { data } = await httpsCallable(functions, "claimLifetimeMembership")({ membershipNumber, phone, ...details });
  return data;
};

export const updateLegacyMember = async (member) => {
  const { data } = await httpsCallable(functions, "updateLegacyMember")(member);
  return data;
};
