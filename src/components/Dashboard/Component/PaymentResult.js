import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, Box, Button, Card, CircularProgress, Stack, Typography } from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import ScienceRoundedIcon from "@mui/icons-material/ScienceRounded";
import { verifyPaymentOrder, paymentErrorMessage } from "../../../firebase/payments";
import { useAuth } from "../../../contexts/AuthContext";
import { burst, fadeUp, popIn } from "../../common/DashKit";

/** Round status mark that pops in, with a ring that ripples outwards once. */
const StatusMark = ({ icon: Icon, color, busy }) => (
  <Box sx={{ position: "relative", width: 96, height: 96, mx: "auto", mb: 3 }}>
    {busy ? (
      <CircularProgress size={96} thickness={2.4} />
    ) : (
      <>
        <Box sx={{ position: "absolute", inset: 0, borderRadius: "50%", border: `3px solid ${color}`, animation: `${burst} 1s ease-out 0.2s both` }} />
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            borderRadius: "50%",
            color: "#fff",
            bgcolor: color,
            boxShadow: `0 16px 34px ${color}55`,
            animation: `${popIn} 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both`,
          }}
        >
          <Icon sx={{ fontSize: 52 }} />
        </Box>
      </>
    )}
  </Box>
);

export default function PaymentResult() {
  const [params] = useSearchParams();
  const orderId = params.get("orderId") || localStorage.getItem("baaPendingPaymentOrder");
  const { refreshUserProfile } = useAuth();
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const check = useCallback(async () => {
    if (!orderId) { setError("No payment order was found."); return; }
    setBusy(true);
    setError("");
    try {
      const payment = await verifyPaymentOrder(orderId);
      setResult(payment);
      if (["paid", "failed", "test_paid"].includes(payment.status)) {
        if (localStorage.getItem("baaPendingPaymentOrder") === orderId) localStorage.removeItem("baaPendingPaymentOrder");
        if (payment.status === "paid" && payment.purpose === "membership") await refreshUserProfile();
      }
    } catch (err) { setError(paymentErrorMessage(err)); }
    finally { setBusy(false); }
  }, [orderId, refreshUserProfile]);
  useEffect(() => { check(); }, [check]);
  const paid = result?.status === "paid";
  const tested = result?.status === "test_paid";
  const failed = result?.status === "failed";
  const destination = result?.purpose === "membership" ? "/dashboard/membership" :
    result?.purpose === "initiative" ? `/dashboard/addInitiatives/${encodeURIComponent(result.refId)}` : "/dashboard/addEvents";
  const mark = paid ? [CheckRoundedIcon, "#2E8B57"] : tested ? [ScienceRoundedIcon, "#157FB6"] : failed ? [CloseRoundedIcon, "#C8412E"] : [HourglassTopRoundedIcon, "#D99A1E"];
  return (
    <Card sx={{ maxWidth: 620, mx: "auto", my: { xs: 2, md: 5 }, p: { xs: 3, md: 5 }, textAlign: "center", animation: `${fadeUp} 0.5s ease both` }}>
      <StatusMark key={result?.status || "checking"} icon={mark[0]} color={mark[1]} busy={busy} />
      <Typography variant="h4" component="h1" gutterBottom>
        {tested ? "Test payment completed" : paid ? "Payment received" : failed ? "Payment not completed" : "Checking your payment"}
      </Typography>
      {error && <Alert severity="warning" sx={{ my: 2, textAlign: "left" }}>{error}</Alert>}
      {result && <Alert severity={paid ? "success" : (failed || tested) ? "info" : "warning"} sx={{ my: 2, textAlign: "left" }}>
        {tested ? "CCAvenue test checkout succeeded. No money was processed and no membership, event registration or contribution was credited." : paid ? "Your payment is confirmed and your account has been updated." : failed ?
          "CCAvenue reports that this payment was unsuccessful or cancelled." :
          "Confirmation is still pending. Check again before making another payment."}
      </Alert>}
      {orderId && (
        <Box sx={{ display: "inline-block", mb: 3, px: 2, py: 1, borderRadius: "12px", bgcolor: "rgba(31,91,63,0.06)" }}>
          <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>Order reference: {orderId}</Typography>
        </Box>
      )}
      <Stack direction="row" spacing={2} justifyContent="center">
        {!paid && !tested && orderId && <Button variant="contained" disabled={busy} onClick={check}>Check again</Button>}
        <Button component={Link} to={destination} variant={paid || tested ? "contained" : "text"}>{paid || tested ? "Continue" : "Back to dashboard"}</Button>
      </Stack>
    </Card>
  );
}
