import React from "react";
import { Box, Button, Grid, Stack, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { toDate } from "../../../utils/format";

// Display legacy Firestore dates in a date input without rewriting untouched data.
const inputDate = (value) => {
  if (!value || typeof value === "string") return value || "";
  const date = toDate(value);
  return date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}` : "";
};

export default function EventScheduleEditor({ entries, onChange, disabled }) {
  const update = (index, field, value) => onChange(entries.map((entry, i) => i === index ? { ...entry, [field]: value } : entry));
  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="h6">Schedule</Typography>
        <Typography variant="body2" color="text.secondary">Add activities in the order they should appear on the event page. Changes are published when you save the event.</Typography>
      </Box>
      {entries.length === 0 && <Typography color="text.secondary">No schedule activities yet.</Typography>}
      {entries.map((entry, index) => (
        <Box component="fieldset" key={entry.id || index} disabled={disabled} sx={{ m: 0, minWidth: 0, p: 2, border: "1px solid", borderColor: "divider", borderRadius: 2 }}>
          <Typography component="legend" variant="subtitle2">Activity {index + 1}</Typography>
          <Grid container spacing={2}>
            {[
              ["name", "Activity name", "text", 12],
              ["description", "Activity description", "text", 12],
              ["date", "Activity date", "date", 6],
              ["location", "Activity venue", "text", 6],
              ["start_time", "Activity start time", "time", 6],
              ["end_time", "Activity end time", "time", 6],
              ["max_participants", "Maximum participants", "number", 6],
            ].map(([field, label, type, width]) => (
              <Grid item xs={12} sm={width} key={field}>
                <TextField fullWidth label={label} type={type} value={field === "date" ? inputDate(entry[field]) : entry[field] ?? ""}
                  onChange={(e) => update(index, field, e.target.value)} disabled={disabled} required={field === "name"}
                  multiline={field === "description"} minRows={field === "description" ? 2 : undefined}
                  InputLabelProps={type === "date" || type === "time" ? { shrink: true } : undefined}
                  inputProps={type === "number" ? { min: 1, step: 1 } : undefined}
                  helperText={field === "max_participants" ? "Optional" : undefined} />
              </Grid>
            ))}
          </Grid>
          <Button color="error" startIcon={<DeleteOutlineRoundedIcon />} disabled={disabled} sx={{ mt: 1 }}
            onClick={() => onChange(entries.filter((_, i) => i !== index))}>Remove activity {index + 1}</Button>
        </Box>
      ))}
      <Button variant="outlined" startIcon={<AddRoundedIcon />} disabled={disabled} sx={{ alignSelf: "flex-start" }}
        onClick={() => onChange([...entries, { name: "", description: "", date: "", location: "", start_time: "", end_time: "", max_participants: "" }])}>Add activity</Button>
    </Stack>
  );
}
