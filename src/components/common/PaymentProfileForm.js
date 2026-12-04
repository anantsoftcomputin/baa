import React, { useState } from "react";
import { Alert, Button, Stack, TextField, Typography } from "@mui/material";
import { useAuth } from "../../contexts/AuthContext";
import { createUserProfile, updateUserProfile } from "../../firebase/firestore";
import { paymentProfileErrors } from "../../utils/paymentProfile";

/** Billing details required by checkout. `onSaved` lets the caller continue straight to payment. */
export default function PaymentProfileForm({ onSaved, submitLabel = "Save details", title = "Complete your details before payment" }) {
  const { currentUser, userProfile, refreshUserProfile } = useAuth();
  const [form, setForm] = useState(() => ({
    username: userProfile?.username || "",
    batchyear:
      userProfile?.batchyear || userProfile?.school_graduation_year || "",
    phone_number: userProfile?.phone_number || "",
    street_address: userProfile?.street_address || "",
  }));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (e) => {
    e.preventDefault();
    const next = paymentProfileErrors({
      ...form,
      email: userProfile?.email || currentUser?.email,
    });
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setError("");
    try {
      const details = {
        ...Object.fromEntries(
          Object.entries(form).map(([k, v]) => [k, String(v).trim()]),
        ),
        batchyear: Number(form.batchyear),
        email: currentUser.email || userProfile?.email || "",
      };
      // A sign-in whose profile was never created must still be able to pay.
      if (userProfile) await updateUserProfile(currentUser.uid, details);
      else
        await createUserProfile(currentUser.uid, {
          ...details,
          emailVerified: !!currentUser.emailVerified,
          is_member: false,
          userRole: "User",
          following: [],
        });
      await refreshUserProfile();
    } catch {
      setError("Couldn't save your details. Please try again.");
      setBusy(false);
      return;
    }
    setBusy(false);
    if (onSaved) onSaved();
  };
  return (
    <Stack component="form" onSubmit={save} spacing={2} sx={{ my: 2 }}>
      <Typography variant="h6">{title}</Typography>
      {[
        ["username", "Full name"],
        ["batchyear", "Batch year"],
        ["phone_number", "Phone number"],
        ["street_address", "Complete postal address"],
      ].map(([name, label]) => (
        <TextField
          key={name}
          label={label}
          required
          value={form[name]}
          onChange={(e) => setForm({ ...form, [name]: e.target.value })}
          error={!!errors[name]}
          helperText={errors[name]}
          multiline={name === "street_address"}
          minRows={name === "street_address" ? 2 : undefined}
          disabled={busy}
        />
      ))}
      <TextField
        label="Account email"
        value={userProfile?.email || currentUser?.email || ""}
        disabled
        helperText={errors.email}
        error={!!errors.email}
      />
      {error && <Alert severity="error">{error}</Alert>}
      <Button type="submit" variant="contained" disabled={busy}>
        {busy ? "Saving…" : submitLabel}
      </Button>
    </Stack>
  );
}
