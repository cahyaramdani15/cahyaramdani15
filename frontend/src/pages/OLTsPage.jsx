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
import { Plus, Radio, Signal, AlertTriangle, Eye } from "lucide-react";
import { toast } from "sonner";

export default function OLTsPage() {
  const { token } = useAuth();
  const [olts, setOlts] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [monitorData, setMonitorData] = useState(null);
  const [selectedOLT, setSelectedOLT] = useState(null);
  const [form, setForm] = useState({ name: "", ip_address: "", type: "GPON", connection_type: "ssh", username: "", password: "", community: "public", branch_id: "", total_ports: 8, description: "" });

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const fetchData = async () => {
    try {
      const [oRes, bRes] = await Promise.all([
        axios.get(`${API}/olts`, { headers, withCredentials: true }),
        axios.get(`${API}/branches`, { headers, withCredentials: true }),
      ]);
      setOlts(oRes.data);
      setBranches(bRes.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, []);

  const handleSave = async () => {
    try {
      if (selectedOLT) {
        await axios.put(`${API}/olts/${selectedOLT.olt_id}`, form, { headers, withCredentials: true });
        toast.success("OLT diperbarui");
      } else {
        await axios.post(`${API}/olts`, form, { headers, withCredentials: true });
        toast.success("OLT ditambahkan");
      }
      setDialogOpen(false);
      fetchData();
    } catch (err) { toast.error(err.response?.data?.detail || "Gagal menyimpan"); }
  };

  const openMonitor = async (olt) => {
    setSelectedOLT(olt);
    setMonitorOpen(true);
    try {
      const res = await axios.get(`${API}/olts/${olt.olt_id}/monitoring`, { headers, withCredentials: true });
      setMonitorData(res.data);
    } catch { toast.error("Gagal mengambil data monitoring"); }
  };

  const openCreate = () => {
    setSelectedOLT(null);
    setForm({ name: "", ip_address: "", type: "GPON", connection_type: "ssh", username: "", password: "", community: "public", branch_id: branches[0]?.branch_id || "", total_ports: 8, description: "" });
    setDialogOpen(true);
  };

  const statusIcon = (s) => {
    if (s === "online") return <span className="status-dot online" />;
    if (s === "los") return <AlertTriangle className="w-3 h-3 text-[#FF3B30]" />;
    return <span className="status-dot offline" />;
  };

  return (
    <div className="space-y-6" data-testid="olts-page">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-['Chivo']">OLT Management</h1>
          <p className="text-sm text-muted-foreground mt-1">{olts.length} OLT terdaftar</p>
        </div>
        <Button onClick={openCreate} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="add-olt-btn">
          <Plus className="w-4 h-4 mr-2" /> Tambah OLT
        </Button>
      </div>

      {/* OLT Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="olts-grid">
        {loading ? [...Array(3)].map((_, i) => <div key={i} className="h-44 bg-muted/50 rounded-sm animate-pulse" />) :
          olts.map((o) => (
            <Card key={o.olt_id} className="border border-border/50 rounded-sm hover:border-primary/30 transition-colors duration-200 cursor-pointer" onClick={() => openMonitor(o)} data-testid={`olt-card-${o.olt_id}`}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-sm bg-[#0057FF]/10 flex items-center justify-center">
                      <Radio className="w-5 h-5 text-[#0057FF]" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm">{o.name}</h3>
                      <p className="text-xs text-muted-foreground font-mono">{o.ip_address}</p>
                    </div>
                  </div>
                  <Badge variant="outline" className={`text-xs rounded-sm ${o.status === "online" ? "bg-[#00CC66]/15 text-[#00CC66] border-[#00CC66]/30" : "bg-[#FF3B30]/15 text-[#FF3B30] border-[#FF3B30]/30"}`}>
                    {o.status}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-border/50">
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground">Type</p>
                    <p className="text-sm font-medium mt-0.5">{o.type}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground">ONU Total</p>
                    <p className="text-sm font-medium mt-0.5">{o.total_onus || 0}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground">Online</p>
                    <p className="text-sm font-medium mt-0.5 text-[#00CC66]">{o.online_onus || 0}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        }
      </div>

      {/* Monitor Dialog */}
      <Dialog open={monitorOpen} onOpenChange={setMonitorOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto rounded-sm">
          <DialogHeader>
            <DialogTitle className="font-['Chivo'] flex items-center gap-2">
              <Signal className="w-5 h-5 text-[#0057FF]" />
              OLT Monitoring: {selectedOLT?.name}
            </DialogTitle>
          </DialogHeader>
          {monitorData && (
            <div className="space-y-4 mt-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: "Temperature", value: monitorData.temperature },
                  { label: "Uptime", value: monitorData.uptime },
                  { label: "Total ONU", value: monitorData.total_onus },
                  { label: "Online", value: monitorData.online_onus },
                  { label: "LOS", value: monitorData.los_onus },
                ].map((s, i) => (
                  <Card key={i} className="border border-border/50 rounded-sm">
                    <CardContent className="p-3 text-center">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">{s.label}</p>
                      <p className="text-lg font-bold mt-1 font-mono">{s.value}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* ONU List */}
              <Card className="border border-border/50 rounded-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs uppercase tracking-widest text-muted-foreground">Daftar ONU</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="text-xs">Serial</TableHead>
                        <TableHead className="text-xs">Port</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                        <TableHead className="text-xs">RX Power</TableHead>
                        <TableHead className="text-xs">TX Power</TableHead>
                        <TableHead className="text-xs">Desc</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monitorData.onu_list?.map((onu, i) => (
                        <TableRow key={i} className="hover:bg-muted/50">
                          <TableCell className="font-mono text-xs">{onu.serial}</TableCell>
                          <TableCell className="text-xs">{onu.port}/{onu.index}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              {statusIcon(onu.status)}
                              <span className={`text-xs ${onu.status === "online" ? "text-[#00CC66]" : onu.status === "los" ? "text-[#FF3B30]" : "text-muted-foreground"}`}>{onu.status}</span>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{onu.rx_power}</TableCell>
                          <TableCell className="font-mono text-xs">{onu.tx_power}</TableCell>
                          <TableCell className="text-xs">{onu.description}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              {/* Port Summary */}
              <Card className="border border-border/50 rounded-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs uppercase tracking-widest text-muted-foreground">Port Summary</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    {monitorData.ports?.map((p, i) => (
                      <div key={i} className="border border-border/50 rounded-sm p-2 text-center">
                        <p className="text-xs text-muted-foreground">Port {p.port}</p>
                        <p className="text-sm font-bold">{p.online}/{p.onus}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add OLT Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md rounded-sm">
          <DialogHeader>
            <DialogTitle className="font-['Chivo']">{selectedOLT ? "Edit OLT" : "Tambah OLT"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2"><Label>Nama OLT</Label><Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="rounded-sm" data-testid="input-olt-name" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>IP Address</Label><Input value={form.ip_address} onChange={e => setForm({...form, ip_address: e.target.value})} className="rounded-sm" data-testid="input-olt-ip" /></div>
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={form.type} onValueChange={v => setForm({...form, type: v})}>
                  <SelectTrigger className="rounded-sm"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="GPON">GPON</SelectItem><SelectItem value="EPON">EPON</SelectItem></SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Koneksi</Label>
                <Select value={form.connection_type} onValueChange={v => setForm({...form, connection_type: v})}>
                  <SelectTrigger className="rounded-sm"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="ssh">SSH</SelectItem><SelectItem value="telnet">Telnet</SelectItem><SelectItem value="snmp">SNMP</SelectItem></SelectContent>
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
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Username</Label><Input value={form.username} onChange={e => setForm({...form, username: e.target.value})} className="rounded-sm" /></div>
              <div className="space-y-2"><Label>Password</Label><Input type="password" value={form.password} onChange={e => setForm({...form, password: e.target.value})} className="rounded-sm" /></div>
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-sm">Batal</Button>
              <Button onClick={handleSave} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="save-olt-btn">Simpan</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
