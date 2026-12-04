import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MembershipCard } from "./Membership";
import { useAuth } from "../../../../contexts/AuthContext";
import { getMembershipSettings, updateUserProfile } from "../../../../firebase/firestore";
import { startPayment } from "../../../../firebase/payments";

jest.mock("../../../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../../../firebase/firestore", () => ({
  updateUserProfile: jest.fn(), createUserProfile: jest.fn(), DEFAULT_MEMBERSHIP_FEE: 4130,
  getMembershipSettings: jest.fn(),
}));
jest.mock("../../../../firebase/payments", () => ({ startPayment: jest.fn(), paymentErrorMessage: (e) => e.message }));
jest.mock("../../../../firebase/analytics", () => ({ logMembershipPurchaseInitiated: jest.fn(), logMembershipPurchaseCompleted: jest.fn() }));
jest.mock("./ClaimMembership", () => () => null);
jest.mock("../../../LandingPage/Component/Content/MembershipCta", () => ({ DEFAULT_BENEFITS: [] }));
jest.mock("../../../common/PaymentTermsNote", () => () => null);
jest.mock("../../../common/DashboardHeader", () => () => null);
jest.mock("react-router-dom", () => ({ useNavigate: () => jest.fn() }), { virtual: true });

const complete = { username: "Member Name", email: "member@example.org", batchyear: 2008, phone_number: "+919876543210", street_address: "12 School Road, Vadodara, India 390001" };
const auth = (userProfile) => useAuth.mockReturnValue({
  currentUser: { uid: "new-user", email: "member@example.org" }, userProfile, hasMembershipAccess: false,
  displayName: "Member Name", refreshUserProfile: jest.fn(),
});
// CRA resets mock implementations between tests, so set them here.
beforeEach(() => {
  getMembershipSettings.mockResolvedValue({ amount: 4130, benefits: null });
  updateUserProfile.mockResolvedValue({ success: true });
  startPayment.mockResolvedValue({ status: "redirecting" });
});

test("a non-member with missing details fills them in while paying and continues to checkout", async () => {
  auth({ username: "Member Name", email: "member@example.org" });
  render(<MembershipCard />);
  expect(screen.queryByLabelText(/Phone number/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Become a member" }));
  expect(startPayment).not.toHaveBeenCalled();
  fireEvent.change(await screen.findByLabelText(/Batch year/), { target: { value: "2008" } });
  fireEvent.change(screen.getByLabelText(/Phone number/), { target: { value: "+919876543210" } });
  fireEvent.change(screen.getByLabelText(/Complete postal address/), { target: { value: complete.street_address } });
  fireEvent.click(screen.getByRole("button", { name: "Save and continue to payment" }));
  await waitFor(() => expect(startPayment).toHaveBeenCalledWith(expect.objectContaining({ purpose: "membership" })));
  expect(updateUserProfile).toHaveBeenCalledWith("new-user", expect.objectContaining({ batchyear: 2008, phone_number: "+919876543210" }));
});

test("complete details go straight to checkout, and a server rejection reopens the details step", async () => {
  auth(complete);
  startPayment.mockRejectedValueOnce(Object.assign(new Error("Complete your profile before paying: phone number."), { details: { reason: "incomplete-profile" } }));
  render(<MembershipCard />);
  fireEvent.click(screen.getByRole("button", { name: "Become a member" }));
  await waitFor(() => expect(startPayment).toHaveBeenCalledTimes(1));
  expect(await screen.findByRole("button", { name: "Save and continue to payment" })).toBeInTheDocument();
});
