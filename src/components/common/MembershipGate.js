import React, { lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";
import { Alert, Box, Button, Dialog, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import { useAuth } from "../../contexts/AuthContext";
import { logout } from "../../firebase/auth";
import ClaimMembership from "../Dashboard/Component/Membership/ClaimMembership";
import { MembershipCard } from "../Dashboard/Component/Membership/Membership";
import { InlineLoader } from "./Loader";

const PaymentResult = lazy(() => import("../Dashboard/Component/PaymentResult"));

/** Keep onboarding available on every route until membership is confirmed. */
export default function MembershipGate({ children }) {
  const { currentUser, loading, hasMembershipAccess, isAdmin } = useAuth();
  const { pathname } = useLocation();
  const locked = !loading && !!currentUser && !hasMembershipAccess && !isAdmin;
  const checkingPayment = pathname === "/dashboard/payment-result";
  const [signOutError, setSignOutError] = React.useState("");

  const signOut = async () => {
    try {
      const result = await logout();
      if (result?.success === false) setSignOutError(result.message || "Couldn't sign out. Please try again.");
    } catch {
      setSignOutError("Couldn't sign out. Please try again.");
    }
  };

  return (
    <>
      <Box
        inert={locked ? "" : undefined}
        aria-hidden={locked ? true : undefined}
        sx={locked ? { filter: "blur(7px)", pointerEvents: "none", userSelect: "none" } : undefined}
      >
        {children}
      </Box>
      <Dialog open={locked} fullWidth maxWidth="md" aria-labelledby="membership-gate-title"
        disableEscapeKeyDown PaperProps={{ sx: { borderRadius: 3, m: { xs: 1.5, sm: 4 }, width: "100%" } }}
        BackdropProps={{ sx: { bgcolor: "rgba(18, 35, 45, 0.45)" } }}>
        <DialogTitle id="membership-gate-title" sx={{ pb: 1 }}>
          {checkingPayment ? "Membership payment status" : "Claim your lifetime membership"}
        </DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            Claim your existing LM account or become a lifetime member to unlock the website and register for events.
          </Typography>
          {checkingPayment ? (
            <Suspense fallback={<InlineLoader />}><PaymentResult /></Suspense>
          ) : (
            <>
              <ClaimMembership />
              <Typography variant="h6" sx={{ mb: 1.5 }}>Don't have an LM number?</Typography>
              <MembershipCard />
              {localStorage.getItem("baaPendingPaymentOrder") && (
                <Button href={`/dashboard/payment-result?orderId=${encodeURIComponent(localStorage.getItem("baaPendingPaymentOrder"))}`} sx={{ mt: 2 }}>
                  Check membership payment status
                </Button>
              )}
            </>
          )}
          {signOutError && <Alert severity="warning" sx={{ mt: 2 }}>{signOutError}</Alert>}
          <Stack direction="row" justifyContent="flex-end" sx={{ mt: 2 }}>
            <Button color="inherit" onClick={signOut}>Sign out</Button>
          </Stack>
        </DialogContent>
      </Dialog>
    </>
  );
}
