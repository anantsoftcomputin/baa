import React from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, Card, Stack, Typography } from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import { fundingProgress } from "../../../common/InitiativeCard";
import { AnimatedBar } from "../../../common/DashKit";
import { formatCurrency } from "../../../../utils/format";

/** "Initiatives" side-rail widget with funding progress. */
const DashboardInitiatives = ({ initiativesData = [] }) => {
  const navigate = useNavigate();
  const active = initiativesData.filter((i) => (i.status || "").toLowerCase() !== "completed").slice(0, 3);

  return (
    <Card sx={{ p: 2.5 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
        <Typography variant="h6">Initiatives</Typography>
        <Button size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate("/dashboard/addInitiatives")}>
          All
        </Button>
      </Stack>
      {active.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No active initiatives right now.
        </Typography>
      ) : (
        <Stack spacing={2}>
          {active.map((i) => {
            const { goal, raised, percent } = fundingProgress(i);
            return (
              <Box
                key={i.id}
                onClick={() => navigate(`/dashboard/addInitiatives/${i.id}`)}
                sx={{ cursor: "pointer", p: 1, mx: -1, borderRadius: 2.5, transition: "background-color .2s ease, transform .2s ease", "&:hover": { bgcolor: "rgba(31,91,63,0.05)", transform: "translateX(4px)" } }}
              >
                <Typography variant="subtitle2" noWrap>
                  {i.name}
                </Typography>
                {goal > 0 ? (
                  <>
                    <AnimatedBar value={percent} height={6} label={`${i.name} funding`} sx={{ mt: 1, mb: 0.5 }} />
                    <Typography variant="caption" color="text.secondary">
                      {formatCurrency(raised)} of {formatCurrency(goal)} · {percent}%
                    </Typography>
                  </>
                ) : (
                  <Typography variant="caption" color="text.secondary" noWrap component="div">
                    {i.purpose}
                  </Typography>
                )}
              </Box>
            );
          })}
        </Stack>
      )}
    </Card>
  );
};

export default DashboardInitiatives;
