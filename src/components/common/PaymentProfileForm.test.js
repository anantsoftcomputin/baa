import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PaymentProfileForm from "./PaymentProfileForm";
import { useAuth } from "../../contexts/AuthContext";
import { updateUserProfile } from "../../firebase/firestore";
jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../firebase/firestore", () => ({ updateUserProfile: jest.fn() }));
test("Google and existing users can complete mandatory billing details inside onboarding", async () => {
  const refresh = jest.fn();
  useAuth.mockReturnValue({
    currentUser: { uid: "google", email: "member@example.org" },
    userProfile: { username: "Member Name" },
    refreshUserProfile: refresh,
  });
  render(<PaymentProfileForm />);
  fireEvent.change(screen.getByLabelText(/Batch year/), {
    target: { value: "2008" },
  });
  fireEvent.change(screen.getByLabelText(/Phone number/), {
    target: { value: "+919876543210" },
  });
  fireEvent.change(screen.getByLabelText(/Complete postal address/), {
    target: { value: "12 School Road, Vadodara, India 390001" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save details" }));
  await waitFor(() =>
    expect(updateUserProfile).toHaveBeenCalledWith(
      "google",
      expect.objectContaining({
        batchyear: 2008,
        phone_number: "+919876543210",
        street_address: "12 School Road, Vadodara, India 390001",
      }),
    ),
  );
  expect(refresh).toHaveBeenCalled();
});
