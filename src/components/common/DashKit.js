import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { keyframes } from "@mui/system";
import { alpha } from "@mui/material/styles";
import { Box, Button, ButtonBase, Card, Stack, Typography } from "@mui/material";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";

/**
 * Building blocks for the member dashboard: entrance animations, animated
 * numbers and progress, a gradient page hero, a sliding segmented control,
 * a live countdown and pointer-aware cards. No animation library is used;
 * `prefers-reduced-motion` is honoured globally in index.css and by `still()`.
 */

/* ------------------------------------------------------------------ motion */

export const fadeUp = keyframes`from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; }`;
export const popIn = keyframes`0% { opacity: 0; transform: scale(0.6); } 60% { opacity: 1; transform: scale(1.1); } 100% { opacity: 1; transform: scale(1); }`;
export const floatY = keyframes`0%, 100% { transform: translate3d(0, 0, 0); } 50% { transform: translate3d(0, -16px, 0); }`;
export const shimmer = keyframes`from { transform: translateX(-100%); } to { transform: translateX(100%); }`;
export const tick = keyframes`from { opacity: 0; transform: translateY(-40%); } to { opacity: 1; transform: none; }`;
export const burst = keyframes`0% { opacity: 0.7; transform: scale(0.4); } 100% { opacity: 0; transform: scale(2.4); }`;
export const drawStroke = keyframes`to { stroke-dashoffset: 0; }`;

const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";

/** True when numbers and bars should jump straight to their final value. */
const still = () =>
  process.env.NODE_ENV === "test" ||
  typeof window === "undefined" ||
  typeof window.requestAnimationFrame !== "function" ||
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** `sx` for a staggered entrance: `<Grid item sx={appear(i)}>`. */
export const appear = (index = 0, step = 60) => ({
  animation: `${fadeUp} 0.55s ${EASE} both`,
  animationDelay: `${Math.min(index, 12) * step}ms`,
});

export const Appear = ({ index = 0, sx, children, ...rest }) => (
  <Box sx={{ ...appear(index), ...sx }} {...rest}>
    {children}
  </Box>
);

/** Lift-on-hover, shared by every interactive card. */
export const hoverLift = {
  transition: `transform 0.3s ${EASE}, box-shadow 0.3s ${EASE}`,
  "&:hover": { transform: "translateY(-5px)", boxShadow: (t) => t.custom.shadows.md },
};

/** Becomes true the first time the element scrolls into view. */
export const useInView = () => {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setSeen(true);
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, seen];
};

/* ----------------------------------------------------------------- numbers */

/** Animates from the previous value to `value`. */
export const useCountUp = (value, duration = 900) => {
  const target = Number(value);
  const [shown, setShown] = useState(still() || !Number.isFinite(target) ? target : 0);
  const from = useRef(0);

  useEffect(() => {
    if (!Number.isFinite(target)) return undefined;
    if (still()) {
      from.current = target;
      setShown(target);
      return undefined;
    }
    const start = performance.now();
    const origin = from.current;
    let frame;
    const step = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = origin + (target - origin) * eased;
      from.current = next;
      setShown(next);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return shown;
};

const plain = (n) => Math.round(n).toLocaleString("en-IN");

/** A number that counts up when it first appears and whenever it changes. */
export const CountUp = ({ value, format = plain, duration }) => {
  const shown = useCountUp(value, duration);
  return Number.isFinite(Number(value)) ? format(shown) : value;
};

/* ---------------------------------------------------------------- progress */

/** Linear progress that grows from zero when it scrolls into view. */
export const AnimatedBar = ({ value = 0, height = 8, color = "secondary.main", track, label = "Progress", sx }) => {
  const [ref, seen] = useInView();
  const percent = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <Box
      ref={ref}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
      sx={{ height, borderRadius: 99, overflow: "hidden", bgcolor: track || ((t) => alpha(t.palette.secondary.main, 0.12)), ...sx }}
    >
      <Box
        sx={{
          position: "relative",
          overflow: "hidden",
          height: "100%",
          width: seen ? `${percent}%` : 0,
          borderRadius: 99,
          bgcolor: color,
          transition: `width 1.2s ${EASE}`,
          "&::after": {
            content: '""',
            position: "absolute",
            inset: 0,
            background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)",
            animation: `${shimmer} 2.4s ease-in-out infinite`,
          },
        }}
      />
    </Box>
  );
};

/** Circular progress with anything in the middle. */
export const ProgressRing = ({ value = 0, size = 132, thickness = 12, color = "#E8851F", track = "rgba(23,33,46,0.08)", label = "Progress", children }) => {
  const [ref, seen] = useInView();
  const percent = Math.max(0, Math.min(100, Number(value) || 0));
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <Box ref={ref} role="img" aria-label={`${label}: ${Math.round(percent)}%`} sx={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)", display: "block" }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={track} strokeWidth={thickness} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - (seen ? percent : 0) / 100)}
          style={{ transition: `stroke-dashoffset 1.3s ${EASE}` }}
        />
      </svg>
      <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>{children}</Box>
    </Box>
  );
};

/* -------------------------------------------------------------------- hero */

const HERO_TONES = { green: "green", sky: "sky", saffron: "saffron", ink: "ink" };

/**
 * Gradient banner that opens each dashboard page. `stats` are glass chips
 * (`{ label, value, format }`); numeric values count up.
 */
export const PageHero = ({ tone = "green", icon: Icon, eyebrow, title, subtitle, actions, stats, back, children, sx }) => (
  <Box
    sx={{
      position: "relative",
      overflow: "hidden",
      mb: 3,
      p: { xs: 3, md: 4 },
      borderRadius: (t) => t.custom.dash.radius,
      color: "#fff",
      background: (t) => t.custom.dash[HERO_TONES[tone] || "green"],
      boxShadow: (t) => t.custom.dash.cardShadow,
      animation: `${fadeUp} 0.55s ${EASE} both`,
      ...sx,
    }}
  >
    <Box
      aria-hidden
      sx={{
        position: "absolute",
        right: -70,
        top: -110,
        width: 320,
        height: 320,
        borderRadius: "50%",
        background: "radial-gradient(circle, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 70%)",
        animation: `${floatY} 9s ease-in-out infinite`,
        pointerEvents: "none",
      }}
    />
    <Box
      aria-hidden
      sx={{
        position: "absolute",
        left: "38%",
        bottom: -150,
        width: 260,
        height: 260,
        borderRadius: "50%",
        background: "radial-gradient(circle, rgba(246,176,98,0.3) 0%, rgba(246,176,98,0) 70%)",
        animation: `${floatY} 12s ease-in-out infinite reverse`,
        pointerEvents: "none",
      }}
    />
    <Box sx={{ position: "relative" }}>
      {back && (
        <Button
          size="small"
          startIcon={<ArrowBackRoundedIcon />}
          onClick={back.onClick}
          sx={{ mb: 1.5, ml: -1, color: "#fff", "&:hover": { bgcolor: "rgba(255,255,255,0.14)" } }}
        >
          {back.label}
        </Button>
      )}
      <Stack direction={{ xs: "column", md: "row" }} spacing={2.5} alignItems={{ md: "center" }} justifyContent="space-between">
        <Stack direction="row" spacing={2} useFlexGap alignItems="center" sx={{ minWidth: 0 }}>
          {Icon && (
            <Box
              sx={{
                display: { xs: "none", sm: "grid" },
                placeItems: "center",
                width: 64,
                height: 64,
                flexShrink: 0,
                borderRadius: "20px",
                bgcolor: "rgba(255,255,255,0.16)",
                boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.22)",
                animation: `${popIn} 0.6s ${EASE} 0.15s both`,
              }}
            >
              <Icon sx={{ fontSize: 32 }} />
            </Box>
          )}
          <Box sx={{ minWidth: 0 }}>
            {eyebrow && (
              <Typography variant="overline" component="p" sx={{ color: "rgba(255,255,255,0.82)" }}>
                {eyebrow}
              </Typography>
            )}
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: "1.6rem", md: "2.1rem" }, lineHeight: 1.15, letterSpacing: "-0.02em", overflowWrap: "anywhere" }}>
              {title}
            </Typography>
            {subtitle && <Typography sx={{ mt: 0.75, color: "rgba(255,255,255,0.88)", maxWidth: 620 }}>{subtitle}</Typography>}
          </Box>
        </Stack>
        {actions && (
          <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap" sx={{ flexShrink: 0 }}>
            {actions}
          </Stack>
        )}
      </Stack>

      {stats?.length > 0 && (
        <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap" sx={{ mt: 3 }}>
          {stats.map((s, i) => (
            <Box
              key={s.label}
              sx={{
                minWidth: 118,
                px: 2,
                py: 1.25,
                borderRadius: "18px",
                bgcolor: "rgba(255,255,255,0.14)",
                boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.18)",
                backdropFilter: "blur(6px)",
                ...appear(i + 2, 80),
              }}
            >
              <Typography sx={{ fontWeight: 800, fontSize: "1.45rem", lineHeight: 1.15 }}>
                <CountUp value={s.value} format={s.format} />
              </Typography>
              <Typography sx={{ fontSize: "0.8rem", color: "rgba(255,255,255,0.86)" }}>{s.label}</Typography>
            </Box>
          ))}
        </Stack>
      )}
      {children && <Box sx={{ mt: 3 }}>{children}</Box>}
    </Box>
  </Box>
);

/** White button for use on a hero. */
export const heroButtonSx = { bgcolor: "#fff", color: "secondary.dark", "&:hover": { bgcolor: "rgba(255,255,255,0.88)" } };

/* --------------------------------------------------------------- segmented */

/** Pill tabs with a thumb that slides to the selected option. */
export const Segmented = ({ value, onChange, options, ariaLabel, sx }) => {
  const refs = useRef({});
  const [thumb, setThumb] = useState(null);
  const signature = options.map((o) => `${o.value}:${o.label}:${o.count ?? ""}`).join("|");

  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[value];
      if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [value, signature]);

  return (
    <Box
      role="tablist"
      aria-label={ariaLabel}
      sx={{
        position: "relative",
        display: "inline-flex",
        maxWidth: "100%",
        p: 0.5,
        borderRadius: "16px",
        bgcolor: (t) => alpha(t.palette.secondary.main, 0.08),
        overflowX: "auto",
        scrollbarWidth: "none",
        "&::-webkit-scrollbar": { display: "none" },
        ...sx,
      }}
    >
      {thumb && (
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            top: 4,
            bottom: 4,
            left: thumb.left,
            width: thumb.width,
            borderRadius: "12px",
            bgcolor: "#fff",
            boxShadow: "0 4px 14px rgba(13,53,40,0.14)",
            transition: `left 0.35s ${EASE}, width 0.35s ${EASE}`,
          }}
        />
      )}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <ButtonBase
            key={o.value}
            ref={(el) => {
              refs.current[o.value] = el;
            }}
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(o.value)}
            sx={{
              position: "relative",
              zIndex: 1,
              gap: 1,
              px: { xs: 1.5, sm: 2 },
              height: 40,
              borderRadius: "12px",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
              fontWeight: 700,
              fontSize: "0.88rem",
              color: selected ? "secondary.dark" : "text.secondary",
              transition: "color 0.2s ease",
              "&:hover": { color: "secondary.dark" },
            }}
          >
            {o.label}
            {o.count != null && (
              <Box
                component="span"
                sx={{
                  minWidth: 22,
                  px: 0.75,
                  borderRadius: 99,
                  fontSize: "0.72rem",
                  lineHeight: "20px",
                  color: selected ? "#fff" : "text.secondary",
                  bgcolor: selected ? "primary.main" : "rgba(23,33,46,0.08)",
                  transition: "background-color 0.2s ease, color 0.2s ease",
                }}
              >
                {o.count}
              </Box>
            )}
          </ButtonBase>
        );
      })}
    </Box>
  );
};

/* --------------------------------------------------------------- countdown */

const parts = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [
    ["days", Math.floor(s / 86400)],
    ["hrs", Math.floor((s % 86400) / 3600)],
    ["min", Math.floor((s % 3600) / 60)],
    ["sec", s % 60],
  ];
};

/** Live days / hours / minutes / seconds until `to` (a Date). Renders nothing once it has passed. */
export const Countdown = ({ to, light = false, size = "medium" }) => {
  const target = to instanceof Date ? to.getTime() : NaN;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!Number.isFinite(target)) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [target]);

  if (!Number.isFinite(target) || target <= now) return null;
  const small = size === "small";

  return (
    <Stack direction="row" spacing={small ? 0.75 : 1.25} role="timer" aria-label={`Starts ${to.toLocaleString("en-IN")}`}>
      {parts(target - now).map(([unit, n]) => (
        <Box
          key={unit}
          sx={{
            minWidth: small ? 46 : 62,
            py: small ? 0.75 : 1.1,
            textAlign: "center",
            borderRadius: small ? "12px" : "16px",
            bgcolor: light ? "rgba(255,255,255,0.16)" : (t) => alpha(t.palette.secondary.main, 0.08),
            boxShadow: light ? "inset 0 0 0 1px rgba(255,255,255,0.2)" : "none",
            color: light ? "#fff" : "text.primary",
            overflow: "hidden",
          }}
        >
          <Typography key={n} sx={{ fontWeight: 800, fontSize: small ? "1.05rem" : "1.5rem", lineHeight: 1.1, fontVariantNumeric: "tabular-nums", animation: `${tick} 0.35s ${EASE}` }}>
            {String(n).padStart(2, "0")}
          </Typography>
          <Typography sx={{ fontSize: "0.62rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", opacity: 0.75 }}>{unit}</Typography>
        </Box>
      ))}
    </Stack>
  );
};

/* ------------------------------------------------------------------- cards */

/** Card with a soft highlight that follows the pointer. */
export const SpotlightCard = React.forwardRef(({ sx, children, onMouseMove, ...rest }, ref) => (
  <Card
    ref={ref}
    onMouseMove={(e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
      onMouseMove && onMouseMove(e);
    }}
    sx={{
      position: "relative",
      ...hoverLift,
      "&::after": {
        content: '""',
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity: 0,
        transition: "opacity 0.3s ease",
        background: "radial-gradient(260px circle at var(--mx, 50%) var(--my, 50%), rgba(232,133,31,0.14), transparent 70%)",
      },
      "&:hover::after": { opacity: 1 },
      ...sx,
    }}
    {...rest}
  >
    {children}
  </Card>
));

const BADGE_TONES = {
  saffron: ["rgba(232,133,31,0.12)", "primary.main"],
  green: ["rgba(31,91,63,0.1)", "secondary.main"],
  sky: ["rgba(43,166,222,0.14)", "#157FB6"],
};

/** Tinted rounded square holding an icon. */
export const IconBadge = ({ icon: Icon, tone = "saffron", size = 44, sx }) => {
  const [bg, fg] = BADGE_TONES[tone] || BADGE_TONES.saffron;
  return (
    <Box sx={{ display: "grid", placeItems: "center", width: size, height: size, flexShrink: 0, borderRadius: `${Math.round(size * 0.32)}px`, bgcolor: bg, color: fg, ...sx }}>
      <Icon sx={{ fontSize: size * 0.52 }} />
    </Box>
  );
};

/** Icon, animated figure and label. */
export const StatTile = ({ icon, tone, label, value, format, sx }) => (
  <Stack direction="row" spacing={1.5} alignItems="center" sx={{ p: 1.75, borderRadius: "18px", bgcolor: "rgba(255,255,255,0.7)", boxShadow: (t) => t.custom.dash.softShadow, ...sx }}>
    <IconBadge icon={icon} tone={tone} />
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontWeight: 800, fontSize: "1.3rem", lineHeight: 1.15 }}>
        <CountUp value={value} format={format} />
      </Typography>
      <Typography variant="body2" color="text.secondary" noWrap>
        {label}
      </Typography>
    </Box>
  </Stack>
);

/** Section heading with an icon badge. */
export const SectionTitle = ({ icon, tone, children, action, sx }) => (
  <Stack direction="row" spacing={1.5} alignItems="center" justifyContent="space-between" sx={{ mb: 2, ...sx }}>
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
      {icon && <IconBadge icon={icon} tone={tone} size={38} />}
      <Typography variant="h6" component="h2">
        {children}
      </Typography>
    </Stack>
    {action}
  </Stack>
);
