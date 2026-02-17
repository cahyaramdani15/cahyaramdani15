import { useState, useEffect } from "react";
import axios from "axios";
import { API, useAuth } from "@/App";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Search, Edit, Trash2, Phone, MapPin, Wifi } from "lucide-react";
import { toast } from "sonner";

const statusColors = { active: "bg-[#00CC66]/15 text-[#00CC66] border-[#00CC66]/30", isolated: "bg-[#FF9500]/15 text-[#FF9500] border-[#FF9500]/30", suspended: "bg-[#FF3B30]/15 text-[#FF3B30] border-[#FF3B30]/30" };
const statusLabels = { active: "Aktif", isolated: "Isolir", suspended: "Suspend" };

export default function CustomersPage() {
  const { token } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [routers, setRouters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState({ name: "", address: "", phone: "", email: "", package_name: "Paket 10 Mbps", package_price: 150000, router_id: "", olt_id: "", pppoe_username: "", due_date: 20, branch_id: "", notes: "" });

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const fetchData = async () => {
    try {
      const [custRes, branchRes, routerRes] = await Promise.all([
        axios.get(`${API}/customers`, { headers, withCredentials: true, params: { search, status: filterStatus === "all" ? undefined : filterStatus } }),
        axios.get(`${API}/branches`, { headers, withCredentials: true }),
        axios.get(`${API}/routers`, { headers, withCredentials: true }),
      ]);
      setCustomers(custRes.data);
      setBranches(branchRes.data);
      setRouters(routerRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [search, filterStatus]);

  const handleSave = async () => {
    try {
      if (editItem) {
        await axios.put(`${API}/customers/${editItem.customer_id}`, form, { headers, withCredentials: true });
        toast.success("Pelanggan berhasil diperbarui");
      } else {
        await axios.post(`${API}/customers`, form, { headers, withCredentials: true });
        toast.success("Pelanggan berhasil ditambahkan");
      }
      setDialogOpen(false);
      setEditItem(null);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Gagal menyimpan");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Hapus pelanggan ini?")) return;
    try {
      await axios.delete(`${API}/customers/${id}`, { headers, withCredentials: true });
      toast.success("Pelanggan dihapus");
      fetchData();
    } catch (err) {
      toast.error("Gagal menghapus");
    }
  };

  const openEdit = (c) => {
    setEditItem(c);
    setForm({ name: c.name, address: c.address, phone: c.phone, email: c.email || "", package_name: c.package_name, package_price: c.package_price, router_id: c.router_id || "", olt_id: c.olt_id || "", pppoe_username: c.pppoe_username || "", due_date: c.due_date || 20, branch_id: c.branch_id || "", notes: c.notes || "", connection_type: c.connection_type || "ftth", ap_name: c.ap_name || "" });
    setDialogOpen(true);
  };

  const openCreate = () => {
    setEditItem(null);
    setForm({ name: "", address: "", phone: "", email: "", package_name: "Paket 10 Mbps", package_price: 150000, router_id: "", olt_id: "", pppoe_username: "", due_date: 20, branch_id: branches[0]?.branch_id || "", notes: "", connection_type: "ftth", ap_name: "" });
    setDialogOpen(true);
  };

  const filtered = customers;

  return (
    <div className="space-y-6" data-testid="customers-page">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-['Chivo']">Pelanggan</h1>
          <p className="text-sm text-muted-foreground mt-1">{customers.length} total pelanggan</p>
        </div>
        <Button onClick={openCreate} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="add-customer-btn">
          <Plus className="w-4 h-4 mr-2" /> Tambah Pelanggan
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Cari pelanggan..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 rounded-sm" data-testid="search-customer" />
        </div>
        <Tabs value={filterStatus} onValueChange={setFilterStatus} className="w-auto">
          <TabsList className="rounded-sm">
            <TabsTrigger value="all" className="rounded-sm text-xs" data-testid="filter-all">Semua</TabsTrigger>
            <TabsTrigger value="active" className="rounded-sm text-xs" data-testid="filter-active">Aktif</TabsTrigger>
            <TabsTrigger value="isolated" className="rounded-sm text-xs" data-testid="filter-isolated">Isolir</TabsTrigger>
            <TabsTrigger value="suspended" className="rounded-sm text-xs" data-testid="filter-suspended">Suspend</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Table */}
      <Card className="border border-border/50 rounded-sm" data-testid="customers-table">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="text-xs uppercase tracking-wider font-medium">ID</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium">Nama</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium hidden md:table-cell">Telepon</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium hidden lg:table-cell">Paket</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium hidden lg:table-cell">Koneksi</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium">Harga</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium">Status</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <TableRow key={i}><TableCell colSpan={8}><div className="h-10 bg-muted/30 rounded animate-pulse" /></TableCell></TableRow>
                ))
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Tidak ada pelanggan ditemukan</TableCell></TableRow>
              ) : (
                filtered.map((c) => (
                  <TableRow key={c.customer_id} className="hover:bg-muted/50 transition-colors" data-testid={`customer-row-${c.customer_id}`}>
                    <TableCell className="font-mono text-xs">{c.customer_id}</TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium text-sm">{c.name}</p>
                        <p className="text-xs text-muted-foreground hidden sm:block">{c.address?.substring(0, 40)}...</p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-sm">{c.phone}</TableCell>
                    <TableCell className="hidden lg:table-cell text-sm">{c.package_name}</TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <Badge variant="outline" className={`text-xs rounded-sm ${c.connection_type === "ftth" ? "bg-[#0057FF]/10 text-[#0057FF] border-[#0057FF]/30" : "bg-[#FF9500]/10 text-[#FF9500] border-[#FF9500]/30"}`}>
                        {c.connection_type === "ftth" ? "FTTH" : "AP"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm font-mono">Rp {c.package_price?.toLocaleString("id-ID")}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={`text-xs rounded-sm ${statusColors[c.status] || ""}`} data-testid={`status-${c.customer_id}`}>
                        <span className={`status-dot ${c.status} mr-1.5`} />
                        {statusLabels[c.status] || c.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-sm" onClick={() => openEdit(c)} data-testid={`edit-${c.customer_id}`}>
                          <Edit className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-sm text-destructive hover:text-destructive" onClick={() => handleDelete(c.customer_id)} data-testid={`delete-${c.customer_id}`}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto rounded-sm">
          <DialogHeader>
            <DialogTitle className="font-['Chivo']">{editItem ? "Edit Pelanggan" : "Tambah Pelanggan"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 space-y-2">
                <Label>Nama Lengkap</Label>
                <Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="rounded-sm" data-testid="input-name" />
              </div>
              <div className="col-span-2 space-y-2">
                <Label>Alamat</Label>
                <Input value={form.address} onChange={e => setForm({...form, address: e.target.value})} className="rounded-sm" data-testid="input-address" />
              </div>
              <div className="space-y-2">
                <Label>Telepon</Label>
                <Input value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} className="rounded-sm" data-testid="input-phone" />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input value={form.email} onChange={e => setForm({...form, email: e.target.value})} className="rounded-sm" data-testid="input-email" />
              </div>
              <div className="space-y-2">
                <Label>Paket</Label>
                <Select value={form.package_name} onValueChange={v => { const prices = {"Paket 10 Mbps": 150000, "Paket 20 Mbps": 250000, "Paket 50 Mbps": 400000, "Paket 100 Mbps": 600000}; setForm({...form, package_name: v, package_price: prices[v] || 150000}); }}>
                  <SelectTrigger className="rounded-sm" data-testid="select-package"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Paket 10 Mbps">Paket 10 Mbps - Rp 150.000</SelectItem>
                    <SelectItem value="Paket 20 Mbps">Paket 20 Mbps - Rp 250.000</SelectItem>
                    <SelectItem value="Paket 50 Mbps">Paket 50 Mbps - Rp 400.000</SelectItem>
                    <SelectItem value="Paket 100 Mbps">Paket 100 Mbps - Rp 600.000</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Tgl Jatuh Tempo</Label>
                <Input type="number" min={1} max={28} value={form.due_date} onChange={e => setForm({...form, due_date: parseInt(e.target.value) || 20})} className="rounded-sm" data-testid="input-due-date" />
              </div>
              <div className="space-y-2">
                <Label>Cabang</Label>
                <Select value={form.branch_id} onValueChange={v => setForm({...form, branch_id: v})}>
                  <SelectTrigger className="rounded-sm" data-testid="select-branch"><SelectValue placeholder="Pilih cabang" /></SelectTrigger>
                  <SelectContent>
                    {branches.map(b => <SelectItem key={b.branch_id} value={b.branch_id}>{b.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Router</Label>
                <Select value={form.router_id} onValueChange={v => setForm({...form, router_id: v})}>
                  <SelectTrigger className="rounded-sm" data-testid="select-router"><SelectValue placeholder="Pilih router" /></SelectTrigger>
                  <SelectContent>
                    {routers.map(r => <SelectItem key={r.router_id} value={r.router_id}>{r.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2 space-y-2">
                <Label>PPPoE Username</Label>
                <Input value={form.pppoe_username} onChange={e => setForm({...form, pppoe_username: e.target.value})} className="rounded-sm" data-testid="input-pppoe" />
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
                  <Input value={form.ap_name} onChange={e => setForm({...form, ap_name: e.target.value})} className="rounded-sm" placeholder="AP-Ubiquiti-1" data-testid="input-ap-name" />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-sm" data-testid="cancel-btn">Batal</Button>
              <Button onClick={handleSave} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="save-customer-btn">Simpan</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
