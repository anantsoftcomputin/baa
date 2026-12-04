import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Grid, Skeleton } from "@mui/material";
import EditNoteRoundedIcon from "@mui/icons-material/EditNoteRounded";
import VolunteerActivismRoundedIcon from "@mui/icons-material/VolunteerActivismRounded";
import { useAuth } from "../../../../contexts/AuthContext";
import { getAllInitiatives } from "../../../../firebase/firestore";
import InitiativeCard, { fundingProgress } from "../../../common/InitiativeCard";
import EmptyState from "../../../common/EmptyState";
import { Appear, PageHero, Segmented, heroButtonSx } from "../../../common/DashKit";
import { formatCurrency } from "../../../../utils/format";

const isCompleted = (i) => (i.status || "").toLowerCase() === "completed";
const rupees = (n) => formatCurrency(Math.round(n));

/** /dashboard/addInitiatives — browse initiatives and contribute. */
const InitiativesSection = () => {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [initiatives, setInitiatives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    getAllInitiatives()
      .then((i) => setInitiatives(i || []))
      .catch(() => setInitiatives([]))
      .finally(() => setLoading(false));
  }, []);

  const lists = {
    all: initiatives,
    active: initiatives.filter((i) => !isCompleted(i)),
    completed: initiatives.filter(isCompleted),
  };
  const visible = lists[filter];
  const raised = initiatives.reduce((sum, i) => sum + fundingProgress(i).raised, 0);
  const goal = initiatives.reduce((sum, i) => sum + fundingProgress(i).goal, 0);

  return (
    <>
      <PageHero
        tone="green"
        icon={VolunteerActivismRoundedIcon}
        eyebrow="Initiatives"
        title="Community projects powered by alumni"
        subtitle="Scholarships, school improvements and drives. Every contribution counts."
        actions={
          isAdmin && (
            <Button startIcon={<EditNoteRoundedIcon />} onClick={() => navigate("/dashboard/admin?tab=initiatives")} sx={heroButtonSx}>
              Manage initiatives
            </Button>
          )
        }
        stats={
          loading || initiatives.length === 0
            ? undefined
            : [
                { label: "Raised so far", value: raised, format: rupees },
                ...(goal > 0 ? [{ label: "Combined goal", value: goal, format: rupees }] : []),
                { label: "Active projects", value: lists.active.length },
              ]
        }
      />

      {!loading && initiatives.length > 0 && (
        <Segmented
          ariaLabel="Filter initiatives"
          value={filter}
          onChange={setFilter}
          sx={{ mb: 3 }}
          options={[
            { value: "all", label: "All", count: lists.all.length },
            { value: "active", label: "Active", count: lists.active.length },
            { value: "completed", label: "Completed", count: lists.completed.length },
          ]}
        />
      )}

      {loading ? (
        <Grid container spacing={3}>
          {[0, 1, 2].map((i) => (
            <Grid item xs={12} sm={6} xl={4} key={i}>
              <Skeleton variant="rounded" height={420} />
            </Grid>
          ))}
        </Grid>
      ) : initiatives.length === 0 ? (
        <EmptyState icon={VolunteerActivismRoundedIcon} title="No initiatives yet" description="New community projects will appear here." />
      ) : visible.length === 0 ? (
        <EmptyState icon={VolunteerActivismRoundedIcon} title={filter === "completed" ? "No completed initiatives yet" : "No active initiatives right now"} />
      ) : (
        <Grid container spacing={3} key={filter}>
          {visible.map((i, index) => (
            <Grid item xs={12} sm={6} xl={4} key={i.id}>
              <Appear index={index + 1} sx={{ height: "100%" }}>
                <InitiativeCard
                  initiative={i}
                  onOpen={() => navigate(`/dashboard/addInitiatives/${i.id}`)}
                  onSupport={() => navigate(`/dashboard/addInitiatives/${i.id}`)}
                  supportLabel="Contribute"
                />
              </Appear>
            </Grid>
          ))}
        </Grid>
      )}
    </>
  );
};

export default InitiativesSection;
