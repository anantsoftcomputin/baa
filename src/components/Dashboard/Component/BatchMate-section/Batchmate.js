import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Box, CardActionArea, Chip, Grid, InputAdornment, MenuItem, Pagination, Skeleton, Stack, TextField, Tooltip, Typography } from "@mui/material";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import Groups2RoundedIcon from "@mui/icons-material/Groups2Rounded";
import WorkOutlineRoundedIcon from "@mui/icons-material/WorkOutlineRounded";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import { useAuth } from "../../../../contexts/AuthContext";
import { getBatchYear, getUsersByYear } from "../../../../firebase/firestore";
import { logSearch } from "../../../../firebase/analytics";
import SchoolRoundedIcon from "@mui/icons-material/SchoolRounded";
import VerifiedRoundedIcon from "@mui/icons-material/VerifiedRounded";
import { PageHero, SpotlightCard, appear as appearSx } from "../../../common/DashKit";
import EmptyState from "../../../common/EmptyState";
import UserAvatar from "../../../common/UserAvatar";
import FollowButton from "./FollowButton";

const PAGE_SIZE = 24;

const COVERS = ["green", "sky", "saffron"];

const PersonCard = ({ person, onOpen, isSelf, sameBatch }) => {
  const year = getBatchYear(person);
  const name = person.username || person.email?.split("@")[0] || "Alumnus";
  const work = [person.job_title, person.company].filter(Boolean).join(" at ");
  const place = [person.city, person.country].filter(Boolean).join(", ");
  const cover = COVERS[name.length % COVERS.length];
  return (
    <SpotlightCard sx={{ height: "100%", display: "flex", flexDirection: "column", "&:hover .person-avatar": { transform: "scale(1.06)" } }}>
      <CardActionArea onClick={onOpen} sx={{ flexGrow: 1, display: "flex", flexDirection: "column", justifyContent: "flex-start", alignItems: "center", textAlign: "center", pb: 2.5 }}>
        <Box sx={{ alignSelf: "stretch", height: 64, background: (t) => t.custom.dash[cover], opacity: 0.92 }} />
        <UserAvatar
          user={person}
          size={84}
          className="person-avatar"
          sx={{ mt: "-42px", border: "4px solid #fff", boxShadow: "0 8px 18px rgba(13,53,40,0.18)", transition: "transform .3s ease" }}
        />
        <Stack direction="row" spacing={0.5} alignItems="center" justifyContent="center" sx={{ mt: 1.25, px: 2, maxWidth: "100%" }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }} noWrap>
            {name}
            {isSelf && " (you)"}
          </Typography>
          {person.is_member && (
            <Tooltip title="Alumni Member">
              <VerifiedRoundedIcon color="secondary" sx={{ fontSize: 18 }} />
            </Tooltip>
          )}
        </Stack>
        <Stack direction="row" spacing={0.75} justifyContent="center" useFlexGap flexWrap="wrap" sx={{ mt: 0.75, px: 2 }}>
          {year && <Chip size="small" label={`Batch of ${year}`} sx={{ bgcolor: sameBatch ? "primary.main" : "rgba(232,133,31,0.1)", color: sameBatch ? "#fff" : "primary.dark" }} />}
          {person.is_mentor && <Chip size="small" label="Mentor" sx={{ bgcolor: "rgba(43,166,222,0.14)", color: "#0B5A85" }} />}
        </Stack>
        <Stack spacing={0.5} sx={{ mt: 1.5, px: 2, color: "text.secondary", width: "100%" }}>
          {work && (
            <Stack direction="row" spacing={0.75} justifyContent="center" alignItems="center">
              <WorkOutlineRoundedIcon sx={{ fontSize: 16 }} />
              <Typography variant="body2" noWrap>
                {work}
              </Typography>
            </Stack>
          )}
          {place && (
            <Stack direction="row" spacing={0.75} justifyContent="center" alignItems="center">
              <PlaceOutlinedIcon sx={{ fontSize: 16 }} />
              <Typography variant="body2" noWrap>
                {place}
              </Typography>
            </Stack>
          )}
        </Stack>
      </CardActionArea>
      {!isSelf && (
        <Box sx={{ px: 2.5, pb: 2.5, position: "relative", zIndex: 1 }}>
          <FollowButton targetId={person.id} fullWidth />
        </Box>
      )}
    </SpotlightCard>
  );
};

/** /dashboard/batchmates — searchable alumni directory. */
const Batchmate = () => {
  const navigate = useNavigate();
  const { currentUser, userProfile } = useAuth();
  const [people, setPeople] = useState(null);
  const [params] = useSearchParams();
  const queryParam = params.get("q") || "";
  const [search, setSearch] = useState(queryParam);
  const [year, setYear] = useState("all");
  const [mentorsOnly, setMentorsOnly] = useState(false);
  const [page, setPage] = useState(1);
  const myYear = getBatchYear(userProfile);

  useEffect(() => {
    getUsersByYear()
      .then((u) => setPeople(u || []))
      .catch(() => setPeople([]));
  }, []);

  // The dashboard header search lands here with ?q=…
  useEffect(() => setSearch(queryParam), [queryParam]);

  const years = useMemo(
    () => [...new Set((people || []).map(getBatchYear).filter(Boolean).map(String))].sort((a, b) => b.localeCompare(a)),
    [people]
  );

  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!people) return [];
    return people
      .filter((p) => year === "all" || String(getBatchYear(p)) === year)
      .filter((p) => !mentorsOnly || p.is_mentor)
      .filter(
        (p) =>
          !q ||
          [p.username, p.email, p.company, p.job_title, p.city, p.industry, p.skills, String(getBatchYear(p) || "")]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => (a.username || "").localeCompare(b.username || ""));
  }, [people, year, q, mentorsOnly]);

  useEffect(() => setPage(1), [q, year, mentorsOnly]);

  useEffect(() => {
    if (q.length >= 3) {
      const t = setTimeout(() => logSearch(q, "users"), 800);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [q]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <PageHero
        tone="sky"
        icon={Groups2RoundedIcon}
        eyebrow="Directory"
        title="Find and reconnect with fellow alumni"
        subtitle="Search by name, company, city or skill, or jump straight to your own batch."
        stats={
          people
            ? [
                { label: "Alumni", value: people.length },
                { label: "Batches", value: years.length },
                { label: "Mentors", value: people.filter((p) => p.is_mentor).length },
              ]
            : undefined
        }
      />
      <Box
        sx={{
          position: "sticky",
          top: { xs: 76, lg: 12 },
          zIndex: 5,
          p: 1.5,
          mb: 1.5,
          borderRadius: "20px",
          bgcolor: "rgba(255,255,255,0.86)",
          backdropFilter: "saturate(180%) blur(14px)",
          boxShadow: (t) => t.custom.dash.softShadow,
        }}
      >
        <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} alignItems={{ md: "center" }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Search by name, company, city or skill"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            inputProps={{ "aria-label": "Search the directory" }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
          />
          <TextField select size="small" label="Batch" value={year} onChange={(e) => setYear(e.target.value)} sx={{ minWidth: 160 }}>
            <MenuItem value="all">All batches</MenuItem>
            {years.map((y) => (
              <MenuItem key={y} value={y}>
                {y}
              </MenuItem>
            ))}
          </TextField>
          <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
            {myYear && (
              <Chip
                icon={<SchoolRoundedIcon />}
                label="My batch"
                color={year === String(myYear) ? "primary" : "default"}
                variant={year === String(myYear) ? "filled" : "outlined"}
                onClick={() => setYear(year === String(myYear) ? "all" : String(myYear))}
              />
            )}
            <Chip
              label="Mentors"
              color={mentorsOnly ? "secondary" : "default"}
              variant={mentorsOnly ? "filled" : "outlined"}
              onClick={() => setMentorsOnly((v) => !v)}
              aria-pressed={mentorsOnly}
            />
          </Stack>
        </Stack>
      </Box>
      {people && (
        <Typography variant="body2" color="text.secondary" aria-live="polite" sx={{ mb: 2, px: 0.5 }}>
          {filtered.length === people.length ? `Showing all ${people.length} alumni` : `${filtered.length} of ${people.length} alumni match`}
        </Typography>
      )}

      {people === null ? (
        <Grid container spacing={2.5}>
          {Array.from({ length: 8 }).map((_, i) => (
            <Grid item xs={12} sm={6} md={4} xl={3} key={i}>
              <Skeleton variant="rounded" height={240} />
            </Grid>
          ))}
        </Grid>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Groups2RoundedIcon} title="No alumni found" description="Try a different name or batch year." />
      ) : (
        <>
          <Grid container spacing={2.5} key={`${q}|${year}|${mentorsOnly}|${page}`}>
            {visible.map((p, i) => (
              <Grid item xs={12} sm={6} md={4} xl={3} key={p.id} sx={appearSx(i)}>
                <PersonCard person={p} isSelf={p.id === currentUser?.uid} sameBatch={!!myYear && String(getBatchYear(p)) === String(myYear)} onOpen={() => navigate(p.id === currentUser?.uid ? "/dashboard/userProfile" : `/dashboard/userProfile/${p.id}`)} />
              </Grid>
            ))}
          </Grid>
          {pageCount > 1 && (
            <Stack alignItems="center" sx={{ mt: 4 }}>
              <Pagination count={pageCount} page={page} onChange={(_, v) => setPage(v)} color="primary" shape="rounded" />
            </Stack>
          )}
        </>
      )}
    </>
  );
};

export default Batchmate;
