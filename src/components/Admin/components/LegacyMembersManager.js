import React, { useCallback, useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from "@mui/material";
import { DataGrid } from "@mui/x-data-grid";
import { db } from "../../../firebase/config";
import { updateLegacyMember } from "../../../firebase/membership";

export default function LegacyMembersManager() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const snapshot = await getDocs(collection(db, "legacyMembers"));
      setMembers(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => Number(a.id.slice(3)) - Number(b.id.slice(3))));
    } catch (err) {
      setError(err.code === "permission-denied" ? "Your account couldn't access the LM register. Sign out and sign back in with your admin account, then retry." : "Couldn't load the LM register. Check your connection and retry.");
    }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await updateLegacyMember({ membershipNumber: editing.id, name: editing.name, phone: editing.phone, batchyear: editing.batchyear });
      setEditing(null);
      await load();
    } catch (err) { setError(err.message || "Couldn't save this member."); }
    finally { setBusy(false); }
  };
  const filtered = members.filter((m) => [m.id, m.name, m.phone, m.batchyear].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <Box>
      <Typography variant="h5">Lifetime member register</Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 2 }}>Complete missing names and registered phone numbers to make LM accounts available for claiming. Claimed accounts cannot be reassigned here.</Typography>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 2 }}>
        <Chip label={`${members.length} members`} />
        <Chip label={`${members.filter((m) => m.claimedBy).length} claimed`} color="secondary" />
        <Chip label={`${members.filter((m) => !m.claimedBy && m.claimEnabled).length} ready to claim`} />
        <Chip label={`${members.filter((m) => !m.claimedBy && !m.claimEnabled).length} need details`} color="warning" />
      </Stack>
      {error && !editing && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" onClick={load} disabled={loading}>Retry</Button>}>{error}</Alert>}
      <TextField size="small" fullWidth label="Search LM number, name, phone or batch" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 2 }} />
      <DataGrid autoHeight rows={filtered} loading={loading} disableRowSelectionOnClick pageSizeOptions={[10, 25, 50]} initialState={{ pagination: { paginationModel: { pageSize: 25 } } }} columns={[
        { field: "id", headerName: "LM number", width: 110 },
        { field: "name", headerName: "Name", flex: 1, minWidth: 180 },
        { field: "batchyear", headerName: "Batch", width: 85 },
        { field: "phone", headerName: "Registered phone", width: 165 },
        { field: "state", headerName: "Status", width: 145, valueGetter: (_, row) => row.claimedBy ? "Claimed" : row.claimEnabled ? "Ready to claim" : "Needs details" },
        { field: "actions", headerName: "", width: 90, sortable: false, renderCell: ({ row }) => <Button size="small" disabled={!!row.claimedBy} onClick={() => { setEditing({ ...row, batchyear: row.batchyear || "" }); setError(""); }}>Edit</Button> },
      ]} />
      <Dialog open={!!editing} onClose={() => !busy && setEditing(null)} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={save}>
          <DialogTitle>Complete {editing?.id}</DialogTitle>
          <DialogContent dividers>
            {editing && <Stack spacing={2}>
              <TextField label="Member name" required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} inputProps={{ maxLength: 200 }} />
              <TextField label="Registered phone number" type="tel" required value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} helperText="Include country code, for example +91 or +1." />
              <TextField label="Batch year" value={editing.batchyear} onChange={(e) => setEditing({ ...editing, batchyear: e.target.value })} inputProps={{ inputMode: "numeric" }} />
              <Alert severity="info">Saving a valid name and phone enables claiming. Verify these details with the member before saving.</Alert>
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>}
          </DialogContent>
          <DialogActions><Button onClick={() => setEditing(null)} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" disabled={busy}>{busy ? "Saving…" : "Save member"}</Button></DialogActions>
        </Box>
      </Dialog>
    </Box>
  );
}
