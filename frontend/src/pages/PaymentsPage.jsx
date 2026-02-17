import { useState, useEffect } from "react";
import axios from "axios";
import { API, useAuth } from "@/App";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Search, CreditCard, Banknote, Wallet } from "lucide-react";
import { toast } from "sonner";

const methodIcons = { cash: Banknote, transfer: CreditCard, ewallet: Wallet };

export default function PaymentsPage() {
  const { token } = useAuth();
  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ invoice_id: "", customer_id: "", amount: 0, method: "cash", notes: "" });

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const fetchData = async () => {
    try {
      const [payRes, invRes] = await Promise.all([
        axios.get(`${API}/payments`, { headers, withCredentials: true }),
        axios.get(`${API}/invoices`, { headers, withCredentials: true, params: { status: "unpaid" } }),
      ]);
      setPayments(payRes.data);
      setInvoices(invRes.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, []);

  const handlePay = async () => {
    try {
      await axios.post(`${API}/payments`, form, { headers, withCredentials: true });
      toast.success("Pembayaran berhasil dicatat");
      setDialogOpen(false);
      fetchData();
    } catch (err) { toast.error(err.response?.data?.detail || "Gagal mencatat pembayaran"); }
  };

  const openPayDialog = (inv = null) => {
    if (inv) {
      setForm({ invoice_id: inv.invoice_id, customer_id: inv.customer_id, amount: inv.amount, method: "cash", notes: "" });
    } else {
      setForm({ invoice_id: "", customer_id: "", amount: 0, method: "cash", notes: "" });
    }
    setDialogOpen(true);
  };

  const totalToday = payments.filter(p => {
    const today = new Date().toISOString().slice(0, 10);
    return p.created_at?.slice(0, 10) === today;
  }).reduce((sum, p) => sum + (p.amount || 0), 0);

  return (
    <div className="space-y-6" data-testid="payments-page">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-['Chivo']">Pembayaran</h1>
          <p className="text-sm text-muted-foreground mt-1">{payments.length} total pembayaran</p>
        </div>
        <Button onClick={() => openPayDialog()} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="add-payment-btn">
          <Plus className="w-4 h-4 mr-2" /> Catat Pembayaran
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border border-border/50 rounded-sm">
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground uppercase tracking-widest">Hari Ini</p>
            <p className="text-2xl font-bold mt-2 font-['Chivo']">Rp {totalToday.toLocaleString("id-ID")}</p>
          </CardContent>
        </Card>
        <Card className="border border-border/50 rounded-sm">
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground uppercase tracking-widest">Total Pembayaran</p>
            <p className="text-2xl font-bold mt-2 font-['Chivo']">{payments.length}</p>
          </CardContent>
        </Card>
        <Card className="border border-border/50 rounded-sm">
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground uppercase tracking-widest">Invoice Belum Bayar</p>
            <p className="text-2xl font-bold mt-2 font-['Chivo'] text-[#FF3B30]">{invoices.length}</p>
          </CardContent>
        </Card>
      </div>

      {/* Unpaid Invoices Quick Pay */}
      {invoices.length > 0 && (
        <Card className="border border-border/50 rounded-sm" data-testid="unpaid-invoices">
          <CardContent className="p-4">
            <h3 className="text-sm font-medium mb-3 uppercase tracking-widest text-muted-foreground">Invoice Belum Bayar - Bayar Cepat</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {invoices.slice(0, 6).map(inv => (
                <div key={inv.invoice_id} className="flex items-center justify-between p-3 border border-border/50 rounded-sm hover:border-primary/30 transition-colors">
                  <div>
                    <p className="text-sm font-medium">{inv.customer_name}</p>
                    <p className="text-xs text-muted-foreground font-mono">{inv.invoice_id}</p>
                    <p className="text-xs text-muted-foreground">{inv.period}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold font-mono">Rp {(inv.amount || 0).toLocaleString("id-ID")}</p>
                    <Button size="sm" className="h-7 mt-1 rounded-sm text-xs bg-[#00CC66] hover:bg-[#00AA55]" onClick={() => openPayDialog(inv)} data-testid={`quick-pay-${inv.invoice_id}`}>
                      Bayar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Payment History */}
      <Card className="border border-border/50 rounded-sm" data-testid="payments-table">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="text-xs uppercase tracking-wider">ID Pembayaran</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Invoice</TableHead>
                <TableHead className="text-xs uppercase tracking-wider hidden md:table-cell">Pelanggan</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Jumlah</TableHead>
                <TableHead className="text-xs uppercase tracking-wider hidden sm:table-cell">Metode</TableHead>
                <TableHead className="text-xs uppercase tracking-wider hidden lg:table-cell">Tanggal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? [...Array(5)].map((_, i) => (
                <TableRow key={i}><TableCell colSpan={6}><div className="h-10 bg-muted/30 rounded animate-pulse" /></TableCell></TableRow>
              )) : payments.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Belum ada pembayaran</TableCell></TableRow>
              ) : payments.map((p) => {
                const Icon = methodIcons[p.method] || CreditCard;
                return (
                  <TableRow key={p.payment_id} className="hover:bg-muted/50 transition-colors" data-testid={`payment-row-${p.payment_id}`}>
                    <TableCell className="font-mono text-xs">{p.payment_id}</TableCell>
                    <TableCell className="font-mono text-xs">{p.invoice_id}</TableCell>
                    <TableCell className="hidden md:table-cell text-sm">{p.customer_id}</TableCell>
                    <TableCell className="font-mono text-sm font-medium text-[#00CC66]">Rp {(p.amount || 0).toLocaleString("id-ID")}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <div className="flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className="text-sm capitalize">{p.method}</span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-xs text-muted-foreground">{p.created_at ? new Date(p.created_at).toLocaleString("id-ID") : "-"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Payment Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md rounded-sm">
          <DialogHeader><DialogTitle className="font-['Chivo']">Catat Pembayaran</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Invoice</Label>
              <Select value={form.invoice_id} onValueChange={v => {
                const inv = invoices.find(i => i.invoice_id === v);
                setForm({...form, invoice_id: v, customer_id: inv?.customer_id || "", amount: inv?.amount || 0});
              }}>
                <SelectTrigger className="rounded-sm" data-testid="select-payment-invoice"><SelectValue placeholder="Pilih invoice" /></SelectTrigger>
                <SelectContent>
                  {invoices.map(i => <SelectItem key={i.invoice_id} value={i.invoice_id}>{i.invoice_id} - {i.customer_name} (Rp {(i.amount || 0).toLocaleString("id-ID")})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Jumlah</Label><Input type="number" value={form.amount} onChange={e => setForm({...form, amount: parseFloat(e.target.value)})} className="rounded-sm" data-testid="input-payment-amount" /></div>
              <div className="space-y-2">
                <Label>Metode</Label>
                <Select value={form.method} onValueChange={v => setForm({...form, method: v})}>
                  <SelectTrigger className="rounded-sm" data-testid="select-payment-method"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="transfer">Transfer Bank</SelectItem>
                    <SelectItem value="ewallet">E-Wallet</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2"><Label>Catatan</Label><Input value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} className="rounded-sm" placeholder="Opsional" /></div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-sm">Batal</Button>
              <Button onClick={handlePay} className="rounded-sm bg-[#00CC66] hover:bg-[#00AA55] text-white" data-testid="confirm-payment-btn">Konfirmasi Pembayaran</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
