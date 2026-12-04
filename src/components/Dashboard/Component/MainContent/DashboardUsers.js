import React, { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Button, ButtonBase, Skeleton, Typography } from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import { useAuth } from "../../../../contexts/AuthContext";
import { getBatchYear, getRecentUsers, getUsersByYear } from "../../../../firebase/firestore";
import UserAvatar from "../../../common/UserAvatar";

const COUNT = 6;
/** Columns follow the number of people so a short list stays centred across the card. */
const gridSx = (count = COUNT) => ({ display: "grid", gridTemplateColumns: { xs: "repeat(3, 1fr)", sm: `repeat(${count}, 1fr)` }, gap: { xs: 2, sm: 1 }, width: "100%" });

/** "Connections" card: batchmates first, then other recent members. */
const DashboardUsers = () => {
  const { currentUser, userProfile } = useAuth();
  const [people, setPeople] = useState(null);
  const myYear = getBatchYear(userProfile);

  useEffect(() => {
    let alive = true;
    const following = new Set(userProfile?.following || []);
    Promise.all([myYear ? getUsersByYear(myYear).catch(() => []) : [], getRecentUsers(12).catch(() => [])]).then(([batch, recent]) => {
      if (!alive) return;
      const seen = new Set();
      const list = [...batch, ...recent].filter((u) => {
        if (u.id === currentUser?.uid || following.has(u.id) || seen.has(u.id)) return false;
        seen.add(u.id);
        return true;
      });
      setPeople(list.slice(0, COUNT));
    });
    return () => {
      alive = false;
    };
  }, [currentUser?.uid, myYear, userProfile?.following]);

  return (
    <Box
      component="section"
      aria-label="People you may know"
      sx={{
        position: "relative",
        overflow: "hidden",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        p: { xs: 3, md: 4 },
        borderRadius: (t) => t.custom.dash.radius,
        color: "#fff",
        background: (t) => t.custom.dash.sky,
        boxShadow: (t) => t.custom.dash.cardShadow,
        "&::before": {
          content: '""',
          position: "absolute",
          left: -90,
          bottom: -150,
          width: 320,
          height: 320,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 70%)",
          pointerEvents: "none",
        },
      }}
    >
      <Typography component="h2" sx={{ textAlign: "center", fontWeight: 800, fontSize: { xs: "1.5rem", md: "1.9rem" }, letterSpacing: "-0.01em" }}>
        Connections
      </Typography>
      <Typography sx={{ textAlign: "center", color: "rgba(255,255,255,0.85)", fontSize: "0.9rem" }}>
        {myYear ? `Batchmates from ${myYear} and other alumni you may know` : "Alumni you may know"}
      </Typography>

      <Box sx={{ flexGrow: 1, display: "flex", alignItems: "center", py: 3, position: "relative" }}>
        {people === null ? (
          <Box sx={gridSx()}>
            {Array.from({ length: COUNT }).map((_, i) => (
              <Box key={i} sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                <Skeleton variant="circular" width={72} height={72} sx={{ bgcolor: "rgba(255,255,255,0.22)" }} />
                <Skeleton width={56} sx={{ bgcolor: "rgba(255,255,255,0.22)" }} />
              </Box>
            ))}
          </Box>
        ) : people.length === 0 ? (
          <Typography sx={{ width: "100%", textAlign: "center", color: "rgba(255,255,255,0.9)" }}>
            No suggestions right now. Browse the directory to find alumni.
          </Typography>
        ) : (
          <Box sx={gridSx(people.length)}>
            {people.map((u) => {
              const name = u.username || u.email?.split("@")[0] || "Alumnus";
              const sameBatch = getBatchYear(u) && String(getBatchYear(u)) === String(myYear);
              return (
                <ButtonBase
                  key={u.id}
                  component={RouterLink}
                  to={`/dashboard/userProfile/${u.id}`}
                  title={name}
                  sx={{
                    minWidth: 0,
                    flexDirection: "column",
                    gap: 1,
                    py: 1,
                    borderRadius: "18px",
                    color: "#fff",
                    transition: "background-color .2s ease, transform .2s ease",
                    "&:hover": { bgcolor: "rgba(255,255,255,0.12)", transform: "translateY(-2px)" },
                  }}
                >
                  <Box sx={{ position: "relative" }}>
                    <UserAvatar user={u} size={72} sx={{ border: "3px solid rgba(255,255,255,0.9)", boxShadow: "0 8px 18px rgba(4, 40, 62, 0.3)" }} />
                    {sameBatch && (
                      <Box
                        aria-label="From your batch"
                        sx={{ position: "absolute", top: 2, right: 2, width: 14, height: 14, borderRadius: "50%", bgcolor: "primary.light", border: "2px solid #fff" }}
                      />
                    )}
                  </Box>
                  <Typography noWrap sx={{ maxWidth: "100%", px: 0.5, fontWeight: 600, fontSize: "0.92rem" }}>
                    {name.split(" ")[0]}
                  </Typography>
                </ButtonBase>
              );
            })}
          </Box>
        )}
      </Box>

      <Button
        component={RouterLink}
        to="/dashboard/batchmates"
        endIcon={<ArrowForwardRoundedIcon />}
        sx={{ alignSelf: "flex-end", color: "#fff", position: "relative", "&:hover": { bgcolor: "rgba(255,255,255,0.14)" } }}
      >
        Show all
      </Button>
    </Box>
  );
};

export default DashboardUsers;
