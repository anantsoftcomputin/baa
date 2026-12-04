import React, { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Button, ButtonBase, Grid, IconButton, Stack, Typography } from "@mui/material";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import VolunteerActivismRoundedIcon from "@mui/icons-material/VolunteerActivismRounded";
import Groups2RoundedIcon from "@mui/icons-material/Groups2Rounded";
import WorkspacePremiumRoundedIcon from "@mui/icons-material/WorkspacePremiumRounded";
import UserAvatar from "../../common/UserAvatar";
import { useAuth } from "../../../contexts/AuthContext";
import { getAllEvents, getAllInitiatives, getBatchYear } from "../../../firebase/firestore";
import Feed from "./MainContent/Feed";
import DashboardEvents from "./MainContent/DashboardEvents";
import DashboardInitiatives from "./MainContent/DashboardInitiatives";
import DashboardUsers from "./MainContent/DashboardUsers";
import { MembershipCard } from "./Membership/Membership";
import { Appear, CountUp, IconBadge, ProgressRing, appear } from "../../common/DashKit";
import { profileCompleteness } from "../../../utils/profile";
import { isUpcoming } from "../../../utils/format";

/** Shortcut tile: icon, live figure and an arrow that slides on hover. */
const QuickLink = ({ to, icon, tone, title, value, caption, index }) => (
  <ButtonBase
    component={RouterLink}
    to={to}
    sx={{
      width: "100%",
      height: "100%",
      p: 2,
      gap: 1.5,
      justifyContent: "flex-start",
      textAlign: "left",
      borderRadius: "22px",
      bgcolor: "#fff",
      boxShadow: (t) => t.custom.dash.softShadow,
      transition: "transform .3s ease, box-shadow .3s ease",
      "&:hover": { transform: "translateY(-4px)", boxShadow: (t) => t.custom.shadows.md },
      "&:hover .quick-arrow": { transform: "translateX(4px)", color: "primary.main" },
      ...appear(index + 2),
    }}
  >
    <IconBadge icon={icon} tone={tone} size={48} />
    <Box sx={{ minWidth: 0, flexGrow: 1 }}>
      <Typography sx={{ fontWeight: 700, lineHeight: 1.25 }}>{title}</Typography>
      <Typography variant="body2" color="text.secondary" noWrap>
        {value != null && (
          <Box component="span" sx={{ fontWeight: 800, color: "text.primary" }}>
            <CountUp value={value} />{" "}
          </Box>
        )}
        {caption}
      </Typography>
    </Box>
    <ArrowForwardRoundedIcon className="quick-arrow" sx={{ color: "text.secondary", transition: "transform .3s ease, color .3s ease" }} />
  </ButtonBase>
);

const Dashboard = () => {
  const { displayName, photoURL, userProfile, hasMembershipAccess } = useAuth();
  const batchYear = getBatchYear(userProfile);
  const [eventsData, setEventsData] = useState([]);
  const [initiativesData, setInitiativesData] = useState([]);

  useEffect(() => {
    getAllEvents().then((e) => setEventsData(e || [])).catch(() => {});
    getAllInitiatives().then((i) => setInitiativesData(i || [])).catch(() => {});
  }, []);

  const completeness = profileCompleteness(userProfile).percent;

  return (
    <>
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={5} lg={4} sx={appear(0)}>
          <Box
            component="section"
            aria-label="Your profile"
            sx={{
              position: "relative",
              overflow: "hidden",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              p: { xs: 3, md: 4 },
              borderRadius: (t) => t.custom.dash.radius,
              color: "#fff",
              background: (t) => t.custom.dash.green,
              boxShadow: (t) => t.custom.dash.cardShadow,
              "&::before": {
                content: '""',
                position: "absolute",
                right: -100,
                top: -120,
                width: 300,
                height: 300,
                borderRadius: "50%",
                background: "radial-gradient(circle, rgba(246,176,98,0.38) 0%, rgba(246,176,98,0) 70%)",
                pointerEvents: "none",
              },
            }}
          >
            <Typography component="h2" sx={{ fontWeight: 800, fontSize: { xs: "1.5rem", md: "1.9rem" }, letterSpacing: "-0.01em" }}>
              Profile
            </Typography>
            <IconButton
              component={RouterLink}
              to="/dashboard/userProfile"
              aria-label="View my profile"
              sx={{ position: "absolute", top: { xs: 18, md: 26 }, right: { xs: 14, md: 22 }, color: "#fff", "&:hover": { bgcolor: "rgba(255,255,255,0.14)" } }}
            >
              <ChevronRightRoundedIcon sx={{ fontSize: 32 }} />
            </IconButton>

            <Box sx={{ mt: 2 }}>
              <ProgressRing value={completeness} size={140} thickness={6} color="#F6B062" track="rgba(255,255,255,0.22)" label="Profile completeness">
                <UserAvatar name={displayName} src={photoURL} size={114} sx={{ border: "4px solid rgba(255,255,255,0.92)", boxShadow: "0 12px 26px rgba(6, 36, 25, 0.35)" }} />
              </ProgressRing>
            </Box>
            <Typography noWrap sx={{ mt: 2, maxWidth: "100%", fontWeight: 600, fontSize: "1.35rem" }}>
              {displayName}
            </Typography>
            <Typography sx={{ color: "rgba(255,255,255,0.88)", fontSize: "0.95rem" }}>
              {[userProfile?.membership_number && `ID: ${userProfile.membership_number}`, batchYear && `Batch of ${batchYear}`].filter(Boolean).join(" · ") ||
                "Bhavan's alumni"}
            </Typography>

            {completeness < 100 && (
              <Box sx={{ width: "100%", maxWidth: 280, mt: 2 }}>
                <Typography sx={{ fontSize: "0.82rem", color: "rgba(255,255,255,0.88)" }}>
                  Profile {completeness}% complete. A full profile helps batchmates find you.
                </Typography>
                <Button
                  component={RouterLink}
                  to="/dashboard/updateProfile"
                  size="small"
                  startIcon={<EditRoundedIcon />}
                  sx={{ mt: 1.5, px: 2, bgcolor: "#fff", color: "secondary.dark", "&:hover": { bgcolor: "rgba(255,255,255,0.88)" } }}
                >
                  Complete profile
                </Button>
              </Box>
            )}
          </Box>
        </Grid>
        <Grid item xs={12} md={7} lg={8} sx={appear(1)}>
          <DashboardUsers />
        </Grid>
      </Grid>

      <Grid container spacing={2} sx={{ mb: 4 }}>
        {[
          { to: "/dashboard/addEvents", icon: EventRoundedIcon, tone: "saffron", title: "Events", value: eventsData.filter((e) => isUpcoming(e)).length, caption: "upcoming" },
          {
            to: "/dashboard/addInitiatives",
            icon: VolunteerActivismRoundedIcon,
            tone: "green",
            title: "Initiatives",
            value: initiativesData.filter((i) => (i.status || "").toLowerCase() !== "completed").length,
            caption: "active",
          },
          { to: "/dashboard/batchmates", icon: Groups2RoundedIcon, tone: "sky", title: "Batchmates", caption: batchYear ? `Find the batch of ${batchYear}` : "Browse the directory" },
          {
            to: "/dashboard/membership",
            icon: WorkspacePremiumRoundedIcon,
            tone: "saffron",
            title: "Membership",
            caption: userProfile?.membership_number || (hasMembershipAccess ? "Alumni member" : "Become a member"),
          },
        ].map((link, index) => (
          <Grid item xs={12} sm={6} lg={3} key={link.title}>
            <QuickLink {...link} index={index} />
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={3}>
        <Grid item xs={12} lg={8}>
          <Feed />
        </Grid>
        <Grid item xs={12} lg={4}>
          <Stack spacing={2.5} sx={{ position: { lg: "sticky" }, top: { lg: 24 } }}>
            <Appear index={3}>
              <MembershipCard />
            </Appear>
            <Appear index={4}>
              <DashboardEvents eventsData={eventsData} />
            </Appear>
            <Appear index={5}>
              <DashboardInitiatives initiativesData={initiativesData} />
            </Appear>
          </Stack>
        </Grid>
      </Grid>
    </>
  );
};

export default Dashboard;
