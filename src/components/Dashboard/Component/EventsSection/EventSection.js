import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, Card, Chip, Grid, Skeleton, Stack, Typography } from "@mui/material";
import EditCalendarRoundedIcon from "@mui/icons-material/EditCalendarRounded";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import PlaceRoundedIcon from "@mui/icons-material/PlaceRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import { useAuth } from "../../../../contexts/AuthContext";
import { getAllEvents, getMyRegistrations } from "../../../../firebase/firestore";
import EventCard, { eventFee } from "../../../common/EventCard";
import EmptyState from "../../../common/EmptyState";
import ImageBox from "../../../common/ImageBox";
import { Appear, Countdown, PageHero, Segmented, appear, heroButtonSx } from "../../../common/DashKit";
import { eventStart, formatDateRange, formatTimeRange, imageOf, isUpcoming, truncate } from "../../../../utils/format";
import { sortEventsForDisplay } from "../../../LandingPage/Component/Content/Events";

const STATUS_LABEL = {
  confirmed: { label: "Registered", color: "secondary" },
  pending_payment: { label: "Payment pending", color: "warning" },
};

/** The soonest upcoming event, with a live countdown. */
const FeaturedEvent = ({ event, status, onOpen }) => {
  const title = event.name || event.title || "Untitled event";
  return (
    <Card
      sx={{
        mb: 3,
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "minmax(0, 5fr) minmax(0, 6fr)" },
        ...appear(1),
        "&:hover img": { transform: "scale(1.05)" },
      }}
    >
      <ImageBox src={imageOf(event)} alt={title} ratio="16 / 10" icon={EventRoundedIcon} imgSx={{ transition: "transform .8s ease" }} sx={{ aspectRatio: { xs: "16 / 10", md: "auto" }, minHeight: { md: 320 }, height: { md: "100%" } }}>
        <Chip label="Next up" color="primary" sx={{ position: "absolute", top: 16, left: 16, fontWeight: 800 }} />
      </ImageBox>
      <Stack spacing={2} sx={{ p: { xs: 2.5, md: 4 }, justifyContent: "center" }}>
        <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
          <Typography variant="overline" color="primary">
            Happening soon
          </Typography>
          {status && <Chip size="small" label={status.label} color={status.color} />}
        </Stack>
        <Typography variant="h4" component="h2">
          {title}
        </Typography>
        {event.description && <Typography color="text.secondary">{truncate(event.description, 170)}</Typography>}
        <Stack direction={{ xs: "column", sm: "row" }} spacing={{ xs: 0.75, sm: 3 }} sx={{ color: "text.secondary" }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <CalendarMonthRoundedIcon sx={{ fontSize: 20, color: "primary.main" }} />
            <Typography variant="body2">
              {formatDateRange(event.start_date, event.end_date)}
              {event.start_time ? ` · ${formatTimeRange(event.start_time, event.end_time)}` : ""}
            </Typography>
          </Stack>
          {event.location && (
            <Stack direction="row" spacing={1} alignItems="center">
              <PlaceRoundedIcon sx={{ fontSize: 20, color: "primary.main" }} />
              <Typography variant="body2">{event.location}</Typography>
            </Stack>
          )}
        </Stack>
        <Countdown to={eventStart(event)} />
        <Stack direction="row" spacing={2} alignItems="center">
          <Button variant="contained" size="large" endIcon={<ArrowForwardRoundedIcon />} onClick={onOpen}>
            {status ? "View registration" : "Register"}
          </Button>
          <Typography variant="subtitle1" color={eventFee(event) === "Free" ? "secondary.main" : "text.primary"}>
            {eventFee(event)}
          </Typography>
        </Stack>
      </Stack>
    </Card>
  );
};

/** /dashboard/addEvents — browse events (members) and jump to management (admins). */
const EventSection = () => {
  const navigate = useNavigate();
  const { currentUser, isAdmin } = useAuth();
  const [events, setEvents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("upcoming");

  useEffect(() => {
    Promise.all([getAllEvents().catch(() => []), currentUser ? getMyRegistrations(currentUser.uid) : []]).then(([e, r]) => {
      setEvents(sortEventsForDisplay(e || []));
      setRegistrations(r || []);
      setLoading(false);
    });
  }, [currentUser]);

  const regByEvent = Object.fromEntries(registrations.map((r) => [r.eventId, r]));
  const lists = {
    upcoming: events.filter((e) => isUpcoming(e)),
    past: events.filter((e) => !isUpcoming(e)),
    mine: events.filter((e) => regByEvent[e.id]),
  };
  const open = (event) => navigate(`/dashboard/event/${event.id}`, { state: event.id });
  const featured = tab === "upcoming" ? lists.upcoming[0] : null;
  const visible = featured ? lists[tab].slice(1) : lists[tab];

  return (
    <>
      <PageHero
        tone="saffron"
        icon={EventRoundedIcon}
        eyebrow="Events"
        title="Reunions, meetups and celebrations"
        subtitle="See what's coming up and register in a couple of taps."
        actions={
          isAdmin && (
            <Button startIcon={<EditCalendarRoundedIcon />} onClick={() => navigate("/dashboard/admin?tab=events")} sx={heroButtonSx}>
              Manage events
            </Button>
          )
        }
        stats={
          loading
            ? undefined
            : [
                { label: "Upcoming", value: lists.upcoming.length },
                { label: "My registrations", value: lists.mine.length },
                { label: "Past events", value: lists.past.length },
              ]
        }
      />

      <Segmented
        ariaLabel="Filter events"
        value={tab}
        onChange={setTab}
        sx={{ mb: 3 }}
        options={[
          { value: "upcoming", label: "Upcoming", count: lists.upcoming.length },
          { value: "mine", label: "My registrations", count: lists.mine.length },
          { value: "past", label: "Past", count: lists.past.length },
        ]}
      />

      {loading ? (
        <Grid container spacing={3}>
          {[0, 1, 2].map((i) => (
            <Grid item xs={12} sm={6} xl={4} key={i}>
              <Skeleton variant="rounded" height={380} />
            </Grid>
          ))}
        </Grid>
      ) : lists[tab].length === 0 ? (
        <EmptyState
          icon={EventRoundedIcon}
          title={tab === "mine" ? "You haven't registered for any events yet" : tab === "upcoming" ? "No upcoming events" : "No past events"}
          description={tab === "mine" ? "Browse upcoming events and register in a couple of taps." : undefined}
          action={
            tab === "mine" && lists.upcoming.length > 0 ? (
              <Button variant="contained" onClick={() => setTab("upcoming")}>
                See upcoming events
              </Button>
            ) : null
          }
        />
      ) : (
        <Box key={tab}>
          {featured && <FeaturedEvent event={featured} status={regByEvent[featured.id] && STATUS_LABEL[regByEvent[featured.id].status]} onOpen={() => open(featured)} />}
          <Grid container spacing={3}>
            {visible.map((event, i) => {
              const reg = regByEvent[event.id];
              const status = reg && STATUS_LABEL[reg.status];
              return (
                <Grid item xs={12} sm={6} xl={4} key={event.id}>
                  <Appear index={i + 2} sx={{ position: "relative", height: "100%" }}>
                    <EventCard event={event} onOpen={() => open(event)} actionLabel={reg ? "View registration" : isUpcoming(event) ? "Register" : "View"} />
                    {status && <Chip size="small" label={status.label} color={status.color} sx={{ position: "absolute", top: 50, right: 14, pointerEvents: "none" }} />}
                  </Appear>
                </Grid>
              );
            })}
          </Grid>
        </Box>
      )}
    </>
  );
};

export default EventSection;
