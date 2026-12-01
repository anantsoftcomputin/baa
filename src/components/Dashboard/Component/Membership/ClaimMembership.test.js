import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ClaimMembership from "./ClaimMembership";
import { useAuth } from "../../../../contexts/AuthContext";
import { claimLifetimeMembership, lookupLifetimeMembership } from "../../../../firebase/membership";

jest.mock("../../../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../../../firebase/membership", () => ({ claimLifetimeMembership: jest.fn(), lookupLifetimeMembership: jest.fn() }));
beforeEach(() => {
  jest.clearAllMocks();
  lookupLifetimeMembership.mockResolvedValue({ membershipNumber: "LM-648", name: "Registered Member", batchyear: 1984, hasPhone: true });
});

test("successful claim refreshes membership without altering login credentials", async () => {
  const refresh = jest.fn().mockResolvedValue({ membership_number: "LM-648" });
  useAuth.mockReturnValue({ userProfile: {}, refreshUserProfile: refresh });
  claimLifetimeMembership.mockResolvedValue({ membershipNumber: "LM-648" });
  render(<ClaimMembership />);
  fireEvent.change(screen.getByLabelText(/LM number/), { target: { value: "LM-648" } });
  fireEvent.click(screen.getByRole("button", { name: "Find my LM account" }));
  await screen.findByText("Name: Registered Member");
  expect(screen.getByText("Batch: 1984")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Registered phone/), { target: { value: "+1 4345482039" } });
  fireEvent.click(screen.getByRole("button", { name: "Claim my LM account" }));
  await screen.findByText("LM-648 is linked to your login.");
  expect(claimLifetimeMembership).toHaveBeenCalledWith("LM-648", "+1 4345482039");
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText(/LM number/)).not.toBeInTheDocument();
});
test("failed phone match keeps the claim form available", async () => {
  useAuth.mockReturnValue({ userProfile: {}, refreshUserProfile: jest.fn() });
  claimLifetimeMembership.mockRejectedValue({ code: "functions/failed-precondition", message: "We couldn't match an available LM account." });
  render(<ClaimMembership />);
  fireEvent.change(screen.getByLabelText(/LM number/), { target: { value: "LM-648" } });
  fireEvent.click(screen.getByRole("button", { name: "Find my LM account" }));
  await screen.findByText("Name: Registered Member");
  expect(screen.getByText("Batch: 1984")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Registered phone/), { target: { value: "9999999999" } });
  fireEvent.click(screen.getByRole("button", { name: "Claim my LM account" }));
  await screen.findByText("We couldn't match an available LM account.");
  await waitFor(() => expect(screen.getByRole("button", { name: "Claim my LM account" })).toBeEnabled());
});
test("already linked accounts display their LM number without another claim form", () => {
  useAuth.mockReturnValue({ userProfile: { membership_number: "LM-1" }, refreshUserProfile: jest.fn() });
  render(<ClaimMembership />);
  expect(screen.getByText("LM-1 is linked to your login.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Claim my LM account" })).not.toBeInTheDocument();
});

test("missing phone requires confirmed member details and saves new contact information", async () => {
  const refresh = jest.fn().mockResolvedValue({ membership_number: "LM-648" });
  useAuth.mockReturnValue({ userProfile: { email: "login@example.test" }, refreshUserProfile: refresh });
  lookupLifetimeMembership.mockResolvedValue({ membershipNumber: "LM-648", name: "Registered Member", batchyear: 1984, hasPhone: false });
  claimLifetimeMembership.mockResolvedValue({ membershipNumber: "LM-648" });
  render(<ClaimMembership />);
  fireEvent.change(screen.getByLabelText(/LM number/), { target: { value: "648" } });
  fireEvent.click(screen.getByRole("button", { name: "Find my LM account" }));
  await screen.findByText("Name: Registered Member");
  expect(screen.getByRole("button", { name: "Claim my LM account" })).toBeDisabled();
  expect(screen.queryByLabelText(/Phone number/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.change(screen.getByLabelText(/Phone number/), { target: { value: "9876543210" } });
  fireEvent.change(screen.getByLabelText(/Email address/), { target: { value: "contact@example.test" } });
  fireEvent.click(screen.getByRole("button", { name: "Claim my LM account" }));
  await screen.findByText("LM-648 is linked to your login.");
  expect(claimLifetimeMembership).toHaveBeenCalledWith("LM-648", "9876543210", { email: "contact@example.test", detailsConfirmed: true });
});

test("changing the LM number clears previously found details and contact inputs", async () => {
  useAuth.mockReturnValue({ userProfile: {}, refreshUserProfile: jest.fn() });
  render(<ClaimMembership />);
  fireEvent.change(screen.getByLabelText(/LM number/), { target: { value: "648" } });
  fireEvent.click(screen.getByRole("button", { name: "Find my LM account" }));
  await screen.findByText("Name: Registered Member");
  fireEvent.change(screen.getByLabelText(/LM number/), { target: { value: "649" } });
  expect(screen.queryByText("Name: Registered Member")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Find my LM account" })).toBeEnabled();
});


test("an already claimed LM number displays support guidance and keeps lookup available", async () => {
  useAuth.mockReturnValue({ userProfile: {}, refreshUserProfile: jest.fn() });
  const message = "This LM number is already claimed. There might be a mistake. If you are already a lifetime member, please contact support to get your LM number.";
  lookupLifetimeMembership.mockRejectedValue({ code: "functions/failed-precondition", message });
  render(<ClaimMembership />);
  fireEvent.change(screen.getByLabelText(/LM number/), { target: { value: "648" } });
  fireEvent.click(screen.getByRole("button", { name: "Find my LM account" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
  expect(screen.queryByText("Name: Registered Member")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Find my LM account" })).toBeEnabled();
  fireEvent.change(screen.getByLabelText(/LM number/), { target: { value: "649" } });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
