import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MembershipGate from "./MembershipGate";
import { useAuth } from "../../contexts/AuthContext";

jest.mock("../../contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../firebase/auth", () => ({ logout: jest.fn() }));
jest.mock("../Dashboard/Component/Membership/ClaimMembership", () => () => <button>Find my LM account</button>);
jest.mock("../Dashboard/Component/Membership/Membership", () => ({ MembershipCard: () => <button>Become a member</button> }));
jest.mock("../Dashboard/Component/PaymentResult", () => () => <div>Payment confirmation</div>);
const show = (path = "/dashboard/event/reunion") => render(
  <MemoryRouter initialEntries={[path]}><MembershipGate><button>Register for event</button></MembershipGate></MemoryRouter>
);
beforeEach(() => {
  localStorage.clear();
  useAuth.mockReturnValue({ currentUser: { uid: "new-user" }, hasMembershipAccess: false, loading: false, isAdmin: false });
});

test("new users see membership options and cannot interact with the blurred website", () => {
  show();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Find my LM account" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Become a member" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Register for event" })).not.toBeInTheDocument();
  expect(screen.getByText("Register for event").parentElement).toHaveAttribute("inert");
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});

test.each([
  { currentUser: null },
  { currentUser: { uid: "member" }, hasMembershipAccess: true },
  { currentUser: { uid: "admin" }, isAdmin: true },
])("public visitors, eligible members and administrators can use the site: %j", (auth) => {
  useAuth.mockReturnValue({ loading: false, ...auth });
  show();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Register for event" })).toBeInTheDocument();
});

test("membership completion removes the gate without reloading", async () => {
  const view = show();
  useAuth.mockReturnValue({ currentUser: { uid: "new-user" }, hasMembershipAccess: true, loading: false });
  view.rerender(<MemoryRouter><MembershipGate><button>Register for event</button></MembershipGate></MemoryRouter>);
  expect(await screen.findByRole("button", { name: "Register for event" })).toBeInTheDocument();
  expect(screen.getByText("Register for event").parentElement).not.toHaveAttribute("inert");
});

test("membership checkout callbacks remain available while the website is locked", async () => {
  show("/dashboard/payment-result?orderId=membership-order");
  expect(await screen.findByText("Payment confirmation")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Find my LM account" })).not.toBeInTheDocument();
});
