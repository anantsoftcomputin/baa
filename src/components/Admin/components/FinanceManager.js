import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import {
  loadFinance,
  saveFinanceIssuer,
  issueInvoice,
  voidInvoice,
  reconcilePayment,
} from "../../../firebase/finance";
import { downloadCsv, financeRows, printInvoice } from "../../../utils/finance";
import { formatCurrency, formatDate, toDate } from "../../../utils/format";

const dateKey = (value) => {
  const date = toDate(value);
  if (!date) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
};
const EMPTY = {
  users: [],
  payments: [],
  paymentOrders: [],
  invoices: [],
  eventRegistrations: [],
};

export default function FinanceManager() {
  const [data, setData] = useState(EMPTY);
  const [issuer, setIssuer] = useState({
    name: "",
    address: "",
    email: "",
    phone: "",
  });
  const [tab, setTab] = useState("payments");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [purpose, setPurpose] = useState("all");
  const [environment, setEnvironment] = useState("production");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(null);
  const [voiding, setVoiding] = useState(null);
  const [reason, setReason] = useState("");
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const result = await loadFinance();
      setData(result);
      setIssuer(result.issuer);
    } catch (e) {
      setError(e.message || "Couldn't load finance records.");
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(
    () => setPage(0),
    [tab, search, status, purpose, environment, from, to],
  );
  const users = useMemo(
    () => new Map(data.users.map((u) => [u.id, u])),
    [data.users],
  );
  const invoices = useMemo(
    () => new Map(data.invoices.map((i) => [i.paymentId, i])),
    [data.invoices],
  );
  const ledger = useMemo(() => financeRows(data), [data]);
  const matches = (row) => {
    const member = users.get(row.userId) || {};
    const day = dateKey(row.createdAt);
    return (
      (!search ||
        [
          member.username,
          member.email,
          member.membership_number,
          row.paymentId,
          row.orderId,
          row.number,
          row.billing?.username,
          row.billing?.email,
        ].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(search.toLowerCase()),
        )) &&
      (purpose === "all" || row.purpose === purpose) &&
      (environment === "all" ||
        (row.environment || "production") === environment) &&
      (!from || (day && day >= from)) &&
      (!to || (day && day <= to))
    );
  };
  const filtered = ledger.filter(
    (r) => matches(r) && (status === "all" || r.status === status),
  );
  const invoiceRows = data.invoices.filter(
    (i) => matches(i) && (status === "all" || i.status === status),
  );
  const memberRows = data.users.filter(
    (u) =>
      !search ||
      [
        u.username,
        u.email,
        u.membership_number,
        u.phone_number,
        u.batchyear,
      ].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
  );
  const offline = data.eventRegistrations.filter(
    (r) =>
      Number(r.offline_amount_paid) > 0 && matches({ ...r, purpose: "event" }),
  );
  const rows =
    tab === "members"
      ? memberRows
      : tab === "invoices"
        ? invoiceRows
        : tab === "offline"
          ? offline
          : filtered;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / 25) - 1));
  const captured = filtered
    .filter((r) => r.status === "paid" && r.environment !== "test")
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const pending = filtered
    .filter(
      (r) =>
        ["created", "pending"].includes(r.status) && r.environment !== "test",
    )
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const act = async (action, message) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await load();
      setNotice(message);
    } catch (e) {
      setError(e.message || "The action could not be completed.");
    } finally {
      setBusy(false);
    }
  };
  const exportRows = () => {
    let output;
    if (tab === "members")
      output = [
        [
          "Name",
          "LM number",
          "Batch",
          "Email",
          "Phone",
          "Address",
          "Membership",
          "Online payments received",
        ],
        ...rows.map((u) => [
          u.username,
          u.membership_number,
          u.batchyear,
          u.email,
          u.phone_number,
          u.street_address,
          u.is_member ? "Member" : "Not active",
          ledger
            .filter(
              (r) =>
                r.userId === u.id &&
                r.status === "paid" &&
                r.environment !== "test",
            )
            .reduce((sum, r) => sum + Number(r.amount || 0), 0),
        ]),
      ];
    else if (tab === "invoices")
      output = [
        [
          "Invoice",
          "Status",
          "Issued",
          "Member",
          "LM number",
          "Payment",
          "Amount",
          "Void reason",
        ],
        ...rows.map((i) => [
          i.number,
          i.status,
          formatDate(i.createdAt),
          i.billing?.username,
          i.membershipNumber,
          i.paymentId,
          i.amount,
          i.voidReason,
        ]),
      ];
    else if (tab === "offline")
      output = [
        [
          "Member",
          "LM number",
          "Event",
          "Recorded offline amount",
          "Total fee",
          "Outstanding",
          "Payment status",
        ],
        ...rows.map((r) => [
          users.get(r.userId)?.username,
          users.get(r.userId)?.membership_number,
          r.eventId,
          r.offline_amount_paid,
          r.total_amount,
          Math.max(0, Number(r.total_amount || 0) - Number(r.amount_paid || 0)),
          r.payment_status,
        ]),
      ];
    else
      output = [
        [
          "Date",
          "Member",
          "LM number",
          "Email",
          "Purpose",
          "Status",
          "Environment",
          "Amount",
          "Order",
          "Payment",
          "Invoice",
        ],
        ...rows.map((r) => [
          formatDate(r.createdAt),
          users.get(r.userId)?.username || r.billing?.username,
          users.get(r.userId)?.membership_number,
          users.get(r.userId)?.email || r.billing?.email,
          r.purpose,
          r.status,
          r.environment || "production",
          r.amount,
          r.orderId,
          r.paymentId,
          invoices.get(r.paymentId)?.number,
        ]),
      ];
    downloadCsv(`baa-finance-${tab}.csv`, output);
  };
  return (
    <Stack spacing={3}>
      <Stack
        direction="row"
        justifyContent="space-between"
        flexWrap="wrap"
        gap={1}
      >
        <Box>
          <Typography variant="h5">Finance</Typography>
          <Typography color="text.secondary">
            Members, payments and numbered payment invoices.
          </Typography>
        </Box>
        <Button onClick={load} disabled={busy}>
          Refresh records
        </Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}
      <Grid container spacing={2}>
        {[
          ["Online received", formatCurrency(captured)],
          ["Awaiting confirmation", formatCurrency(pending)],
          ["Lifetime members", data.users.filter((u) => u.is_member).length],
        ].map(([label, value]) => (
          <Grid item xs={12} sm={4} key={label}>
            <Box
              sx={{
                p: 2,
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
              }}
            >
              <Typography variant="body2" color="text.secondary">
                {label}
              </Typography>
              <Typography variant="h5">{value}</Typography>
            </Box>
          </Grid>
        ))}
      </Grid>
      <Typography variant="caption" color="text.secondary">
        Payment totals follow the payment filters and exclude test payments.
        Unconfirmed orders are not confirmed receivables. Member count includes
        all active profiles.
      </Typography>
      <Tabs
        value={tab}
        onChange={(_, value) => {
          setTab(value);
          setStatus("all");
          setPurpose("all");
          setEnvironment("production");
        }}
        variant="scrollable"
        allowScrollButtonsMobile
      >
        {[
          ["payments", "Payments"],
          ["members", "Members"],
          ["offline", "Offline event payments"],
          ["invoices", "Invoices"],
          ["settings", "Invoice settings"],
        ].map(([value, label]) => (
          <Tab key={value} value={value} label={label} />
        ))}
      </Tabs>
      {tab === "settings" ? (
        <Stack
          component="form"
          spacing={2}
          onSubmit={(e) => {
            e.preventDefault();
            act(() => saveFinanceIssuer(issuer), "Invoice settings saved.");
          }}
        >
          <Alert severity="info">
            These details are copied onto new payment invoices. Existing
            invoices retain their original details. GST tax calculation is not
            configured.
          </Alert>
          {[
            ["name", "Organisation name"],
            ["address", "Organisation billing address"],
            ["email", "Contact email"],
            ["phone", "Contact phone"],
          ].map(([key, label]) => (
            <TextField
              key={key}
              label={label}
              required={key === "name" || key === "address"}
              value={issuer[key] || ""}
              onChange={(e) => setIssuer({ ...issuer, [key]: e.target.value })}
              multiline={key === "address"}
            />
          ))}
          <Button type="submit" variant="contained" disabled={busy}>
            Save invoice settings
          </Button>
        </Stack>
      ) : (
        <>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            gap={1}
            flexWrap="wrap"
          >
            <TextField
              size="small"
              label="Search member, LM, payment or invoice"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              sx={{ minWidth: 230, flex: 1 }}
            />
            {tab !== "members" && (
              <>
                {(tab === "payments" || tab === "invoices") && (
                  <TextField
                    select
                    size="small"
                    label="Status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    sx={{ minWidth: 140 }}
                  >
                    {(tab === "invoices"
                      ? ["all", "issued", "void"]
                      : [
                          "all",
                          "paid",
                          "created",
                          "pending",
                          "failed",
                          "test_paid",
                          "test_completed",
                        ]
                    ).map((s) => (
                      <MenuItem key={s} value={s}>
                        {s}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
                {tab === "payments" && (
                  <>
                    <TextField
                      select
                      size="small"
                      label="Purpose"
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      sx={{ minWidth: 140 }}
                    >
                      {["all", "membership", "event", "initiative"].map((s) => (
                        <MenuItem key={s} value={s}>
                          {s}
                        </MenuItem>
                      ))}
                    </TextField>
                    <TextField
                      select
                      size="small"
                      label="Environment"
                      value={environment}
                      onChange={(e) => setEnvironment(e.target.value)}
                      sx={{ minWidth: 140 }}
                    >
                      {["production", "test", "all"].map((s) => (
                        <MenuItem key={s} value={s}>
                          {s}
                        </MenuItem>
                      ))}
                    </TextField>
                  </>
                )}
                <TextField
                  size="small"
                  type="date"
                  label="From (IST)"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
                <TextField
                  size="small"
                  type="date"
                  label="To (IST)"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
              </>
            )}
            <Button onClick={exportRows} disabled={busy || !rows.length}>
              Export CSV
            </Button>
            <Button
              onClick={() => {
                setSearch("");
                setStatus("all");
                setPurpose("all");
                setEnvironment("production");
                setFrom("");
                setTo("");
              }}
            >
              Clear filters
            </Button>
          </Stack>
          {tab === "offline" && (
            <Alert severity="info">
              Recorded offline credits from linked event registrations.
              Unclaimed legacy members remain in the LM register. These credits
              are separate from online receipts.
            </Alert>
          )}
          {busy && <Typography role="status">Loading…</Typography>}
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {(tab === "members"
                    ? [
                        "Member / LM",
                        "Batch",
                        "Contact / address",
                        "Membership",
                        "Online received",
                      ]
                    : tab === "invoices"
                      ? ["Invoice", "Member", "Amount", "Status", "Actions"]
                      : tab === "offline"
                        ? [
                            "Member",
                            "Event",
                            "Offline received",
                            "Outstanding",
                            "Status",
                          ]
                        : [
                            "Date / order",
                            "Member / LM",
                            "Purpose",
                            "Amount",
                            "Status",
                            "Actions",
                          ]
                  ).map((label) => (
                    <TableCell key={label}>{label}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.slice(currentPage * 25, currentPage * 25 + 25).map((row) => {
                  const member =
                    tab === "members" ? row : users.get(row.userId) || {};
                  const invoice = invoices.get(row.paymentId);
                  return (
                    <TableRow key={row.id}>
                      {tab === "members" ? (
                        <>
                          <TableCell>
                            {row.username}
                            <Typography variant="caption" display="block">
                              {row.membership_number || "No LM number"}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            {row.batchyear || row.school_graduation_year || "—"}
                          </TableCell>
                          <TableCell>
                            {row.email}
                            <br />
                            {row.phone_number}
                            <Typography variant="caption" display="block">
                              {row.street_address || "Address missing"}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={row.is_member ? "Active" : "Not active"}
                            />
                          </TableCell>
                          <TableCell>
                            {formatCurrency(
                              ledger
                                .filter(
                                  (r) =>
                                    r.userId === row.id &&
                                    r.status === "paid" &&
                                    r.environment !== "test",
                                )
                                .reduce(
                                  (sum, r) => sum + Number(r.amount || 0),
                                  0,
                                ),
                            )}
                          </TableCell>
                        </>
                      ) : tab === "invoices" ? (
                        <>
                          <TableCell>
                            {row.number}
                            <Typography variant="caption" display="block">
                              {formatDate(row.createdAt)}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            {row.billing?.username}
                            <br />
                            {row.membershipNumber}
                          </TableCell>
                          <TableCell>{formatCurrency(row.amount)}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={row.status}
                              color={
                                row.status === "void" ? "default" : "success"
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <Button
                              onClick={() => setSelected({ invoice: row })}
                            >
                              View
                            </Button>
                            <Button onClick={() => printInvoice(row)}>
                              Print / PDF
                            </Button>
                            {row.status !== "void" && (
                              <Button
                                color="error"
                                disabled={busy}
                                onClick={() => {
                                  setVoiding(row);
                                  setReason("");
                                }}
                              >
                                Void
                              </Button>
                            )}
                          </TableCell>
                        </>
                      ) : tab === "offline" ? (
                        <>
                          <TableCell>
                            {member.username || row.userId}
                            <br />
                            {member.membership_number}
                          </TableCell>
                          <TableCell>{row.eventId}</TableCell>
                          <TableCell>
                            {formatCurrency(row.offline_amount_paid)}
                          </TableCell>
                          <TableCell>
                            {formatCurrency(
                              Math.max(
                                0,
                                Number(row.total_amount || 0) -
                                  Number(row.amount_paid || 0),
                              ),
                            )}
                          </TableCell>
                          <TableCell>{row.payment_status}</TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell>
                            {formatDate(row.createdAt)}
                            <Typography
                              variant="caption"
                              display="block"
                              sx={{ overflowWrap: "anywhere" }}
                            >
                              {row.orderId || row.paymentId}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            {member.username ||
                              row.billing?.username ||
                              row.userId}
                            <br />
                            {member.membership_number}
                          </TableCell>
                          <TableCell>{row.purpose}</TableCell>
                          <TableCell>
                            {formatCurrency(row.amount)}
                            {row.environment === "test" && (
                              <Typography variant="caption" display="block">
                                TEST
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={row.status}
                              color={
                                row.status === "paid"
                                  ? "success"
                                  : row.status === "failed"
                                    ? "error"
                                    : "default"
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <Button
                              onClick={() => setSelected({ payment: row })}
                            >
                              Details
                            </Button>
                            {invoice ? (
                              <Button onClick={() => setSelected({ invoice })}>
                                {invoice.number}
                              </Button>
                            ) : (
                              row.status === "paid" &&
                              row.paymentId &&
                              row.environment !== "test" && (
                                <Button
                                  disabled={busy}
                                  onClick={() =>
                                    act(
                                      () => issueInvoice(row.paymentId),
                                      "Invoice issued.",
                                    )
                                  }
                                >
                                  Issue invoice
                                </Button>
                              )
                            )}
                            {row.orderId &&
                              !["paid", "test_paid"].includes(row.status) && (
                                <Button
                                  disabled={busy}
                                  onClick={() =>
                                    act(
                                      () => reconcilePayment(row.orderId),
                                      "Gateway status refreshed.",
                                    )
                                  }
                                >
                                  Check gateway
                                </Button>
                              )}
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  );
                })}
                {!rows.length && (
                  <TableRow>
                    <TableCell colSpan={6}>
                      {busy
                        ? "Loading records…"
                        : "No records match these filters."}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={rows.length}
            page={currentPage}
            onPageChange={(_, value) => setPage(value)}
            rowsPerPage={25}
            rowsPerPageOptions={[25]}
          />
        </>
      )}
      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>
          {selected?.invoice?.number || "Payment details"}
        </DialogTitle>
        <DialogContent dividers>
          {selected &&
            (() => {
              const item = selected.invoice || selected.payment;
              const billing = item.billing || users.get(item.userId) || {};
              return (
                <Stack spacing={1}>
                  <Typography variant="h6">{billing.username}</Typography>
                  <Typography>
                    {billing.email} · {billing.phone_number}
                  </Typography>
                  <Typography sx={{ whiteSpace: "pre-line" }}>
                    {billing.street_address}
                  </Typography>
                  <Typography>
                    Batch: {billing.batchyear} · LM:{" "}
                    {item.membershipNumber ||
                      users.get(item.userId)?.membership_number ||
                      "—"}
                  </Typography>
                  <Typography>
                    Purpose: {item.purpose} · Status: {item.status}
                  </Typography>
                  <Typography>
                    Amount: {formatCurrency(item.amount)} · Date:{" "}
                    {formatDate(item.createdAt)}
                  </Typography>
                  <Typography sx={{ overflowWrap: "anywhere" }}>
                    Order: {item.orderId}
                    <br />
                    Payment: {item.paymentId}
                  </Typography>
                  {item.issuer && (
                    <>
                      <Typography>Issued by: {item.issuer.name}</Typography>
                      <Typography sx={{ whiteSpace: "pre-line" }}>
                        {item.issuer.address}
                      </Typography>
                    </>
                  )}
                  {item.status === "void" && (
                    <Alert severity="warning">
                      Voided: {item.voidReason}. This does not refund or change
                      the recorded payment.
                    </Alert>
                  )}
                </Stack>
              );
            })()}
        </DialogContent>
        <DialogActions>
          {selected?.invoice && (
            <Button onClick={() => printInvoice(selected.invoice)}>
              Print / Save PDF
            </Button>
          )}
          <Button onClick={() => setSelected(null)}>Close</Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={!!voiding}
        onClose={() => !busy && setVoiding(null)}
        fullWidth
      >
        <DialogTitle>Void {voiding?.number}</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>
            The invoice remains in the audit record. Voiding does not refund the
            payment.
          </Alert>
          <TextField
            fullWidth
            autoFocus
            label="Reason for voiding"
            multiline
            minRows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setVoiding(null)}>
            Cancel
          </Button>
          <Button
            color="error"
            disabled={busy || reason.trim().length < 5}
            onClick={() =>
              act(async () => {
                await voidInvoice(voiding.id, reason);
                setVoiding(null);
              }, "Invoice voided.")
            }
          >
            Void invoice
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
