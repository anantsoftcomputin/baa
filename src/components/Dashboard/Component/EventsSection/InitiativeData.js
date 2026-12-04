import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { Box, Button, ButtonBase, Card, Divider, Grid, InputAdornment, Skeleton, Slider, Stack, TextField, Typography } from "@mui/material";
import VolunteerActivismRoundedIcon from "@mui/icons-material/VolunteerActivismRounded";
import FavoriteRoundedIcon from "@mui/icons-material/FavoriteRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import { useAuth } from "../../../../contexts/AuthContext";
import { getInitiativeById, getMyContributions } from "../../../../firebase/firestore";
import { paymentErrorMessage, startPayment } from "../../../../firebase/payments";
import ImageBox from "../../../common/ImageBox";
import EmptyState from "../../../common/EmptyState";
import PaymentTermsNote from "../../../common/PaymentTermsNote";
import { fundingProgress } from "../../../common/InitiativeCard";
import { CountUp, PageHero, ProgressRing, SectionTitle, appear } from "../../../common/DashKit";
import { formatCurrency, formatDate, formatDateRange, imageOf } from "../../../../utils/format";

const PRESETS = [500, 1000, 2500, 5000];
const SLIDER_MIN = 100;
const SLIDER_MAX = 25000;

/** /dashboard/addInitiatives/:InitiativeId — initiative details and contributions. */
const InitiativeData = () => {
  const { InitiativeId } = useParams();
  const navigate = useNavigate();
  const { currentUser, displayName, userProfile } = useAuth();
  const [initiative, setInitiative] = useState(null);
  const [mine, setMine] = useState([]);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("");
  const [paying, setPaying] = useState(false);

  const load = useCallback(async () => {
    const [i, contributions] = await Promise.all([
      getInitiativeById(InitiativeId).catch(() => null),
      currentUser ? getMyContributions(currentUser.uid) : [],
    ]);
    setInitiative(i);
    setMine((contributions || []).filter((c) => c.initiativeId === InitiativeId));
  }, [InitiativeId, currentUser]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const contribute = async () => {
    const value = parseFloat(amount);
    if (!Number.isFinite(value) || value < 1) {
      toast.error("Please enter an amount of at least ₹1.");
      return;
    }
    setPaying(true);
    try {
      const result = await startPayment({
        purpose: "initiative",
        refId: InitiativeId,
        amount: value,
        prefill: { name: displayName, email: currentUser?.email || "", contact: userProfile?.phone_number || "" },
      });
      if (result.status === "paid") {
        toast.success("Thank you for your contribution!");
        setAmount("");
        await load();
      }
    } catch (error) {
      toast.error(paymentErrorMessage(error));
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <>
        <Skeleton width={300} height={48} />
        <Skeleton variant="rounded" height={420} sx={{ mt: 2 }} />
      </>
    );
  }

  if (!initiative) {
    return (
      <EmptyState
        icon={VolunteerActivismRoundedIcon}
        title="Initiative not found"
        action={
          <Button variant="contained" onClick={() => navigate("/dashboard/addInitiatives")}>
            Back to initiatives
          </Button>
        }
      />
    );
  }

  const { goal, raised, percent } = fundingProgress(initiative);
  const completed = (initiative.status || "").toLowerCase() === "completed";
  const myTotal = mine.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);

  return (
    <>
      <PageHero
        tone="green"
        icon={VolunteerActivismRoundedIcon}
        back={{ label: "All initiatives", onClick: () => navigate("/dashboard/addInitiatives") }}
        eyebrow={[initiative.category, initiative.status].filter(Boolean).join(" · ") || "Initiative"}
        title={initiative.name}
        subtitle={initiative.start_date ? `Runs ${formatDateRange(initiative.start_date, initiative.end_date)}` : undefined}
      />

      <Grid container spacing={{ xs: 3, md: 5 }}>
        <Grid item xs={12} md={7} sx={appear(1)}>
          {imageOf(initiative) && <ImageBox src={imageOf(initiative)} alt={initiative.name} ratio="16 / 9" rounded={5} sx={{ mb: 4 }} />}
          <SectionTitle icon={FavoriteRoundedIcon}>Why it matters</SectionTitle>
          <Typography color="text.secondary" sx={{ whiteSpace: "pre-line", fontSize: "1.05rem", lineHeight: 1.8 }}>
            {initiative.purpose || "Details coming soon."}
          </Typography>
        </Grid>
        <Grid item xs={12} md={5} sx={appear(2)}>
          <Card sx={{ p: 3, position: { md: "sticky" }, top: { md: 24 } }}>
            {goal > 0 ? (
              <Stack direction="row" spacing={2.5} alignItems="center">
                <ProgressRing value={percent} label="Funded">
                  <Box>
                    <Typography sx={{ fontWeight: 800, fontSize: "1.6rem", lineHeight: 1 }}>
                      <CountUp value={percent} />%
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      funded
                    </Typography>
                  </Box>
                </ProgressRing>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontFamily: (t) => t.custom.tokens.fontDisplay, fontSize: "2rem", fontWeight: 600, lineHeight: 1 }}>
                    <CountUp value={raised} format={(n) => formatCurrency(Math.round(n))} />
                  </Typography>
                  <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                    raised of {formatCurrency(goal)} goal
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {initiative.contributors_count || 0} contributor{initiative.contributors_count === 1 ? "" : "s"}
                  </Typography>
                </Box>
              </Stack>
            ) : (
              <Typography variant="h6">Support this initiative</Typography>
            )}

            <Divider sx={{ my: 3 }} />

            {completed ? (
              <Typography color="text.secondary">This initiative has been completed. Thank you to everyone who contributed!</Typography>
            ) : (
              <>
                <Typography variant="subtitle1" sx={{ mb: 1.5 }}>
                  Choose an amount
                </Typography>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 1.25, mb: 2 }}>
                  {PRESETS.map((p) => {
                    const selected = String(p) === amount;
                    return (
                      <ButtonBase
                        key={p}
                        onClick={() => setAmount(String(p))}
                        aria-pressed={selected}
                        sx={{
                          py: 1.5,
                          borderRadius: "14px",
                          fontFamily: "inherit",
                          fontWeight: 800,
                          fontSize: "1rem",
                          border: "1.5px solid",
                          borderColor: selected ? "secondary.main" : "divider",
                          color: selected ? "#fff" : "text.primary",
                          bgcolor: selected ? "secondary.main" : "#fff",
                          transform: selected ? "scale(1.03)" : "none",
                          boxShadow: selected ? "0 10px 22px rgba(31,91,63,0.28)" : "none",
                          transition: "all .2s ease",
                          "&:hover": { borderColor: "secondary.main" },
                        }}
                      >
                        {formatCurrency(p)}
                      </ButtonBase>
                    );
                  })}
                </Box>
                <Slider
                  aria-label="Contribution amount"
                  color="secondary"
                  min={SLIDER_MIN}
                  max={SLIDER_MAX}
                  step={100}
                  value={Math.min(SLIDER_MAX, Math.max(SLIDER_MIN, parseFloat(amount) || SLIDER_MIN))}
                  onChange={(_, v) => setAmount(String(v))}
                  valueLabelDisplay="auto"
                  valueLabelFormat={(v) => formatCurrency(v)}
                  sx={{ mb: 1 }}
                />
                <TextField
                  fullWidth
                  label="Amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                  inputProps={{ inputMode: "decimal" }}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                />
                <Button
                  fullWidth
                  size="large"
                  variant="contained"
                  color="secondary"
                  startIcon={<VolunteerActivismRoundedIcon />}
                  onClick={contribute}
                  disabled={paying || !amount}
                  sx={{ mt: 2 }}
                >
                  {paying ? "Opening secure checkout…" : `Contribute${amount ? ` ${formatCurrency(amount)}` : ""}`}
                </Button>
                <Stack direction="row" spacing={0.75} alignItems="center" justifyContent="center" sx={{ mt: 1.25, color: "text.secondary" }}>
                  <LockRoundedIcon sx={{ fontSize: 14 }} />
                  <Typography variant="caption">Secure payment via CCAvenue</Typography>
                </Stack>
                <PaymentTermsNote />
              </>
            )}

            {mine.length > 0 && (
              <Box sx={{ mt: 3, p: 2, borderRadius: 3, bgcolor: "rgba(31,91,63,0.06)" }}>
                <Typography variant="subtitle2">Your contributions: {formatCurrency(myTotal)}</Typography>
                {mine.slice(0, 5).map((c) => (
                  <Typography key={c.id} variant="caption" color="text.secondary" component="div">
                    {formatCurrency(c.amount)} · {formatDate(c.createdAt)}
                  </Typography>
                ))}
              </Box>
            )}
          </Card>
        </Grid>
      </Grid>
    </>
  );
};

export default InitiativeData;
