import React, { Suspense, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { Alert, Box, Button, Container, Skeleton, Stack } from "@mui/material";
import Navbar from "./Navbar/Navbar";
import Sidebar from "./SideBar/Sidebar";
import { InlineLoader } from "../../common/Loader";
import { useAuth } from "../../../contexts/AuthContext";
import { paymentProfileErrors } from "../../../utils/paymentProfile";

/** Shell for every /dashboard page: sidebar, top bar, and a padded content area. */
const DashboardLayout = () => {
  const location = useLocation();
  const { userProfile, hasMembershipAccess, isAdmin } = useAuth();
  const locked = !hasMembershipAccess && !isAdmin;
  const pendingOrder = localStorage.getItem("baaPendingPaymentOrder");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const toggle = () => setDrawerOpen((o) => !o);

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
      <Navbar handleDrawerToggle={toggle} />
      <Sidebar drawerOpen={drawerOpen} handleDrawerToggle={toggle} />
      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, pt: { xs: 10, md: 12 }, pb: 6 }}>
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, md: 4 } }}>
          {!locked && userProfile && Object.keys(paymentProfileErrors(userProfile)).length > 0 && location.pathname !== "/dashboard/updateProfile" && (
            <Alert severity="warning" sx={{ mb: 3 }} action={<Button component={Link} to="/dashboard/updateProfile" color="inherit" size="small">Complete profile</Button>}>
              Before your next payment, please complete your name, batch year, phone, email and postal address.
            </Alert>
          )}
          {!userProfile?.membership_number && location.pathname !== "/dashboard/membership" && (
            <Alert severity="info" sx={{ mb: 3 }} action={
              <Button component={Link} to="/dashboard/membership#claim-lm" color="inherit" size="small">Claim LM account</Button>
            }>
              Already a lifetime member? Link your LM number and registered phone to this login.
            </Alert>
          )}
          {pendingOrder && location.pathname !== "/dashboard/payment-result" && (
            <Alert severity="info" sx={{ mb: 3 }} action={
              <Button component={Link} to={`/dashboard/payment-result?orderId=${encodeURIComponent(pendingOrder)}`} color="inherit" size="small">
                Check status
              </Button>
            }>
              You have a recent checkout. Check its status before paying again.
            </Alert>
          )}
          <Suspense fallback={<InlineLoader py={12} />}>
            {locked ? (
              <Stack spacing={3} aria-hidden="true">
                <Skeleton variant="rounded" height={160} animation={false} />
                <Skeleton variant="rounded" height={360} animation={false} />
              </Stack>
            ) : <Outlet />}
          </Suspense>
        </Container>
      </Box>
    </Box>
  );
};

export default DashboardLayout;
