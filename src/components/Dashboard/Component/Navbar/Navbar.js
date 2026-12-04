import React, { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { alpha } from "@mui/material/styles";
import { Box, Button, Chip, Divider, IconButton, InputBase, ListItemIcon, Menu, MenuItem, Tooltip, Typography } from "@mui/material";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import AccountCircleRoundedIcon from "@mui/icons-material/AccountCircleRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import LockResetRoundedIcon from "@mui/icons-material/LockResetRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import WorkspacePremiumRoundedIcon from "@mui/icons-material/WorkspacePremiumRounded";
import LogoImg from "../../../images/BAA.png";
import { useAuth } from "../../../../contexts/AuthContext";
import { hasPasswordProvider, logout } from "../../../../firebase/auth";
import UserAvatar from "../../../common/UserAvatar";

const iconButtonSx = {
  width: 46,
  height: 46,
  borderRadius: "14px",
  color: "secondary.main",
  "&:hover": { bgcolor: (t) => alpha(t.palette.secondary.main, 0.08) },
};

/** Top row of the dashboard panel: greeting, directory search, shortcuts and the account menu. */
const Navbar = ({ handleDrawerToggle }) => {
  const navigate = useNavigate();
  const { currentUser, displayName, photoURL, isMember, isAdmin, userRole } = useAuth();
  const [anchorEl, setAnchorEl] = useState(null);
  const [query, setQuery] = useState("");

  const go = (path) => {
    setAnchorEl(null);
    navigate(path);
  };

  const handleLogout = async () => {
    setAnchorEl(null);
    await logout();
    localStorage.removeItem("loginInfo");
    navigate("/login");
  };

  const search = (event) => {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/dashboard/batchmates?q=${encodeURIComponent(q)}` : "/dashboard/batchmates");
    setQuery("");
  };

  return (
    <Box
      component="header"
      sx={{
        position: { xs: "sticky", lg: "static" },
        top: 0,
        zIndex: (t) => t.zIndex.appBar,
        display: "flex",
        alignItems: "center",
        gap: { xs: 1, md: 2 },
        px: { xs: 2, sm: 3, md: 5 },
        py: { xs: 1.5, lg: 3.5 },
        bgcolor: { xs: "rgba(255,255,255,0.88)", lg: "transparent" },
        backdropFilter: { xs: "saturate(180%) blur(14px)", lg: "none" },
        borderBottom: { xs: "1px solid", lg: 0 },
        borderColor: { xs: "divider" },
      }}
    >
      <IconButton aria-label="Open navigation" edge="start" onClick={handleDrawerToggle} sx={{ display: { lg: "none" }, color: "secondary.main" }}>
        <MenuRoundedIcon />
      </IconButton>

      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography component="p" sx={{ fontWeight: 800, fontSize: { xs: "1.25rem", md: "2rem" }, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          Hello
        </Typography>
        <Typography component="p" noWrap sx={{ fontWeight: 700, fontSize: { xs: "0.9rem", md: "1.15rem" }, color: "text.secondary" }}>
          {displayName}
        </Typography>
      </Box>

      <Box
        component="form"
        role="search"
        onSubmit={search}
        sx={{
          display: { xs: "none", md: "flex" },
          alignItems: "center",
          gap: 1,
          height: 48,
          width: { md: 240, xl: 340 },
          px: 2,
          borderRadius: "16px",
          border: "1.5px solid",
          borderColor: (t) => alpha(t.palette.secondary.main, 0.5),
          bgcolor: "#fff",
          transition: "border-color .2s ease, box-shadow .2s ease",
          "&:focus-within": { borderColor: "secondary.main", boxShadow: (t) => `0 0 0 4px ${alpha(t.palette.secondary.main, 0.12)}` },
        }}
      >
        <SearchRoundedIcon sx={{ color: "secondary.main" }} />
        <InputBase
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search alumni"
          inputProps={{ "aria-label": "Search the alumni directory" }}
          sx={{ flexGrow: 1, fontSize: "0.92rem", "& input:focus-visible": { outline: "none" } }}
        />
      </Box>

      <Tooltip title="Search alumni">
        <IconButton component={RouterLink} to="/dashboard/batchmates" aria-label="Search alumni" sx={{ ...iconButtonSx, display: { xs: "inline-flex", md: "none" } }}>
          <SearchRoundedIcon />
        </IconButton>
      </Tooltip>

      {!isMember &&
        (
          <Button
            variant="contained"
            size="small"
            startIcon={<WorkspacePremiumRoundedIcon />}
            onClick={() => navigate("/dashboard/membership")}
            sx={{ display: { xs: "none", sm: "inline-flex" }, borderRadius: "14px", height: 40, px: 2, whiteSpace: "nowrap" }}
          >
            Become a member
          </Button>
        )}

      <Tooltip title="Website home">
        <IconButton onClick={() => navigate("/")} aria-label="Website home" sx={{ ...iconButtonSx, display: { xs: "none", sm: "inline-flex" } }}>
          <HomeRoundedIcon />
        </IconButton>
      </Tooltip>

      <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} aria-label="Account menu" sx={{ p: 0.5 }}>
        <UserAvatar
          name={displayName}
          src={photoURL}
          size={52}
          sx={{
            width: { xs: 40, md: 52 },
            height: { xs: 40, md: 52 },
            border: "3px solid #fff",
            boxShadow: (t) => `0 0 0 2px ${t.palette.primary.light}, 0 8px 18px rgba(13,53,40,0.18)`,
          }}
        />
      </IconButton>

      <Box component="img" src={LogoImg} alt="Bhavan's Alumni Association" sx={{ display: { xs: "none", md: "block" }, height: 56, width: "auto", ml: 1 }} />

      <Menu
        anchorEl={anchorEl}
        open={!!anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        PaperProps={{ sx: { minWidth: 240, mt: 1 } }}
      >
        <Box sx={{ px: 2, py: 1.5 }}>
          <Typography variant="subtitle2">{displayName}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap component="div">
            {currentUser?.email}
          </Typography>
          <Box sx={{ mt: 1, display: "flex", gap: 0.75 }}>
            {isMember && <Chip size="small" color="secondary" label="Alumni Member" />}
            {isAdmin && <Chip size="small" label={userRole} />}
          </Box>
        </Box>
        <Divider sx={{ my: 0.5 }} />
        <MenuItem onClick={() => go("/dashboard/userProfile")}>
          <ListItemIcon>
            <AccountCircleRoundedIcon fontSize="small" />
          </ListItemIcon>
          View profile
        </MenuItem>
        <MenuItem onClick={() => go("/dashboard/updateProfile")}>
          <ListItemIcon>
            <EditRoundedIcon fontSize="small" />
          </ListItemIcon>
          Edit profile
        </MenuItem>
        {hasPasswordProvider(currentUser) && (
          <MenuItem onClick={() => go("/dashboard/changePassword")}>
            <ListItemIcon>
              <LockResetRoundedIcon fontSize="small" />
            </ListItemIcon>
            Change password
          </MenuItem>
        )}
        <Divider sx={{ my: 0.5 }} />
        <MenuItem onClick={handleLogout}>
          <ListItemIcon>
            <LogoutRoundedIcon fontSize="small" />
          </ListItemIcon>
          Sign out
        </MenuItem>
      </Menu>
    </Box>
  );
};

export default Navbar;
