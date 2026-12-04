import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useFormik } from "formik";
import * as Yup from "yup";
import { toast } from "react-toastify";
import { Alert, Box, Button, Card, IconButton, InputAdornment, Stack, TextField, Typography } from "@mui/material";
import { Visibility, VisibilityOff } from "@mui/icons-material";
import LockResetRoundedIcon from "@mui/icons-material/LockResetRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import { PageHero, appear } from "../../../common/DashKit";
import { useAuth } from "../../../../contexts/AuthContext";
import { changePassword, hasPasswordProvider } from "../../../../firebase/auth";

const RULES = [
  ["At least 8 characters", (p) => p.length >= 8],
  ["Upper and lower case letters", (p) => /[a-z]/.test(p) && /[A-Z]/.test(p)],
  ["A number", (p) => /\d/.test(p)],
  ["A symbol", (p) => /[^A-Za-z0-9]/.test(p)],
];
const STRENGTH = [
  ["Too short", "#C8412E"],
  ["Weak", "#C8412E"],
  ["Fair", "#D99A1E"],
  ["Good", "#7CB342"],
  ["Strong", "#1F5B3F"],
];

/** Live strength bar and checklist. Only the 8-character rule is enforced. */
const PasswordStrength = ({ password }) => {
  const passed = RULES.map(([, test]) => test(password));
  const score = password ? passed.filter(Boolean).length : 0;
  const [label, color] = STRENGTH[score];
  return (
    <Box aria-live="polite">
      <Stack direction="row" spacing={0.75} sx={{ mb: 1 }}>
        {[1, 2, 3, 4].map((n) => (
          <Box key={n} sx={{ flex: 1, height: 6, borderRadius: 99, bgcolor: "rgba(23,33,46,0.08)", overflow: "hidden" }}>
            <Box sx={{ height: "100%", width: score >= n ? "100%" : 0, bgcolor: color, borderRadius: 99, transition: "width .35s ease, background-color .35s ease" }} />
          </Box>
        ))}
      </Stack>
      <Typography variant="caption" sx={{ fontWeight: 700, color: password ? color : "text.secondary" }}>
        {password ? `Password strength: ${label}` : "Start typing to check strength"}
      </Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 0.5, mt: 1 }}>
        {RULES.map(([text], i) => (
          <Stack key={text} direction="row" spacing={0.75} alignItems="center" sx={{ color: passed[i] ? "secondary.main" : "text.secondary", transition: "color .25s ease" }}>
            {passed[i] ? <CheckCircleRoundedIcon sx={{ fontSize: 16 }} /> : <RadioButtonUncheckedRoundedIcon sx={{ fontSize: 16 }} />}
            <Typography variant="caption">{text}</Typography>
          </Stack>
        ))}
      </Box>
    </Box>
  );
};

/** /dashboard/changePassword */
const ChangePassword = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  const formik = useFormik({
    initialValues: { old_password: "", new_password: "", confirm_password: "" },
    validationSchema: Yup.object({
      old_password: Yup.string().required("Enter your current password"),
      new_password: Yup.string()
        .min(8, "Use at least 8 characters")
        .notOneOf([Yup.ref("old_password")], "Choose a different password")
        .required("Enter a new password"),
      confirm_password: Yup.string()
        .oneOf([Yup.ref("new_password")], "Passwords must match")
        .required("Confirm your new password"),
    }),
    onSubmit: async (values) => {
      setLoading(true);
      const result = await changePassword(values.old_password, values.new_password);
      setLoading(false);
      if (result.success) {
        toast.success(result.message);
        navigate("/dashboard/userProfile");
      } else {
        toast.error(result.message);
      }
    },
  });

  const field = (name, label, autoComplete) => ({
    fullWidth: true,
    name,
    label,
    autoComplete,
    type: show ? "text" : "password",
    value: formik.values[name],
    onChange: formik.handleChange,
    onBlur: formik.handleBlur,
    error: formik.touched[name] && Boolean(formik.errors[name]),
    helperText: formik.touched[name] && formik.errors[name],
  });

  return (
    <Box sx={{ maxWidth: 620, mx: "auto" }}>
      <PageHero tone="ink" icon={LockResetRoundedIcon} eyebrow="Security" title="Change password" subtitle="Keep your account secure with a strong, unique password." />
      <Card sx={{ p: { xs: 3, md: 4 }, ...appear(1) }}>
        {!hasPasswordProvider(currentUser) ? (
          <Alert severity="info">
            You sign in with Google, so there's no BAA password to change. Manage your password in your Google account.
          </Alert>
        ) : (
          <Box component="form" noValidate onSubmit={formik.handleSubmit}>
            <Stack spacing={2.5}>
              <TextField
                {...field("old_password", "Current password", "current-password")}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={() => setShow((s) => !s)} edge="end" aria-label={show ? "Hide passwords" : "Show passwords"}>
                        {show ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
              <TextField {...field("new_password", "New password", "new-password")} />
              <PasswordStrength password={formik.values.new_password} />
              <TextField {...field("confirm_password", "Confirm new password", "new-password")} />
            </Stack>
            <Stack direction="row" spacing={1.5} justifyContent="flex-end" sx={{ mt: 3 }}>
              <Button color="inherit" onClick={() => navigate(-1)}>
                Cancel
              </Button>
              <Button type="submit" variant="contained" disabled={loading}>
                {loading ? "Updating…" : "Update password"}
              </Button>
            </Stack>
          </Box>
        )}
      </Card>
    </Box>
  );
};

export default ChangePassword;
