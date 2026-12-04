import React, { useState } from "react";
import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";
import { Box, Drawer, IconButton, List, ListItemButton, Tooltip, Typography, useMediaQuery, useTheme } from "@mui/material";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import GridViewRoundedIcon from "@mui/icons-material/GridViewRounded";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import VolunteerActivismRoundedIcon from "@mui/icons-material/VolunteerActivismRounded";
import Groups2RoundedIcon from "@mui/icons-material/Groups2Rounded";
import DynamicFeedRoundedIcon from "@mui/icons-material/DynamicFeedRounded";
import AccountCircleRoundedIcon from "@mui/icons-material/AccountCircleRounded";
import WorkspacePremiumRoundedIcon from "@mui/icons-material/WorkspacePremiumRounded";
import AdminPanelSettingsRoundedIcon from "@mui/icons-material/AdminPanelSettingsRounded";
import WebRoundedIcon from "@mui/icons-material/WebRounded";
import ManageAccountsRoundedIcon from "@mui/icons-material/ManageAccountsRounded";
import EditCalendarRoundedIcon from "@mui/icons-material/EditCalendarRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import PriceChangeRoundedIcon from "@mui/icons-material/PriceChangeRounded";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import { useAuth } from "../../../../contexts/AuthContext";
import { logout } from "../../../../firebase/auth";

/** Icon-only rail and its expanded width (desktop); the mobile drawer is always expanded. */
export const RAIL_WIDTH = 96;
export const DRAWER_WIDTH = 264;
const STORAGE_KEY = "baaSidebarExpanded";

const MAIN = [
  { text: "Home", icon: GridViewRoundedIcon, link: "/dashboard", exact: true },
  { text: "Events", icon: EventRoundedIcon, link: "/dashboard/addEvents", also: ["/dashboard/event"] },
  { text: "Initiatives", icon: VolunteerActivismRoundedIcon, link: "/dashboard/addInitiatives" },
  { text: "Batchmates", icon: Groups2RoundedIcon, link: "/dashboard/batchmates" },
  { text: "Following feed", icon: DynamicFeedRoundedIcon, link: "/dashboard/followingPost" },
  { text: "My profile", icon: AccountCircleRoundedIcon, link: "/dashboard/userProfile", exact: true },
  { text: "Membership", icon: WorkspacePremiumRoundedIcon, link: "/dashboard/membership" },
];

const ADMIN = [
  { text: "Admin panel", icon: AdminPanelSettingsRoundedIcon, link: "/dashboard/admin", exact: true },
  { text: "Manage events", icon: EditCalendarRoundedIcon, link: "/dashboard/admin?tab=events", tab: "events" },
  { text: "Website content", icon: WebRoundedIcon, link: "/dashboard/admin?tab=content", tab: "content" },
  { text: "Membership fee", icon: PriceChangeRoundedIcon, link: "/dashboard/admin?tab=membership", tab: "membership" },
  { text: "LM register", icon: BadgeRoundedIcon, link: "/dashboard/admin?tab=lm-register", tab: "lm-register" },
  { text: "Users", icon: ManageAccountsRoundedIcon, link: "/dashboard/admin?tab=users", tab: "users" },
];

const NavItem = ({ item, active = false, onClick, wide }) => {
  const Icon = item.icon;
  const linkProps = item.link ? { component: RouterLink, to: item.link } : {};
  const button = (
    <ListItemButton
      {...linkProps}
      onClick={onClick}
      selected={active}
      aria-label={item.text}
      aria-current={active ? "page" : undefined}
      sx={{
        mb: 0.5,
        mx: wide ? 0 : "auto",
        width: wide ? "100%" : 52,
        height: 50,
        px: wide ? 1.75 : 0,
        justifyContent: wide ? "flex-start" : "center",
        borderRadius: "16px",
        color: "rgba(255,255,255,0.76)",
        transition: "background-color .2s ease, color .2s ease, box-shadow .2s ease",
        "&:hover": { bgcolor: "rgba(255,255,255,0.1)", color: "#fff" },
        "&.Mui-selected, &.Mui-selected:hover": {
          bgcolor: "rgba(255,255,255,0.18)",
          color: "#fff",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.16), 0 10px 22px rgba(5, 28, 20, 0.3)",
        },
      }}
    >
      <Icon sx={{ fontSize: 25, flexShrink: 0, color: active ? "primary.light" : "inherit" }} />
      {wide && (
        <Typography noWrap sx={{ ml: 1.75, fontWeight: active ? 700 : 600, fontSize: "0.93rem" }}>
          {item.text}
        </Typography>
      )}
    </ListItemButton>
  );
  return wide ? (
    button
  ) : (
    <Tooltip title={item.text} placement="right" arrow>
      {button}
    </Tooltip>
  );
};

const Separator = ({ wide, label }) =>
  wide && label ? (
    <Typography variant="overline" sx={{ display: "block", px: 1.75, pt: 2, pb: 0.75, color: "rgba(255,255,255,0.5)", fontSize: "0.66rem" }}>
      {label}
    </Typography>
  ) : (
    <Box sx={{ height: "1px", bgcolor: "rgba(255,255,255,0.16)", mx: wide ? 1.75 : 3, my: 1.75 }} />
  );

const Sidebar = ({ drawerOpen, handleDrawerToggle }) => {
  const theme = useTheme();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down("lg"));
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin } = useAuth();
  const [expanded, setExpanded] = useState(() => localStorage.getItem(STORAGE_KEY) === "1");

  const toggleExpanded = () =>
    setExpanded((value) => {
      localStorage.setItem(STORAGE_KEY, value ? "0" : "1");
      return !value;
    });

  const wide = isSmallScreen || expanded;
  const close = isSmallScreen ? handleDrawerToggle : undefined;
  const tab = new URLSearchParams(location.search).get("tab");

  const isActive = (item) => {
    const path = location.pathname.replace(/\/$/, "");
    if (item.tab) return path === "/dashboard/admin" && tab === item.tab;
    if (item.link === "/dashboard/admin") return path === "/dashboard/admin" && !ADMIN.some((a) => a.tab === tab);
    if (item.exact) return path === item.link;
    return [item.link, ...(item.also || [])].some((p) => path.startsWith(p));
  };

  const handleLogout = async () => {
    await logout();
    localStorage.removeItem("loginInfo");
    navigate("/login");
  };

  const content = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", color: "#fff" }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: wide ? "flex-start" : "center", gap: 1, px: wide ? 1.75 : 0, height: 96, flexShrink: 0 }}>
        <Tooltip title={isSmallScreen ? "Close menu" : expanded ? "Collapse menu" : "Expand menu"} placement="right">
          <IconButton
            onClick={isSmallScreen ? handleDrawerToggle : toggleExpanded}
            aria-label={isSmallScreen ? "Close menu" : expanded ? "Collapse menu" : "Expand menu"}
            aria-expanded={isSmallScreen ? undefined : expanded}
            sx={{ width: 52, height: 52, borderRadius: "16px", color: "#fff", "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}
          >
            <MenuRoundedIcon sx={{ fontSize: 30 }} />
          </IconButton>
        </Tooltip>
        {wide && (
          <Box sx={{ minWidth: 0 }}>
            <Typography noWrap sx={{ fontFamily: (t) => t.custom.tokens.fontDisplay, fontWeight: 600, fontSize: "1.08rem", lineHeight: 1.15 }}>
              Bhavan's Alumni
            </Typography>
            <Typography sx={{ fontSize: "0.62rem", letterSpacing: "0.16em", fontWeight: 700, color: "primary.light" }}>MEMBER PORTAL</Typography>
          </Box>
        )}
      </Box>

      <Box sx={{ flexGrow: 1, overflowY: "auto", overflowX: "hidden", px: wide ? 1.5 : 0, pb: 1, scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
        <List disablePadding>
          {MAIN.map((item) => (
            <NavItem key={item.text} item={item} active={isActive(item)} onClick={close} wide={wide} />
          ))}
        </List>

        {isAdmin && (
          <>
            <Separator wide={wide} label="Administration" />
            <List disablePadding>
              {ADMIN.map((item) => (
                <NavItem key={item.text} item={item} active={isActive(item)} onClick={close} wide={wide} />
              ))}
            </List>
          </>
        )}
      </Box>

      <Box sx={{ flexShrink: 0, px: wide ? 1.5 : 0, pb: 2 }}>
        <Separator wide={wide} />
        <List disablePadding>
          <NavItem item={{ text: "Visit website", icon: OpenInNewRoundedIcon, link: "/" }} onClick={close} wide={wide} />
          <NavItem item={{ text: "Sign out", icon: LogoutRoundedIcon }} onClick={handleLogout} wide={wide} />
        </List>
      </Box>
    </Box>
  );

  if (isSmallScreen) {
    return (
      <Drawer
        component="nav"
        variant="temporary"
        open={drawerOpen}
        onClose={handleDrawerToggle}
        ModalProps={{ keepMounted: true }}
        PaperProps={{ sx: { width: DRAWER_WIDTH, boxSizing: "border-box", border: 0, background: (t) => t.custom.dash.rail } }}
      >
        {content}
      </Drawer>
    );
  }

  return (
    <Box
      component="nav"
      sx={{
        width: expanded ? DRAWER_WIDTH : RAIL_WIDTH,
        flexShrink: 0,
        borderRadius: "32px 0 0 32px",
        background: (t) => t.custom.dash.rail,
        transition: "width .25s ease",
      }}
    >
      {/* The rail runs the full height of the shell; its contents stay in view while the page scrolls. */}
      <Box sx={{ position: "sticky", top: 20, height: "calc(100vh - 40px)" }}>{content}</Box>
    </Box>
  );
};

export default Sidebar;
