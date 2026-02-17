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
import { Plus, FileText, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";

const statusColors = { paid: "bg-[#00CC66]/15 text-[#00CC66] border-[#00CC66]/30", unpaid: "bg-[#FF3B30]/15 text-[#FF3B30] border-[#FF3B30]/30", overdue: "bg-[#FF9500]/15 text-[#FF9500] border-[#FF9500]/30" };

export default function BillingPage() {
  const { token } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ customer_id: "", amount: 0, period: "", description: "" });
  const [generating, setGenerating] = useState(false);

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const fetchData = async () => {
    try {
      const [invRes, custRes] = await Promise.all([
        axios.get(`${API}/invoices`, { headers, withCredentials: true, params: { status: filterStatus === "all" ? undefined : filterStatus } }),
        axios.get(`${API}/customers`, { headers, withCredentials: true }),
      ]);
      setInvoices(invRes.data);
      setCustomers(custRes.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, [filterStatus]);

  const handleGenerateMonthly = async () => {
    setGenerating(true);
    try {
      const res = await axios.post(`${API}/invoices/generate-monthly`, {}, { headers, withCredentials: true });
      toast.success(res.data.message);
      fetchData();
    } catch (err) { toast.error("Gagal generate tagihan"); }
    finally { setGenerating(false); }
  };

  const handleCreate = async () => {
    try {
      await axios.post(`${API}/invoices`, form, { headers, withCredentials: true });
      toast.success("Invoice dibuat");
      setDialogOpen(false);
      fetchData();
    } catch (err) { toast.error(err.response?.data?.detail || "Gagal membuat invoice"); }
  };

  const filtered = invoices.filter(inv =>
    search ? (inv.customer_name?.toLowerCase().includes(search.toLowerCase()) || inv.invoice_id?.toLowerCase().includes(search.toLowerCase())) : true
  );

  const totalUnpaid = invoices.filter(i => i.status === "unpaid").reduce((sum, i) => sum + (i.amount || 0), 0);
  const totalPaid = invoices.filter(i => i.status === "paid").reduce((sum, i) => sum + (i.amount || 0), 0);

  return (
    <div className="space-y-6" data-testid="billing-page">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-['Chivo']">Tagihan</h1>
          <p className="text-sm text-muted-foreground mt-1">{invoices.length} total invoice</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleGenerateMonthly} variant="outline" className="rounded-sm" disabled={generating} data-testid="generate-monthly-btn">
            <RefreshCw className={`w-4 h-4 mr-2 ${generating ? "animate-spin" : ""}`} /> Generate Bulanan
          </Button>
          <Button onClick={() => { setForm({ customer_id: "", amount: 0, period: "", description: "" }); setDialogOpen(true); }} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="create-invoice-btn">
            <Plus className="w-4 h-4 mr-2" /> Buat Invoice
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border border-border/50 rounded-sm">
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground uppercase tracking-widest">Total Tagihan</p>
            <p className="text-2xl font-bold mt-2 font-['Chivo']">{invoices.length}</p>
          </CardContent>
        </Card>
        <Card className="border border-border/50 rounded-sm">
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground uppercase tracking-widest">Belum Bayar</p>
            <p className="text-2xl font-bold mt-2 font-['Chivo'] text-[#FF3B30]">Rp {totalUnpaid.toLocaleString("id-ID")}</p>
          </CardContent>
        </Card>
        <Card className="border border-border/50 rounded-sm">
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground uppercase tracking-widest">Sudah Bayar</p>
            <p className="text-2xl font-bold mt-2 font-['Chivo'] text-[#00CC66]">Rp {totalPaid.toLocaleString("id-ID")}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Cari invoice..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 rounded-sm" data-testid="search-invoice" />
        </div>
        <Tabs value={filterStatus} onValueChange={setFilterStatus} className="w-auto">
          <TabsList className="rounded-sm">
            <TabsTrigger value="all" className="rounded-sm text-xs">Semua</TabsTrigger>
            <TabsTrigger value="unpaid" className="rounded-sm text-xs">Belum Bayar</TabsTrigger>
            <TabsTrigger value="paid" className="rounded-sm text-xs">Lunas</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Table */}
      <Card className="border border-border/50 rounded-sm" data-testid="invoices-table">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="text-xs uppercase tracking-wider font-medium">No. Invoice</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium">Pelanggan</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium hidden md:table-cell">Periode</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium">Jumlah</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium hidden sm:table-cell">Jatuh Tempo</TableHead>
                <TableHead className="text-xs uppercase tracking-wider font-medium">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? [...Array(5)].map((_, i) => (
                <TableRow key={i}><TableCell colSpan={6}><div className="h-10 bg-muted/30 rounded animate-pulse" /></TableCell></TableRow>
              )) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Tidak ada invoice</TableCell></TableRow>
              ) : filtered.map((inv) => (
                <TableRow key={inv.invoice_id} className="hover:bg-muted/50 transition-colors" data-testid={`invoice-row-${inv.invoice_id}`}>
                  <TableCell className="font-mono text-xs">{inv.invoice_id}</TableCell>
                  <TableCell>
                    <div>
                      <p className="text-sm font-medium">{inv.customer_name}</p>
                      <p className="text-xs text-muted-foreground font-mono">{inv.customer_id}</p>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-sm">{inv.period}</TableCell>
                  <TableCell className="font-mono text-sm">Rp {(inv.amount || 0).toLocaleString("id-ID")}</TableCell>
                  <TableCell className="hidden sm:table-cell text-xs text-muted-foreground">{inv.due_date ? new Date(inv.due_date).toLocaleDateString("id-ID") : "-"}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={`text-xs rounded-sm ${statusColors[inv.status] || ""}`}>
                      {inv.status === "paid" ? "Lunas" : inv.status === "unpaid" ? "Belum Bayar" : inv.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create Invoice Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md rounded-sm">
          <DialogHeader><DialogTitle className="font-['Chivo']">Buat Invoice</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Pelanggan</Label>
              <Select value={form.customer_id} onValueChange={v => {
                const c = customers.find(c => c.customer_id === v);
                setForm({...form, customer_id: v, amount: c?.package_price || 0, description: `Tagihan Internet - ${c?.package_name || ""}`});
              }}>
                <SelectTrigger className="rounded-sm" data-testid="select-invoice-customer"><SelectValue placeholder="Pilih pelanggan" /></SelectTrigger>
                <SelectContent>
                  {customers.map(c => <SelectItem key={c.customer_id} value={c.customer_id}>{c.name} ({c.customer_id})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Jumlah</Label><Input type="number" value={form.amount} onChange={e => setForm({...form, amount: parseFloat(e.target.value)})} className="rounded-sm" data-testid="input-invoice-amount" /></div>
              <div className="space-y-2"><Label>Periode</Label><Input value={form.period} onChange={e => setForm({...form, period: e.target.value})} placeholder="Februari 2026" className="rounded-sm" data-testid="input-invoice-period" /></div>
            </div>
            <div className="space-y-2"><Label>Keterangan</Label><Input value={form.description} onChange={e => setForm({...form, description: e.target.value})} className="rounded-sm" /></div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-sm">Batal</Button>
              <Button onClick={handleCreate} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="save-invoice-btn">Buat Invoice</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
