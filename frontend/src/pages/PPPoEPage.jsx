import { useState, useEffect, useMemo } from "react";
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
import { Plus, Search, Power, PowerOff, Unplug, RefreshCw, Edit, Trash2, Shield, Wifi, WifiOff, ArrowUpDown } from "lucide-react";
import { toast } from "sonner";

const statusBadge = (s) => {
  const map = {
    active: "bg-[#00CC66]/15 text-[#00CC66] border-[#00CC66]/30",
    disabled: "bg-[#FF3B30]/15 text-[#FF3B30] border-[#FF3B30]/30",
    isolated: "bg-[#FF9500]/15 text-[#FF9500] border-[#FF9500]/30",
  };
  return map[s] || "bg-muted text-muted-foreground";
};

export default function PPPoEPage() {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState("secrets");
  const [accounts, setAccounts] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [routers, setRouters] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterRouter, setFilterRouter] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState({ customer_id: "", router_id: "", username: "", password: "", profile: "10Mbps", service: "pppoe", connection_type: "ftth", onu_id: "", ap_name: "" });
  const [profileForm, setProfileForm] = useState({ name: "", rate_limit: "", local_address: "10.10.10.1", remote_address: "pppoe-pool", dns_server: "8.8.8.8,8.8.4.4", description: "" });
  const [editProfile, setEditProfile] = useState(null);

  const headers = useMemo(() => token ? { Authorization: `Bearer ${token}` } : {}, [token]);

  const fetchData = async () => {
    try {
      const [accRes, sessRes, profRes, rtRes, custRes] = await Promise.all([
        axios.get(`${API}/pppoe`, { headers, withCredentials: true, params: { router_id: filterRouter === "all" ? undefined : filterRouter, status: filterStatus === "all" ? undefined : filterStatus, search } }),
        axios.get(`${API}/pppoe/active`, { headers, withCredentials: true }),
        axios.get(`${API}/pppoe-profiles`, { headers, withCredentials: true }),
        axios.get(`${API}/routers`, { headers, withCredentials: true }),
        axios.get(`${API}/customers`, { headers, withCredentials: true }),
      ]);
      setAccounts(accRes.data);
      setActiveSessions(sessRes.data);
      setProfiles(profRes.data);
      setRouters(rtRes.data);
      setCustomers(custRes.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, [filterRouter, filterStatus, search]);

  const handleAction = async (pppoeId, action) => {
    try {
      await axios.post(`${API}/pppoe/${pppoeId}/${action}`, {}, { headers, withCredentials: true });
      toast.success(`PPPoE ${action} berhasil`);
      fetchData();
    } catch (err) { toast.error(`Gagal ${action}`); }
  };

  const handleSavePPPoE = async () => {
    try {
      if (editItem) {
        await axios.put(`${API}/pppoe/${editItem.pppoe_id}`, form, { headers, withCredentials: true });
        toast.success("PPPoE diperbarui");
      } else {
        await axios.post(`${API}/pppoe`, form, { headers, withCredentials: true });
        toast.success("PPPoE ditambahkan");
      }
      setDialogOpen(false);
      fetchData();
    } catch (err) { toast.error(err.response?.data?.detail || "Gagal menyimpan"); }
  };

  const handleDeletePPPoE = async (id) => {
    if (!window.confirm("Hapus PPPoE secret ini?")) return;
    try {
      await axios.delete(`${API}/pppoe/${id}`, { headers, withCredentials: true });
      toast.success("PPPoE dihapus");
      fetchData();
    } catch { toast.error("Gagal menghapus"); }
  };

  const handleSaveProfile = async () => {
    try {
      if (editProfile) {
        await axios.put(`${API}/pppoe-profiles/${editProfile.profile_id}`, profileForm, { headers, withCredentials: true });
        toast.success("Profile diperbarui");
      } else {
        await axios.post(`${API}/pppoe-profiles`, profileForm, { headers, withCredentials: true });
        toast.success("Profile ditambahkan");
      }
      setProfileDialogOpen(false);
      fetchData();
    } catch (err) { toast.error("Gagal menyimpan"); }
  };

  const handleDeleteProfile = async (id) => {
    if (!window.confirm("Hapus profile ini?")) return;
    try {
      await axios.delete(`${API}/pppoe-profiles/${id}`, { headers, withCredentials: true });
      toast.success("Profile dihapus");
      fetchData();
    } catch { toast.error("Gagal menghapus"); }
  };

  const handleChangeProfile = async (pppoeId, newProfile) => {
    try {
      await axios.post(`${API}/pppoe/${pppoeId}/change-profile`, { profile: newProfile }, { headers, withCredentials: true });
      toast.success(`Profile diubah ke ${newProfile}`);
      fetchData();
    } catch { toast.error("Gagal mengubah profile"); }
  };

  const openCreatePPPoE = () => {
    setEditItem(null);
    setForm({ customer_id: "", router_id: routers[0]?.router_id || "", username: "", password: "", profile: profiles[0]?.name || "10Mbps", service: "pppoe", connection_type: "ftth", onu_id: "", ap_name: "" });
    setDialogOpen(true);
  };

  const openEditPPPoE = (acc) => {
    setEditItem(acc);
    setForm({ customer_id: acc.customer_id || "", router_id: acc.router_id || "", username: acc.username, password: "", profile: acc.profile, service: acc.service || "pppoe", connection_type: acc.connection_type || "ftth", onu_id: acc.onu_id || "", ap_name: acc.ap_name || "" });
    setDialogOpen(true);
  };

  const activeCount = accounts.filter(a => a.status === "active").length;
  const disabledCount = accounts.filter(a => a.status === "disabled").length;

  return (
    <div className="space-y-6" data-testid="pppoe-page">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-['Chivo']">PPPoE Management</h1>
          <p className="text-sm text-muted-foreground mt-1">{accounts.length} total secrets | {activeSessions.length} online sekarang</p>
        </div>
        <Button onClick={openCreatePPPoE} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="add-pppoe-btn">
          <Plus className="w-4 h-4 mr-2" /> Tambah PPPoE Secret
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total Secrets", value: accounts.length, color: "#0057FF" },
          { label: "Aktif", value: activeCount, color: "#00CC66" },
          { label: "Disabled", value: disabledCount, color: "#FF3B30" },
          { label: "Online Now", value: activeSessions.length, color: "#00CC66" },
        ].map((s, i) => (
          <Card key={i} className="border border-border/50 rounded-sm">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-widest">{s.label}</p>
              <p className="text-2xl font-bold mt-1 font-['Chivo']" style={{ color: s.color }}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="rounded-sm">
          <TabsTrigger value="secrets" className="rounded-sm text-xs" data-testid="tab-secrets"><Shield className="w-3.5 h-3.5 mr-1.5" /> Secrets ({accounts.length})</TabsTrigger>
          <TabsTrigger value="active" className="rounded-sm text-xs" data-testid="tab-active"><Wifi className="w-3.5 h-3.5 mr-1.5" /> Active ({activeSessions.length})</TabsTrigger>
          <TabsTrigger value="profiles" className="rounded-sm text-xs" data-testid="tab-profiles"><ArrowUpDown className="w-3.5 h-3.5 mr-1.5" /> Profiles ({profiles.length})</TabsTrigger>
        </TabsList>

        {/* SECRETS TAB */}
        <TabsContent value="secrets" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Cari username / pelanggan..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 rounded-sm" data-testid="search-pppoe" />
            </div>
            <Select value={filterRouter} onValueChange={setFilterRouter}>
              <SelectTrigger className="w-[180px] rounded-sm" data-testid="filter-router"><SelectValue placeholder="Semua Router" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Router</SelectItem>
                {routers.map(r => <SelectItem key={r.router_id} value={r.router_id}>{r.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Tabs value={filterStatus} onValueChange={setFilterStatus} className="w-auto">
              <TabsList className="rounded-sm h-9">
                <TabsTrigger value="all" className="rounded-sm text-xs h-7">Semua</TabsTrigger>
                <TabsTrigger value="active" className="rounded-sm text-xs h-7">Aktif</TabsTrigger>
                <TabsTrigger value="disabled" className="rounded-sm text-xs h-7">Disabled</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Card className="border border-border/50 rounded-sm" data-testid="pppoe-secrets-table">
            <CardContent className="p-0">
              <ScrollArea className="max-h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="text-xs uppercase tracking-wider">Username</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">Pelanggan</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider hidden md:table-cell">Profile</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider hidden lg:table-cell">Koneksi</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider hidden lg:table-cell">Router</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? [...Array(5)].map((_, i) => (
                      <TableRow key={i}><TableCell colSpan={7}><div className="h-10 bg-muted/30 rounded animate-pulse" /></TableCell></TableRow>
                    )) : accounts.length === 0 ? (
                      <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Tidak ada PPPoE secret</TableCell></TableRow>
                    ) : accounts.map(acc => (
                      <TableRow key={acc.pppoe_id} className="hover:bg-muted/50 transition-colors" data-testid={`pppoe-row-${acc.pppoe_id}`}>
                        <TableCell className="font-mono text-xs font-medium">{acc.username}</TableCell>
                        <TableCell>
                          <div>
                            <p className="text-sm font-medium">{acc.customer?.name || "-"}</p>
                            <p className="text-xs text-muted-foreground">{acc.customer_id}</p>
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <Select value={acc.profile} onValueChange={v => handleChangeProfile(acc.pppoe_id, v)}>
                            <SelectTrigger className="h-7 text-xs rounded-sm w-[100px]"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {profiles.map(p => <SelectItem key={p.profile_id} value={p.name}>{p.name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <Badge variant="outline" className={`text-xs rounded-sm ${acc.connection_type === "ftth" ? "bg-[#0057FF]/10 text-[#0057FF]" : "bg-[#FF9500]/10 text-[#FF9500]"}`}>
                            {acc.connection_type === "ftth" ? "FTTH (ONU)" : "Wireless (AP)"}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell text-xs font-mono">
                          {routers.find(r => r.router_id === acc.router_id)?.name || acc.router_id}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={`text-xs rounded-sm ${statusBadge(acc.status)}`}>
                            <span className={`status-dot ${acc.status === "active" ? "online" : "offline"} mr-1.5`} />
                            {acc.status === "active" ? "Aktif" : "Disabled"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            {acc.status === "active" ? (
                              <>
                                <Button variant="ghost" size="icon" className="h-7 w-7 rounded-sm" title="Disconnect" onClick={() => handleAction(acc.pppoe_id, "disconnect")} data-testid={`disconnect-${acc.pppoe_id}`}>
                                  <Unplug className="w-3.5 h-3.5 text-[#FF9500]" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-7 w-7 rounded-sm" title="Disable" onClick={() => handleAction(acc.pppoe_id, "disable")} data-testid={`disable-${acc.pppoe_id}`}>
                                  <PowerOff className="w-3.5 h-3.5 text-[#FF3B30]" />
                                </Button>
                              </>
                            ) : (
                              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-sm" title="Enable" onClick={() => handleAction(acc.pppoe_id, "enable")} data-testid={`enable-${acc.pppoe_id}`}>
                                <Power className="w-3.5 h-3.5 text-[#00CC66]" />
                              </Button>
                            )}
                            <Button variant="ghost" size="icon" className="h-7 w-7 rounded-sm" onClick={() => openEditPPPoE(acc)} data-testid={`edit-pppoe-${acc.pppoe_id}`}>
                              <Edit className="w-3.5 h-3.5" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-7 w-7 rounded-sm text-destructive" onClick={() => handleDeletePPPoE(acc.pppoe_id)}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ACTIVE SESSIONS TAB */}
        <TabsContent value="active" className="space-y-4">
          <div className="flex justify-end">
            <Button variant="outline" onClick={fetchData} className="rounded-sm" data-testid="refresh-active">
              <RefreshCw className="w-4 h-4 mr-2" /> Refresh
            </Button>
          </div>
          <Card className="border border-border/50 rounded-sm" data-testid="active-sessions-table">
            <CardContent className="p-0">
              <ScrollArea className="max-h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="text-xs uppercase tracking-wider">Username</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">Pelanggan</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider hidden md:table-cell">IP Address</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider hidden md:table-cell">Koneksi</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider hidden lg:table-cell">Uptime</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider hidden lg:table-cell">RX / TX Rate</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider hidden xl:table-cell">Total RX/TX</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeSessions.length === 0 ? (
                      <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Tidak ada sesi aktif</TableCell></TableRow>
                    ) : activeSessions.map(s => (
                      <TableRow key={s.pppoe_id} className="hover:bg-muted/50" data-testid={`session-row-${s.pppoe_id}`}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="status-dot online" />
                            <span className="font-mono text-xs">{s.username}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">{s.customer_name || "-"}</TableCell>
                        <TableCell className="hidden md:table-cell font-mono text-xs">{s.ip_address}</TableCell>
                        <TableCell className="hidden md:table-cell">
                          <Badge variant="outline" className={`text-xs rounded-sm ${s.connection_type === "ftth" ? "bg-[#0057FF]/10 text-[#0057FF]" : "bg-[#FF9500]/10 text-[#FF9500]"}`}>
                            {s.connection_type === "ftth" ? "FTTH" : "AP"}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell font-mono text-xs">{s.uptime}</TableCell>
                        <TableCell className="hidden lg:table-cell text-xs">
                          <span className="text-[#0057FF]">{s.rx_rate}</span> / <span className="text-[#00CC66]">{s.tx_rate}</span>
                        </TableCell>
                        <TableCell className="hidden xl:table-cell font-mono text-xs">{s.rx_bytes} / {s.tx_bytes}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" className="h-7 text-xs rounded-sm text-[#FF3B30] hover:text-[#FF3B30]" onClick={() => handleAction(s.pppoe_id, "disconnect")} data-testid={`disconnect-session-${s.pppoe_id}`}>
                            <Unplug className="w-3 h-3 mr-1" /> Disconnect
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* PROFILES TAB */}
        <TabsContent value="profiles" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => { setEditProfile(null); setProfileForm({ name: "", rate_limit: "", local_address: "10.10.10.1", remote_address: "pppoe-pool", dns_server: "8.8.8.8,8.8.4.4", description: "" }); setProfileDialogOpen(true); }} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="add-profile-btn">
              <Plus className="w-4 h-4 mr-2" /> Tambah Profile
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="profiles-grid">
            {profiles.map(p => (
              <Card key={p.profile_id} className="border border-border/50 rounded-sm hover:border-primary/30 transition-colors" data-testid={`profile-card-${p.profile_id}`}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-semibold text-sm">{p.name}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">{p.description}</p>
                    </div>
                    <Badge variant="outline" className="text-xs rounded-sm font-mono bg-[#0057FF]/10 text-[#0057FF]">{p.rate_limit}</Badge>
                  </div>
                  <div className="space-y-1.5 text-xs pt-3 border-t border-border/50">
                    <div className="flex justify-between"><span className="text-muted-foreground">Local Address</span><span className="font-mono">{p.local_address}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Remote Address</span><span className="font-mono">{p.remote_address}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">DNS</span><span className="font-mono">{p.dns_server}</span></div>
                  </div>
                  <div className="flex gap-1 mt-3 pt-3 border-t border-border/50">
                    <Button variant="ghost" size="sm" className="h-7 text-xs rounded-sm flex-1" onClick={() => { setEditProfile(p); setProfileForm({ name: p.name, rate_limit: p.rate_limit, local_address: p.local_address, remote_address: p.remote_address, dns_server: p.dns_server, description: p.description || "" }); setProfileDialogOpen(true); }}>
                      <Edit className="w-3 h-3 mr-1" /> Edit
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7 text-xs rounded-sm flex-1 text-destructive" onClick={() => handleDeleteProfile(p.profile_id)}>
                      <Trash2 className="w-3 h-3 mr-1" /> Hapus
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* PPPoE Secret Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto rounded-sm">
          <DialogHeader><DialogTitle className="font-['Chivo']">{editItem ? "Edit PPPoE Secret" : "Tambah PPPoE Secret"}</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 space-y-2">
                <Label>Pelanggan</Label>
                <Select value={form.customer_id} onValueChange={v => setForm({...form, customer_id: v})}>
                  <SelectTrigger className="rounded-sm" data-testid="select-pppoe-customer"><SelectValue placeholder="Pilih pelanggan" /></SelectTrigger>
                  <SelectContent>{customers.map(c => <SelectItem key={c.customer_id} value={c.customer_id}>{c.name} ({c.customer_id})</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Username</Label>
                <Input value={form.username} onChange={e => setForm({...form, username: e.target.value})} className="rounded-sm" placeholder="pppoe_user" data-testid="input-pppoe-username" />
              </div>
              <div className="space-y-2">
                <Label>Password</Label>
                <Input value={form.password} onChange={e => setForm({...form, password: e.target.value})} className="rounded-sm" type="password" data-testid="input-pppoe-password" />
              </div>
              <div className="space-y-2">
                <Label>Router</Label>
                <Select value={form.router_id} onValueChange={v => setForm({...form, router_id: v})}>
                  <SelectTrigger className="rounded-sm"><SelectValue placeholder="Pilih router" /></SelectTrigger>
                  <SelectContent>{routers.map(r => <SelectItem key={r.router_id} value={r.router_id}>{r.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Profile</Label>
                <Select value={form.profile} onValueChange={v => setForm({...form, profile: v})}>
                  <SelectTrigger className="rounded-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>{profiles.map(p => <SelectItem key={p.profile_id} value={p.name}>{p.name} ({p.rate_limit})</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Tipe Koneksi</Label>
                <Select value={form.connection_type} onValueChange={v => setForm({...form, connection_type: v})}>
                  <SelectTrigger className="rounded-sm" data-testid="select-conn-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ftth">FTTH (ONU/ONT)</SelectItem>
                    <SelectItem value="wireless">Wireless (AP)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.connection_type === "wireless" && (
                <div className="space-y-2">
                  <Label>Nama AP</Label>
                  <Input value={form.ap_name} onChange={e => setForm({...form, ap_name: e.target.value})} className="rounded-sm" placeholder="AP-Ubiquiti-1" />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-sm">Batal</Button>
              <Button onClick={handleSavePPPoE} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="save-pppoe-btn">Simpan</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Profile Dialog */}
      <Dialog open={profileDialogOpen} onOpenChange={setProfileDialogOpen}>
        <DialogContent className="max-w-md rounded-sm">
          <DialogHeader><DialogTitle className="font-['Chivo']">{editProfile ? "Edit Profile" : "Tambah Profile"}</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Nama</Label><Input value={profileForm.name} onChange={e => setProfileForm({...profileForm, name: e.target.value})} className="rounded-sm" placeholder="10Mbps" data-testid="input-profile-name" /></div>
              <div className="space-y-2"><Label>Rate Limit</Label><Input value={profileForm.rate_limit} onChange={e => setProfileForm({...profileForm, rate_limit: e.target.value})} className="rounded-sm" placeholder="10M/10M" data-testid="input-profile-rate" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Local Address</Label><Input value={profileForm.local_address} onChange={e => setProfileForm({...profileForm, local_address: e.target.value})} className="rounded-sm" /></div>
              <div className="space-y-2"><Label>Remote Address</Label><Input value={profileForm.remote_address} onChange={e => setProfileForm({...profileForm, remote_address: e.target.value})} className="rounded-sm" /></div>
            </div>
            <div className="space-y-2"><Label>DNS Server</Label><Input value={profileForm.dns_server} onChange={e => setProfileForm({...profileForm, dns_server: e.target.value})} className="rounded-sm" /></div>
            <div className="space-y-2"><Label>Deskripsi</Label><Input value={profileForm.description} onChange={e => setProfileForm({...profileForm, description: e.target.value})} className="rounded-sm" /></div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setProfileDialogOpen(false)} className="rounded-sm">Batal</Button>
              <Button onClick={handleSaveProfile} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="save-profile-btn">Simpan</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
