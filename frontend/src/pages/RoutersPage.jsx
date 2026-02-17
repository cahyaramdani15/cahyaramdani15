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
import { Progress } from "@/components/ui/progress";
import { Plus, Cpu, HardDrive, Activity, RefreshCw, Edit, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

export default function RoutersPage() {
  const { token } = useAuth();
  const [routers, setRouters] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [monitorData, setMonitorData] = useState(null);
  const [selectedRouter, setSelectedRouter] = useState(null);
  const [form, setForm] = useState({ name: "", ip_address: "", username: "admin", password: "", port: 8728, connection_type: "api", branch_id: "", description: "" });

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const fetchRouters = async () => {
    try {
      const [rRes, bRes] = await Promise.all([
        axios.get(`${API}/routers`, { headers, withCredentials: true }),
        axios.get(`${API}/branches`, { headers, withCredentials: true }),
      ]);
      setRouters(rRes.data);
      setBranches(bRes.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchRouters(); }, []);

  const handleSave = async () => {
    try {
      if (selectedRouter) {
        await axios.put(`${API}/routers/${selectedRouter.router_id}`, form, { headers, withCredentials: true });
        toast.success("Router diperbarui");
      } else {
        await axios.post(`${API}/routers`, form, { headers, withCredentials: true });
        toast.success("Router ditambahkan");
      }
      setDialogOpen(false);
      fetchRouters();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Gagal menyimpan");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Hapus router ini?")) return;
    try {
      await axios.delete(`${API}/routers/${id}`, { headers, withCredentials: true });
      toast.success("Router dihapus");
      fetchRouters();
    } catch { toast.error("Gagal menghapus"); }
  };

  const openMonitor = async (r) => {
    setSelectedRouter(r);
    setMonitorOpen(true);
    try {
      const res = await axios.get(`${API}/routers/${r.router_id}/monitoring`, { headers, withCredentials: true });
      setMonitorData(res.data);
    } catch { toast.error("Gagal mengambil data monitoring"); }
  };

  const openCreate = () => {
    setSelectedRouter(null);
    setForm({ name: "", ip_address: "", username: "admin", password: "", port: 8728, connection_type: "api", branch_id: branches[0]?.branch_id || "", description: "" });
    setDialogOpen(true);
  };

  const openEdit = (r) => {
    setSelectedRouter(r);
    setForm({ name: r.name, ip_address: r.ip_address, username: r.username, password: "", port: r.port, connection_type: r.connection_type, branch_id: r.branch_id, description: r.description || "" });
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6" data-testid="routers-page">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-['Chivo']">MikroTik Routers</h1>
          <p className="text-sm text-muted-foreground mt-1">{routers.length} router terdaftar</p>
        </div>
        <Button onClick={openCreate} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="add-router-btn">
          <Plus className="w-4 h-4 mr-2" /> Tambah Router
        </Button>
      </div>

      {/* Router Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="routers-grid">
        {loading ? [...Array(3)].map((_, i) => <div key={i} className="h-48 bg-muted/50 rounded-sm animate-pulse" />) :
          routers.map((r) => (
            <Card key={r.router_id} className="border border-border/50 rounded-sm hover:border-primary/30 transition-colors duration-200 cursor-pointer" onClick={() => openMonitor(r)} data-testid={`router-card-${r.router_id}`}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-semibold text-sm">{r.name}</h3>
                    <p className="text-xs text-muted-foreground font-mono mt-0.5">{r.ip_address}</p>
                  </div>
                  <Badge variant="outline" className={`text-xs rounded-sm ${r.status === "online" ? "bg-[#00CC66]/15 text-[#00CC66] border-[#00CC66]/30" : "bg-[#FF9500]/15 text-[#FF9500] border-[#FF9500]/30"}`}>
                    <span className={`status-dot ${r.status} mr-1.5`} />{r.status}
                  </Badge>
                </div>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground flex items-center gap-1"><Cpu className="w-3 h-3" /> CPU</span>
                      <span className="font-mono">{r.cpu_load}%</span>
                    </div>
                    <Progress value={r.cpu_load} className="h-1.5" />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground flex items-center gap-1"><HardDrive className="w-3 h-3" /> RAM</span>
                      <span className="font-mono">{r.memory_usage}%</span>
                    </div>
                    <Progress value={r.memory_usage} className="h-1.5" />
                  </div>
                  <div className="flex justify-between pt-2 border-t border-border/50">
                    <div className="text-xs"><span className="text-muted-foreground">PPPoE Aktif:</span> <span className="font-semibold">{r.active_pppoe}</span></div>
                    <div className="text-xs"><span className="text-muted-foreground">Uptime:</span> <span className="font-mono">{r.uptime}</span></div>
                  </div>
                </div>
                <div className="flex gap-1 mt-3 pt-3 border-t border-border/50">
                  <Button variant="ghost" size="sm" className="h-7 text-xs rounded-sm flex-1" onClick={(e) => { e.stopPropagation(); openEdit(r); }} data-testid={`edit-router-${r.router_id}`}>
                    <Edit className="w-3 h-3 mr-1" /> Edit
                  </Button>
                  <Button variant="ghost" size="sm" className="h-7 text-xs rounded-sm flex-1 text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); handleDelete(r.router_id); }} data-testid={`delete-router-${r.router_id}`}>
                    <Trash2 className="w-3 h-3 mr-1" /> Hapus
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        }
      </div>

      {/* Monitor Dialog */}
      <Dialog open={monitorOpen} onOpenChange={setMonitorOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto rounded-sm">
          <DialogHeader>
            <DialogTitle className="font-['Chivo'] flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#0057FF]" />
              Monitoring: {selectedRouter?.name}
            </DialogTitle>
          </DialogHeader>
          {monitorData && (
            <div className="space-y-4 mt-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "CPU", value: `${monitorData.cpu_load}%` },
                  { label: "RAM", value: `${monitorData.memory_usage}%` },
                  { label: "Uptime", value: monitorData.uptime },
                  { label: "PPPoE Aktif", value: monitorData.active_pppoe },
                ].map((s, i) => (
                  <Card key={i} className="border border-border/50 rounded-sm">
                    <CardContent className="p-3 text-center">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">{s.label}</p>
                      <p className="text-lg font-bold mt-1 font-mono">{s.value}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {/* Traffic Chart */}
              <Card className="border border-border/50 rounded-sm">
                <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-widest text-muted-foreground">Traffic 24h (Mbps)</CardTitle></CardHeader>
                <CardContent>
                  <div className="h-[200px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={monitorData.traffic_history}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="time" stroke="hsl(var(--muted-foreground))" fontSize={10} />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} />
                        <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "2px", fontSize: 11 }} />
                        <Area type="monotone" dataKey="rx" stroke="#0057FF" fill="#0057FF" fillOpacity={0.15} strokeWidth={1.5} />
                        <Area type="monotone" dataKey="tx" stroke="#00CC66" fill="#00CC66" fillOpacity={0.1} strokeWidth={1.5} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
              {/* Active Users Table */}
              <Card className="border border-border/50 rounded-sm">
                <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-widest text-muted-foreground">PPPoE Active Users</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="text-xs">Username</TableHead>
                        <TableHead className="text-xs">IP</TableHead>
                        <TableHead className="text-xs">Uptime</TableHead>
                        <TableHead className="text-xs">RX</TableHead>
                        <TableHead className="text-xs">TX</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monitorData.active_users?.map((u, i) => (
                        <TableRow key={i}><TableCell className="font-mono text-xs">{u.username}</TableCell><TableCell className="font-mono text-xs">{u.ip}</TableCell><TableCell className="text-xs">{u.uptime}</TableCell><TableCell className="text-xs">{u.rx}</TableCell><TableCell className="text-xs">{u.tx}</TableCell></TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md rounded-sm">
          <DialogHeader>
            <DialogTitle className="font-['Chivo']">{selectedRouter ? "Edit Router" : "Tambah Router"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2"><Label>Nama Router</Label><Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="rounded-sm" data-testid="input-router-name" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>IP Address</Label><Input value={form.ip_address} onChange={e => setForm({...form, ip_address: e.target.value})} className="rounded-sm" data-testid="input-router-ip" /></div>
              <div className="space-y-2"><Label>Port</Label><Input type="number" value={form.port} onChange={e => setForm({...form, port: parseInt(e.target.value)})} className="rounded-sm" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Username</Label><Input value={form.username} onChange={e => setForm({...form, username: e.target.value})} className="rounded-sm" /></div>
              <div className="space-y-2"><Label>Password</Label><Input type="password" value={form.password} onChange={e => setForm({...form, password: e.target.value})} className="rounded-sm" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Koneksi</Label>
                <Select value={form.connection_type} onValueChange={v => setForm({...form, connection_type: v})}>
                  <SelectTrigger className="rounded-sm"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="api">API</SelectItem><SelectItem value="ssh">SSH</SelectItem><SelectItem value="vpn">VPN</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Cabang</Label>
                <Select value={form.branch_id} onValueChange={v => setForm({...form, branch_id: v})}>
                  <SelectTrigger className="rounded-sm"><SelectValue placeholder="Pilih" /></SelectTrigger>
                  <SelectContent>{branches.map(b => <SelectItem key={b.branch_id} value={b.branch_id}>{b.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-sm">Batal</Button>
              <Button onClick={handleSave} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="save-router-btn">Simpan</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
