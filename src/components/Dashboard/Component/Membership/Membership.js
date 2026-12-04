import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { Alert, Box, Button, Card, Chip, Dialog, DialogContent, Grid, Stack, Typography } from "@mui/material";
import WorkspacePremiumRoundedIcon from "@mui/icons-material/WorkspacePremiumRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import VerifiedRoundedIcon from "@mui/icons-material/VerifiedRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import { useAuth } from "../../../../contexts/AuthContext";
import { getMembershipSettings, DEFAULT_MEMBERSHIP_FEE } from "../../../../firebase/firestore";
import { paymentErrorMessage, startPayment } from "../../../../firebase/payments";
import { logMembershipPurchaseCompleted, logMembershipPurchaseInitiated } from "../../../../firebase/analytics";
import { DEFAULT_BENEFITS } from "../../../LandingPage/Component/Content/MembershipCta";
import LogoImg from "../../../images/BAA.png";
import { CountUp, PageHero, SectionTitle, appear, floatY, heroButtonSx, popIn } from "../../../common/DashKit";
import PaymentTermsNote from "../../../common/PaymentTermsNote";
import ClaimMembership from "./ClaimMembership";
import PaymentProfileForm from "../../../common/PaymentProfileForm";
import { paymentProfileErrors } from "../../../../utils/paymentProfile";
import { formatCurrency, formatDate } from "../../../../utils/format";

/** Shared purchase hook so the side card and the full page behave identically. */
const useMembershipPurchase = () => {
  const { currentUser, userProfile, displayName, refreshUserProfile } = useAuth();
  const [settings, setSettings] = useState({ amount: DEFAULT_MEMBERSHIP_FEE, benefits: null });
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    getMembershipSettings().then(setSettings).catch(() => {});
  }, []);

  const [detailsOpen, setDetailsOpen] = useState(false);

  const checkout = async () => {
    setPaying(true);
    logMembershipPurchaseInitiated();
    try {
      const result = await startPayment({
        purpose: "membership",
        prefill: { name: displayName, email: currentUser?.email || "" },
      });
      if (result.status === "paid") {
        logMembershipPurchaseCompleted("membership");
        await refreshUserProfile();
        toast.success("Welcome! You're now an alumni member.");
      }
    } catch (error) {
      console.error("Membership payment error:", error);
      // The server enforces the same details; collect them here rather than
      // sending a non-member to a profile page they cannot open yet.
      if (error?.details?.reason === "incomplete-profile") setDetailsOpen(true);
      else toast.error(paymentErrorMessage(error));
    } finally {
      setPaying(false);
    }
  };

  /** Missing billing details are collected as the first step of payment. */
  const purchase = () => {
    if (Object.keys(paymentProfileErrors(userProfile || {})).length) setDetailsOpen(true);
    else checkout();
  };

  const detailsDialog = (
    <Dialog open={detailsOpen} onClose={() => setDetailsOpen(false)} fullWidth maxWidth="sm" aria-label="Your details for payment">
      <DialogContent>
        <PaymentProfileForm
          title="Your details for payment"
          submitLabel="Save and continue to payment"
          onSaved={() => { setDetailsOpen(false); checkout(); }}
        />
        <Button color="inherit" onClick={() => setDetailsOpen(false)}>Cancel</Button>
      </DialogContent>
    </Dialog>
  );

  return { settings, paying, purchase, detailsDialog };
};

/** Compact card for the dashboard side rail. */
export const MembershipCard = () => {
  const { hasMembershipAccess: isMember, userProfile } = useAuth();
  const { settings, paying, purchase, detailsDialog } = useMembershipPurchase();

  if (isMember) {
    return (
      <Card sx={{ p: 2.5, background: (t) => t.custom.forestGradient, color: "#fff", border: 0 }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <VerifiedRoundedIcon sx={{ color: "primary.light", fontSize: 32 }} />
          <Box>
            <Typography sx={{ fontWeight: 700 }}>Alumni Member</Typography>
            {userProfile?.membership_number && <Typography variant="body2">{userProfile.membership_number}</Typography>}
            <Typography variant="caption" sx={{ color: "rgba(255,255,255,0.75)" }}>
              {userProfile?.membershipDate ? `Since ${formatDate(userProfile.membershipDate)}` : "Thank you for your support"}
            </Typography>
          </Box>
        </Stack>
      </Card>
    );
  }

  return (
    <Card sx={{ p: 2.5, position: "relative", overflow: "hidden" }}>
      {detailsDialog}
      <Box sx={{ position: "absolute", right: -30, top: -30, width: 120, height: 120, borderRadius: "50%", bgcolor: "rgba(232,133,31,0.1)" }} />
      <WorkspacePremiumRoundedIcon color="primary" sx={{ fontSize: 32 }} />
      <Typography variant="h6" sx={{ mt: 1 }}>
        Become an alumni member
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        Membership fee : <strong>{formatCurrency(settings.amount)}</strong> (inclusive of GST)
      </Typography>
      <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
        <Button variant="contained" onClick={purchase} disabled={paying}>
          {paying ? "Opening…" : "Become a member"}
        </Button>

      </Stack>
      <PaymentTermsNote sx={{ textAlign: "left" }} />
    </Card>
  );
};

/** Digital membership card that tilts towards the pointer. */
const MemberPass = ({ name, number, since, batch }) => {
  const ref = useRef(null);
  const move = (e) => {
    const el = ref.current;
    if (!el || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    el.style.transform = `perspective(900px) rotateY(${(x - 0.5) * 14}deg) rotateX(${(0.5 - y) * 14}deg) scale(1.02)`;
    el.style.setProperty("--gx", `${x * 100}%`);
    el.style.setProperty("--gy", `${y * 100}%`);
  };
  const rest = () => {
    if (ref.current) ref.current.style.transform = "";
  };
  return (
    <Box
      ref={ref}
      onMouseMove={move}
      onMouseLeave={rest}
      role="img"
      aria-label={`Membership card for ${name}${number ? `, ${number}` : ""}`}
      sx={{
        position: "relative",
        overflow: "hidden",
        aspectRatio: "1.586 / 1",
        p: { xs: 2.5, sm: 3 },
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        borderRadius: "24px",
        color: "#fff",
        background: (t) => t.custom.dash.green,
        boxShadow: "0 26px 50px rgba(13,53,40,0.35)",
        transition: "transform .25s ease",
        willChange: "transform",
        animation: `${popIn} 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) both`,
        "&::after": {
          content: '""',
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background: "radial-gradient(320px circle at var(--gx, 80%) var(--gy, 0%), rgba(255,255,255,0.32), transparent 60%)",
        },
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
        <Box>
          <Typography sx={{ fontFamily: (t) => t.custom.tokens.fontDisplay, fontWeight: 600, fontSize: "1.15rem", lineHeight: 1.15 }}>Bhavan's Alumni</Typography>
          <Typography sx={{ fontSize: "0.62rem", letterSpacing: "0.18em", fontWeight: 700, color: "primary.light" }}>LIFETIME MEMBER</Typography>
        </Box>
        <Box sx={{ display: "grid", placeItems: "center", width: 52, height: 52, borderRadius: "16px", bgcolor: "#fff" }}>
          <Box component="img" src={LogoImg} alt="" sx={{ width: 42, height: "auto" }} />
        </Box>
      </Stack>
      <Typography sx={{ fontWeight: 800, fontSize: { xs: "1.5rem", sm: "1.9rem" }, letterSpacing: "0.08em", fontVariantNumeric: "tabular-nums" }}>{number || "ALUMNI MEMBER"}</Typography>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end" spacing={2}>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: "0.62rem", letterSpacing: "0.14em", opacity: 0.75 }}>MEMBER</Typography>
          <Typography noWrap sx={{ fontWeight: 700 }}>
            {name}
          </Typography>
        </Box>
        <Box sx={{ textAlign: "right", flexShrink: 0 }}>
          <Typography sx={{ fontSize: "0.62rem", letterSpacing: "0.14em", opacity: 0.75 }}>{since ? "SINCE" : batch ? "BATCH" : ""}</Typography>
          <Typography sx={{ fontWeight: 700 }}>{since || batch || ""}</Typography>
        </Box>
      </Stack>
    </Box>
  );
};

/** /dashboard/membership (also reached via /becomemember). */
const Membership = () => {
  const navigate = useNavigate();
  const { hasMembershipAccess: isMember, userProfile, isAdmin, displayName } = useAuth();
  const { settings, paying, purchase, detailsDialog } = useMembershipPurchase();
  const benefits = settings.benefits?.length ? settings.benefits : DEFAULT_BENEFITS;

  return (
    <Box sx={{ maxWidth: 1040, mx: "auto" }}>
      <PageHero
        tone="ink"
        icon={WorkspacePremiumRoundedIcon}
        eyebrow="Membership"
        title="Alumni Membership"
        subtitle="Support the association and stay part of the Bhavan's family for life."
        actions={
          isAdmin && (
            <Button onClick={() => navigate("/dashboard/admin?tab=membership")} sx={heroButtonSx}>
              Change fee
            </Button>
          )
        }
      />
      <ClaimMembership />
      {detailsDialog}
      <Grid container spacing={3}>
        <Grid item xs={12} md={7} sx={appear(1)}>
          <Card sx={{ p: { xs: 3, md: 4 }, height: "100%" }}>
            <SectionTitle icon={CheckCircleRoundedIcon} tone="green">
              What membership includes
            </SectionTitle>
            <Stack spacing={1}>
              {benefits.map((b, i) => (
                <Stack
                  key={b}
                  direction="row"
                  spacing={1.5}
                  alignItems="flex-start"
                  sx={{
                    p: 1.25,
                    borderRadius: "14px",
                    transition: "background-color .2s ease, transform .2s ease",
                    "&:hover": { bgcolor: "rgba(31,91,63,0.06)", transform: "translateX(4px)" },
                    ...appear(i + 2),
                  }}
                >
                  <CheckCircleRoundedIcon color="secondary" sx={{ mt: 0.2 }} />
                  <Typography>{b}</Typography>
                </Stack>
              ))}
            </Stack>
            <Alert severity="info" sx={{ mt: 3 }}>
              Questions about membership or offline payment? Reach the committee via the Contact page.
            </Alert>
          </Card>
        </Grid>
        <Grid item xs={12} md={5} sx={appear(2)}>
          {isMember ? (
            <Stack spacing={2.5}>
              <MemberPass
                name={displayName}
                number={userProfile?.membership_number}
                since={userProfile?.membershipDate ? formatDate(userProfile.membershipDate, { month: "short", year: "numeric" }) : ""}
                batch={userProfile?.batchyear || userProfile?.school_graduation_year}
              />
              <Card sx={{ p: 3 }}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <VerifiedRoundedIcon color="secondary" sx={{ fontSize: 36 }} />
                  <Typography variant="h5" component="h2">
                    You're an alumni member
                  </Typography>
                </Stack>
                {userProfile?.membership_number && <Typography sx={{ mt: 1.5, fontWeight: 700 }}>Membership number: {userProfile.membership_number}</Typography>}
                <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                  {userProfile?.membershipDate ? `Member since ${formatDate(userProfile.membershipDate)}.` : ""} Thank you for supporting the association.
                </Typography>
                {userProfile?.paymentDetails?.paymentId && <Chip label={`Receipt: ${userProfile.paymentDetails.paymentId}`} sx={{ mt: 2 }} />}
              </Card>
            </Stack>
          ) : (
            <Card
              sx={{
                position: "relative",
                p: { xs: 3, md: 4 },
                height: "100%",
                color: "#fff",
                border: 0,
                background: (t) => t.custom.dash.ink,
                display: "flex",
                flexDirection: "column",
                "&::before": {
                  content: '""',
                  position: "absolute",
                  right: -90,
                  top: -110,
                  width: 300,
                  height: 300,
                  borderRadius: "50%",
                  background: "radial-gradient(circle, rgba(232,133,31,0.5) 0%, rgba(232,133,31,0) 70%)",
                  animation: `${floatY} 9s ease-in-out infinite`,
                  pointerEvents: "none",
                },
              }}
            >
              <Chip label="One-time payment" sx={{ alignSelf: "flex-start", bgcolor: "rgba(232,133,31,0.2)", color: "primary.light" }} />
              <Typography sx={{ mt: 3, fontFamily: (t) => t.custom.tokens.fontDisplay, fontSize: "3.25rem", fontWeight: 600, lineHeight: 1 }}>
                <CountUp value={settings.amount} format={(n) => formatCurrency(Math.round(n))} />
              </Typography>
              <Typography sx={{ mt: 1, color: "rgba(255,255,255,0.7)" }}>Lifetime access · no renewals</Typography>
              <Box sx={{ flexGrow: 1 }} />
              <Button size="large" variant="contained" fullWidth onClick={purchase} disabled={paying} sx={{ mt: 4, position: "relative" }}>
                {paying ? "Opening secure checkout…" : "Become a member"}
              </Button>
              <Stack direction="row" spacing={1} alignItems="center" justifyContent="center" sx={{ mt: 1.5, color: "rgba(255,255,255,0.6)" }}>
                <LockRoundedIcon sx={{ fontSize: 14 }} />
                <Typography variant="caption">Secure payment via CCAvenue</Typography>
              </Stack>
              <PaymentTermsNote light />
            </Card>
          )}
        </Grid>
      </Grid>
    </Box>
  );
};

export default Membership;
