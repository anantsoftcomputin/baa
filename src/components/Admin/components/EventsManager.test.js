import React, { act } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { toast } from "react-toastify";
import theme from "../../../theme";
import EventsManager from "./EventsManager";
import { createEvent, getAllEvents, updateEvent } from "../../../firebase/firestore";

jest.mock("../../../firebase/firestore", () => ({
  getAllEvents: jest.fn(), createEvent: jest.fn(), updateEvent: jest.fn(), deleteEvent: jest.fn(), getEventRegistrations: jest.fn(),
}));
jest.mock("../../../firebase/storage", () => ({ uploadEventImage: jest.fn() }));
jest.mock("../../../firebase/analytics", () => ({ logAdminAction: jest.fn() }));
jest.mock("react-toastify", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
// Avoid virtualized grid layout in jsdom; keep the real row actions and event form.
jest.mock("@mui/x-data-grid", () => ({ DataGrid: ({ rows, columns }) => <div>{rows.map((row) => <div key={row.id}>{columns.find((c) => c.field === "actions").renderCell({ row })}</div>)}</div> }));

const activity = { id: "existing-activity", name: "Welcome", description: "Meet everyone", date: "2027-01-02", location: "Main hall", max_participants: 100, legacy_note: "keep this" };
const event = { id: "reunion", name: "Reunion", description: "Existing description", start_date: "2027-01-02", end_date: "2027-01-03", start_time: "09:00", end_time: "18:00", location: "Campus", amount: 10000, guest_amount: 5000, discount_after_batch: 2010, discount_amount: 7000, spouse_only: true, image: "https://example.test/banner.jpg", subevents: [activity] };
const openEditor = async () => {
  render(<ThemeProvider theme={theme}><EventsManager /></ThemeProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
  await screen.findByRole("heading", { name: "Edit event" });
};
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = async (name = "Save changes") => {
  await act(async () => { fireEvent.click(screen.getByRole("button", { name })); });
};

beforeEach(() => {
  jest.clearAllMocks();
  getAllEvents.mockResolvedValue([event]);
  updateEvent.mockResolvedValue({ success: true });
  createEvent.mockResolvedValue({ id: "new-event" });
});

test("editing a schedule preserves IDs, unknown activity fields, pricing, banner and event details", async () => {
  await openEditor();
  expect(screen.getByLabelText(/Activity name/)).toHaveValue("Welcome");
  change(/Activity name/, "Opening ceremony");
  change(/Activity start time/, "10:00");
  change(/Activity end time/, "11:00");
  await save();
  await waitFor(() => expect(updateEvent).toHaveBeenCalledTimes(1));
  expect(updateEvent).toHaveBeenCalledWith("reunion", expect.objectContaining({
    name: event.name, description: event.description, start_date: event.start_date, end_date: event.end_date,
    start_time: event.start_time, end_time: event.end_time, location: event.location,
    amount: 10000, guest_amount: 5000, discount_after_batch: 2010, discount_amount: 7000, spouse_only: true, image: event.image,
    subevents: [{ ...activity, name: "Opening ceremony", start_time: "10:00", end_time: "11:00" }],
  }));
  expect(event.subevents[0]).toEqual(activity);
});

test("saving unrelated event changes does not rewrite the stored schedule", async () => {
  await openEditor();
  change(/Event name/, "Updated reunion");
  await save();
  await waitFor(() => expect(updateEvent).toHaveBeenCalled());
  expect(updateEvent.mock.calls[0][1]).not.toHaveProperty("subevents");
});

test("removing the last activity saves an empty schedule", async () => {
  await openEditor();
  fireEvent.click(screen.getByRole("button", { name: "Remove activity 1" }));
  expect(screen.getByText("No schedule activities yet.")).toBeInTheDocument();
  await save();
  await waitFor(() => expect(updateEvent).toHaveBeenCalledWith("reunion", expect.objectContaining({ subevents: [] })));
});

test("cancelling schedule edits makes no write and reopening restores stored activities", async () => {
  await openEditor();
  change(/Activity name/, "Unsaved activity");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  expect(await screen.findByLabelText(/Activity name/)).toHaveValue("Welcome");
  expect(updateEvent).not.toHaveBeenCalled();
});

test("invalid activity names, times and capacity block saving", async () => {
  await openEditor();
  change(/Activity name/, " ");
  await save();
  expect(toast.error).toHaveBeenLastCalledWith("Activity 1: Enter an activity name.");
  change(/Activity name/, "Welcome");
  change(/Activity start time/, "12:00");
  change(/Activity end time/, "11:00");
  await save();
  expect(toast.error).toHaveBeenLastCalledWith("Activity 1: End time can't be before the start time.");
  change(/Activity end time/, "13:00");
  change(/Maximum participants/, "1.5");
  await save();
  expect(toast.error).toHaveBeenLastCalledWith("Activity 1: Maximum participants must be a positive whole number, or left empty.");
  expect(updateEvent).not.toHaveBeenCalled();
});

test("new events support adding schedule activities with optional fields left empty", async () => {
  render(<ThemeProvider theme={theme}><EventsManager /></ThemeProvider>);
  await screen.findByRole("button", { name: "Edit" });
  fireEvent.click(screen.getByRole("button", { name: "New event" }));
  change(/Event name/, "New meetup");
  change(/^Start date/, "2027-01-02");
  fireEvent.click(screen.getByRole("button", { name: "Add activity" }));
  change(/Activity name/, "Lunch");
  change(/Activity description/, "Catch up with classmates");
  await save("Create event");
  await waitFor(() => expect(createEvent).toHaveBeenCalledWith(expect.objectContaining({ subevents: [expect.objectContaining({ name: "Lunch", description: "Catch up with classmates", max_participants: null })] })));
});
