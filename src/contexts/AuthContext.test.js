import React from "react";
import { act, render, screen } from "@testing-library/react";
import { onAuthStateChanged } from "firebase/auth";
import { getUserProfile } from "../firebase/firestore";
import { recordFirstLogin } from "../firebase/emails";
import { AuthProvider, useAuth } from "./AuthContext";

jest.mock("firebase/auth", () => ({ onAuthStateChanged: jest.fn() }));
jest.mock("../firebase/config", () => ({ auth: {} }));
jest.mock("../firebase/firestore", () => ({ getUserProfile: jest.fn(), updateUserProfile: jest.fn() }));
jest.mock("../firebase/emails", () => ({ recordFirstLogin: jest.fn() }));
const Probe = () => {
  const { loading, isAuthenticated, displayName } = useAuth();
  return <div>{loading ? "loading" : isAuthenticated ? `Signed in: ${displayName}` : "Signed out"}</div>;
};
beforeEach(() => jest.clearAllMocks());

test("an email queue outage does not block a verified user's login", async () => {
  const user = { uid: "a", email: "member@example.test", emailVerified: true, providerData: [{ providerId: "password" }] };
  onAuthStateChanged.mockImplementation((auth, callback) => { callback(user); return jest.fn(); });
  getUserProfile.mockResolvedValue({ username: "Member", emailVerified: true });
  recordFirstLogin.mockRejectedValue(new Error("Email service unavailable"));
  render(<AuthProvider><Probe /></AuthProvider>);
  expect(await screen.findByText("Signed in: Member")).toBeInTheDocument();
  expect(recordFirstLogin).toHaveBeenCalledTimes(1);
});

test("unverified registrations do not queue a welcome email", async () => {
  onAuthStateChanged.mockImplementation((auth, callback) => {
    callback({ uid: "a", emailVerified: false, providerData: [{ providerId: "password" }] });
    return jest.fn();
  });
  render(<AuthProvider><Probe /></AuthProvider>);
  expect(await screen.findByText("Signed out")).toBeInTheDocument();
  expect(recordFirstLogin).not.toHaveBeenCalled();
  expect(getUserProfile).not.toHaveBeenCalled();
});


test("a failed profile read cannot reuse the previous account's membership access", async () => {
  let notify;
  onAuthStateChanged.mockImplementation((auth, callback) => { notify = callback; return jest.fn(); });
  getUserProfile.mockResolvedValueOnce({ is_member: true, paymentDetails: { paymentId: "cca_member" } })
    .mockRejectedValueOnce(new Error("Profile unavailable"));
  recordFirstLogin.mockResolvedValue({});
  const AccessProbe = () => {
    const { hasMembershipAccess, currentUser } = useAuth();
    return <div>{currentUser?.uid}: {hasMembershipAccess ? "unlocked" : "locked"}</div>;
  };
  const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    render(<AuthProvider><AccessProbe /></AuthProvider>);
    await act(async () => notify({ uid: "member", emailVerified: true, providerData: [] }));
    expect(screen.getByText("member: unlocked")).toBeInTheDocument();
    await act(async () => notify({ uid: "new-user", emailVerified: true, providerData: [] }));
    expect(screen.getByText("new-user: locked")).toBeInTheDocument();
  } finally {
    consoleError.mockRestore();
  }
});
