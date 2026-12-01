import React, { useState } from "react";
import { Alert, Box, Button, Card, Checkbox, FormControlLabel, Stack, TextField, Typography } from "@mui/material";
import { useAuth } from "../../../../contexts/AuthContext";
import { claimLifetimeMembership, lookupLifetimeMembership } from "../../../../firebase/membership";

export default function ClaimMembership() {
  const { userProfile, refreshUserProfile } = useAuth();
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [member, setMember] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [claimed, setClaimed] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (!member) {
        const result = await lookupLifetimeMembership(number.trim());
        setMember(result);
        setEmail(userProfile?.email || "");
        return;
      }
      const result = member.hasPhone
        ? await claimLifetimeMembership(member.membershipNumber, phone.trim())
        : await claimLifetimeMembership(member.membershipNumber, phone.trim(), { email: email.trim(), detailsConfirmed: confirmed });
      setClaimed(result.membershipNumber);
      const profile = await refreshUserProfile();
      if (!profile?.membership_number) setError("Your LM account is linked. Refresh the page to load your updated profile.");
    } catch (err) {
      setError(err?.code?.startsWith("functions/") ? err.message : "Couldn't connect. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const membershipNumber = userProfile?.membership_number || claimed;
  return (
    <Card id="claim-lm" sx={{ p: { xs: 3, md: 4 }, mb: 3, scrollMarginTop: 100 }}>
      {membershipNumber ? (
        <Stack spacing={1}>
          <Typography variant="h5">Your lifetime membership</Typography>
          <Alert severity="success">{membershipNumber} is linked to your login.</Alert>
          <Typography color="text.secondary">Your registered member details and any recorded reunion payments have been saved to your account.</Typography>
          {error && <Alert severity="warning">{error}</Alert>}
        </Stack>
      ) : (
        <>
          <Typography variant="h5" component="h2">Already a lifetime member?</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>
            Enter your LM number to find your member details and claim your account. You do not need to pay for membership again.
          </Typography>
          <Box component="form" onSubmit={submit}>
            <Stack spacing={2}>
              <TextField label="LM number" placeholder="LM-648" value={number} onChange={(e) => {
                setNumber(e.target.value); setMember(null); setPhone(""); setEmail(""); setConfirmed(false); setError("");
              }} required disabled={busy} inputProps={{ maxLength: 32 }} />
              {member && <>
                <Box sx={{ p: 2, bgcolor: "action.hover", borderRadius: 1 }}>
                  <Typography variant="subtitle2">{member.membershipNumber}</Typography>
                  <Typography>Name: {member.name}</Typography>
                  <Typography>Batch: {member.batchyear || "Not recorded"}</Typography>
                </Box>
                {!member.hasPhone && <>
                  <Alert severity="info">We do not have a phone number on this LM record. If the name and batch are correct, confirm below and add your phone number and email to claim your account.</Alert>
                  <FormControlLabel control={<Checkbox checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={busy} required />} label="I confirm these are my member details" />
                </>}
                {(member.hasPhone || confirmed) && <>
                  <TextField label={member.hasPhone ? "Registered phone number" : "Phone number"} placeholder="+91 98765 43210" helperText={member.hasPhone ? "Enter the phone number registered with the association. Include the country code for numbers outside India." : "Include the country code for numbers outside India."} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required disabled={busy} inputProps={{ maxLength: 64 }} />
                  {!member.hasPhone && <TextField label="Email address" type="email" autoComplete="email" helperText="Saved as your contact email. Your sign-in email stays the same." value={email} onChange={(e) => setEmail(e.target.value)} required disabled={busy} inputProps={{ maxLength: 254 }} />}
                </>}
              </>}
              {error && <Alert severity="warning">{error}</Alert>}
              <Button type="submit" variant="contained" disabled={busy || !number.trim() || (!!member && (!phone.trim() || (!member.hasPhone && (!confirmed || !email.trim()))))} sx={{ alignSelf: "flex-start" }}>
                {busy ? "Checking your details…" : member ? "Claim my LM account" : "Find my LM account"}
              </Button>
              <Typography variant="body2" color="text.secondary">
                Details do not match? Check your LM number or contact the association office. Each LM account can be linked to one login.
              </Typography>
            </Stack>
          </Box>
        </>
      )}
    </Card>
  );
}
