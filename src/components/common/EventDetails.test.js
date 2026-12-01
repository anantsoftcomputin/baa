import React from "react";
import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import theme from "../../theme";
import EventDetails from "./EventDetails";

jest.mock("../../firebase/config", () => ({ db: {} }));
const event = { name: "Reunion", description: "Meet old friends", start_date: "2027-01-02", location: "Campus", amount: 500 };
const show = (data) => render(<ThemeProvider theme={theme}><EventDetails event={data} aside={<button>Register</button>} /></ThemeProvider>);

test("legacy schedule cards retain their details and support optional activity times", () => {
  show({ ...event, subevents: [
    { id: "old", name: "Welcome", description: "Gather in the hall", location: "Main hall", max_participants: 100 },
    { name: "Lunch", start_time: "12:00", end_time: "13:30" },
  ] });
  expect(screen.getByRole("heading", { name: "Schedule" })).toBeInTheDocument();
  for (const text of ["Welcome", "Gather in the hall", "Main hall", "Up to 100", "Lunch", "12:00 PM – 1:30 PM"]) {
    expect(screen.getByText(text)).toBeInTheDocument();
  }
  expect(screen.getByRole("button", { name: "Register" })).toBeInTheDocument();
  expect(screen.getByText("₹500")).toBeInTheDocument();
});

test("events with no schedule continue to show event details and registration", () => {
  show(event);
  expect(screen.queryByRole("heading", { name: "Schedule" })).not.toBeInTheDocument();
  expect(screen.getByText("Meet old friends")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Register" })).toBeInTheDocument();
});
