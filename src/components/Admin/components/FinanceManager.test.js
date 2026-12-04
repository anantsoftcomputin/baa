import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import FinanceManager from "./FinanceManager";
import {
  loadFinance,
  issueInvoice,
  reconcilePayment,
} from "../../../firebase/finance";
jest.mock("../../../firebase/finance", () => ({
  loadFinance: jest.fn(),
  issueInvoice: jest.fn(),
  reconcilePayment: jest.fn(),
  voidInvoice: jest.fn(),
  saveFinanceIssuer: jest.fn(),
}));
const data = {
  users: [
    {
      id: "m1",
      username: "Member Name",
      email: "member@example.org",
      membership_number: "LM-1005",
      batchyear: 2008,
      is_member: true,
    },
  ],
  payments: [
    {
      id: "cca_1",
      orderId: "o1",
      userId: "m1",
      amount: 4130,
      status: "completed",
      purpose: "membership",
    },
  ],
  paymentOrders: [
    {
      id: "o1",
      userId: "m1",
      amount: 4130,
      status: "paid",
      purpose: "membership",
    },
    {
      id: "o2",
      userId: "m1",
      amount: 500,
      status: "pending",
      purpose: "event",
    },
  ],
  eventRegistrations: [],
  invoices: [],
  issuer: { name: "BAA", address: "School Road", email: "", phone: "" },
};
beforeEach(() => {
  jest.clearAllMocks();
  loadFinance.mockResolvedValue(data);
});
test("finance lists member payments and issues invoices against paid records", async () => {
  render(<FinanceManager />);
  fireEvent.click(await screen.findByRole("button", { name: "Issue invoice" }));
  await waitFor(() => expect(issueInvoice).toHaveBeenCalledWith("cca_1"));
  expect(await screen.findByText("Invoice issued.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Members" }));
  expect(screen.getByText("member@example.org")).toBeInTheDocument();
  expect(screen.getByText("LM-1005")).toBeInTheDocument();
});
test("pending orders can be checked with the gateway and cannot be invoiced", async () => {
  render(<FinanceManager />);
  fireEvent.click(await screen.findByRole("button", { name: "Check gateway" }));
  await waitFor(() => expect(reconcilePayment).toHaveBeenCalledWith("o2"));
  expect(
    await screen.findByText("Gateway status refreshed."),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Issue invoice" })).toHaveLength(
    1,
  );
});
