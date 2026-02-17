import { useState, useEffect } from "react";
import axios from "axios";
import { API, useAuth } from "@/App";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, Users, Building2, Shield, Activity, Trash2, Edit } from "lucide-react";
import { toast } from "sonner";

export default function SettingsPage() {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState("branches");
  const [branches, setBranches] = useState([]);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [branchDialogOpen, setBranchDialogOpen] = useState(false);
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [branchForm, setBranchForm] = useState({ name: "", address: "", phone: "" });
  const [userForm, setUserForm] = useState({ name: "", email: "", password: "", role: "admin_cabang", branch_id: "", phone: "" });
  const [editBranch, setEditBranch] = useState(null);

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const fetchData = async () => {
    try {
      const [bRes, uRes, lRes] = await Promise.all([
        axios.get(`${API}/branches`, { headers, withCredentials: true }),
        axios.get(`${API}/users`, { headers, withCredentials: true }),
        axios.get(`${API}/activity-logs`, { headers, withCredentials: true, params: { limit: 50 } }),
      ]);
      setBranches(bRes.data);
      setUsers(uRes.data);
      setLogs(lRes.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, []);

  const handleSaveBranch = async () => {
    try {
      if (editBranch) {
        await axios.put(`${API}/branches/${editBranch.branch_id}`, branchForm, { headers, withCredentials: true });
        toast.success("Cabang diperbarui");
      } else {
        await axios.post(`${API}/branches`, branchForm, { headers, withCredentials: true });
        toast.success("Cabang ditambahkan");
      }
      setBranchDialogOpen(false);
      fetchData();
    } catch (err) { toast.error("Gagal menyimpan"); }
  };

  const handleDeleteBranch = async (id) => {
    if (!window.confirm("Hapus cabang ini?")) return;
    try {
      await axios.delete(`${API}/branches/${id}`, { headers, withCredentials: true });
      toast.success("Cabang dihapus");
      fetchData();
    } catch { toast.error("Gagal menghapus"); }
  };

  const handleSaveUser = async () => {
    try {
      await axios.post(`${API}/users`, userForm, { headers, withCredentials: true });
      toast.success("User ditambahkan");
      setUserDialogOpen(false);
      fetchData();
    } catch (err) { toast.error(err.response?.data?.detail || "Gagal membuat user"); }
  };

  const handleDeleteUser = async (id) => {
    if (!window.confirm("Hapus user ini?")) return;
    try {
      await axios.delete(`${API}/users/${id}`, { headers, withCredentials: true });
      toast.success("User dihapus");
      fetchData();
    } catch { toast.error("Gagal menghapus"); }
  };

  const roleLabels = { super_admin: "Super Admin", admin_cabang: "Admin Cabang", teknisi: "Teknisi", pelanggan: "Pelanggan" };

  return (
    <div className="space-y-6" data-testid="settings-page">
      <div>
        <h1 className="text-3xl font-bold tracking-tight font-['Chivo']">Pengaturan</h1>
        <p className="text-sm text-muted-foreground mt-1">Kelola cabang, user, dan konfigurasi sistem</p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="rounded-sm">
          <TabsTrigger value="branches" className="rounded-sm text-xs" data-testid="tab-branches"><Building2 className="w-3.5 h-3.5 mr-1.5" /> Cabang</TabsTrigger>
          <TabsTrigger value="users" className="rounded-sm text-xs" data-testid="tab-users"><Users className="w-3.5 h-3.5 mr-1.5" /> Users</TabsTrigger>
          <TabsTrigger value="logs" className="rounded-sm text-xs" data-testid="tab-logs"><Activity className="w-3.5 h-3.5 mr-1.5" /> Activity Log</TabsTrigger>
        </TabsList>

        {/* Branches Tab */}
        <TabsContent value="branches" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => { setEditBranch(null); setBranchForm({ name: "", address: "", phone: "" }); setBranchDialogOpen(true); }} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="add-branch-btn">
              <Plus className="w-4 h-4 mr-2" /> Tambah Cabang
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {branches.map(b => (
              <Card key={b.branch_id} className="border border-border/50 rounded-sm" data-testid={`branch-card-${b.branch_id}`}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-sm bg-[#0057FF]/10 flex items-center justify-center">
                        <Building2 className="w-5 h-5 text-[#0057FF]" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-sm">{b.name}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">{b.address}</p>
                        {b.phone && <p className="text-xs text-muted-foreground">{b.phone}</p>}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1 mt-4 pt-3 border-t border-border/50">
                    <Button variant="ghost" size="sm" className="h-7 text-xs rounded-sm flex-1" onClick={() => { setEditBranch(b); setBranchForm({ name: b.name, address: b.address, phone: b.phone || "" }); setBranchDialogOpen(true); }}>
                      <Edit className="w-3 h-3 mr-1" /> Edit
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7 text-xs rounded-sm flex-1 text-destructive" onClick={() => handleDeleteBranch(b.branch_id)}>
                      <Trash2 className="w-3 h-3 mr-1" /> Hapus
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Users Tab */}
        <TabsContent value="users" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => { setUserForm({ name: "", email: "", password: "", role: "admin_cabang", branch_id: branches[0]?.branch_id || "", phone: "" }); setUserDialogOpen(true); }} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="add-user-btn">
              <Plus className="w-4 h-4 mr-2" /> Tambah User
            </Button>
          </div>
          <Card className="border border-border/50 rounded-sm" data-testid="users-table">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs uppercase tracking-wider">Nama</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Email</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Role</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider hidden md:table-cell">Cabang</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map(u => (
                    <TableRow key={u.user_id} className="hover:bg-muted/50">
                      <TableCell className="text-sm font-medium">{u.name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{u.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs rounded-sm">{roleLabels[u.role] || u.role}</Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{u.branch_id || "-"}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-xs rounded-sm ${u.is_active ? "bg-[#00CC66]/15 text-[#00CC66]" : "bg-[#FF3B30]/15 text-[#FF3B30]"}`}>
                          {u.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-sm text-destructive" onClick={() => handleDeleteUser(u.user_id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Activity Logs Tab */}
        <TabsContent value="logs" className="space-y-4">
          <Card className="border border-border/50 rounded-sm" data-testid="activity-logs-table">
            <CardContent className="p-0">
              <ScrollArea className="h-[500px]">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="text-xs uppercase tracking-wider">Waktu</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">User</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">Aksi</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">Detail</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.length === 0 ? (
                      <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Belum ada log aktivitas</TableCell></TableRow>
                    ) : logs.map((l, i) => (
                      <TableRow key={i} className="hover:bg-muted/50">
                        <TableCell className="text-xs text-muted-foreground font-mono">{l.timestamp ? new Date(l.timestamp).toLocaleString("id-ID") : "-"}</TableCell>
                        <TableCell className="text-xs font-mono">{l.user_id}</TableCell>
                        <TableCell><Badge variant="outline" className="text-xs rounded-sm">{l.action}</Badge></TableCell>
                        <TableCell className="text-xs text-muted-foreground">{l.details}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Branch Dialog */}
      <Dialog open={branchDialogOpen} onOpenChange={setBranchDialogOpen}>
        <DialogContent className="max-w-md rounded-sm">
          <DialogHeader><DialogTitle className="font-['Chivo']">{editBranch ? "Edit Cabang" : "Tambah Cabang"}</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2"><Label>Nama Cabang</Label><Input value={branchForm.name} onChange={e => setBranchForm({...branchForm, name: e.target.value})} className="rounded-sm" data-testid="input-branch-name" /></div>
            <div className="space-y-2"><Label>Alamat</Label><Input value={branchForm.address} onChange={e => setBranchForm({...branchForm, address: e.target.value})} className="rounded-sm" data-testid="input-branch-address" /></div>
            <div className="space-y-2"><Label>Telepon</Label><Input value={branchForm.phone} onChange={e => setBranchForm({...branchForm, phone: e.target.value})} className="rounded-sm" /></div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setBranchDialogOpen(false)} className="rounded-sm">Batal</Button>
              <Button onClick={handleSaveBranch} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="save-branch-btn">Simpan</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* User Dialog */}
      <Dialog open={userDialogOpen} onOpenChange={setUserDialogOpen}>
        <DialogContent className="max-w-md rounded-sm">
          <DialogHeader><DialogTitle className="font-['Chivo']">Tambah User</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2"><Label>Nama</Label><Input value={userForm.name} onChange={e => setUserForm({...userForm, name: e.target.value})} className="rounded-sm" data-testid="input-user-name" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Email</Label><Input type="email" value={userForm.email} onChange={e => setUserForm({...userForm, email: e.target.value})} className="rounded-sm" data-testid="input-user-email" /></div>
              <div className="space-y-2"><Label>Password</Label><Input type="password" value={userForm.password} onChange={e => setUserForm({...userForm, password: e.target.value})} className="rounded-sm" data-testid="input-user-password" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Role</Label>
                <Select value={userForm.role} onValueChange={v => setUserForm({...userForm, role: v})}>
                  <SelectTrigger className="rounded-sm" data-testid="select-user-role"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="super_admin">Super Admin</SelectItem>
                    <SelectItem value="admin_cabang">Admin Cabang</SelectItem>
                    <SelectItem value="teknisi">Teknisi</SelectItem>
                    <SelectItem value="pelanggan">Pelanggan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Cabang</Label>
                <Select value={userForm.branch_id} onValueChange={v => setUserForm({...userForm, branch_id: v})}>
                  <SelectTrigger className="rounded-sm"><SelectValue placeholder="Pilih" /></SelectTrigger>
                  <SelectContent>{branches.map(b => <SelectItem key={b.branch_id} value={b.branch_id}>{b.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setUserDialogOpen(false)} className="rounded-sm">Batal</Button>
              <Button onClick={handleSaveUser} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="save-user-btn">Simpan</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
