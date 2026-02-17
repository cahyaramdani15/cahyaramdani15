import { useState, useEffect } from "react";
import axios from "axios";
import { API, useAuth } from "@/App";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Wifi, FileText, CreditCard, AlertCircle, MessageSquare, Activity, Plus } from "lucide-react";
import { toast } from "sonner";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

export default function CustomerPortalPage() {
  const { user, token } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  const [ticketDialogOpen, setTicketDialogOpen] = useState(false);
  const [ticketForm, setTicketForm] = useState({ subject: "", message: "", priority: "medium" });

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [invRes, payRes, tktRes] = await Promise.all([
          axios.get(`${API}/invoices`, { headers, withCredentials: true }),
          axios.get(`${API}/payments`, { headers, withCredentials: true }),
          axios.get(`${API}/tickets`, { headers, withCredentials: true }),
        ]);
        setInvoices(invRes.data);
        setPayments(payRes.data);
        setTickets(tktRes.data);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    fetchData();
  }, []);

  const unpaidInvoices = invoices.filter(i => i.status === "unpaid");

  const handleCreateTicket = async () => {
    try {
      await axios.post(`${API}/tickets`, ticketForm, { headers, withCredentials: true });
      toast.success("Komplain berhasil dikirim");
      setTicketDialogOpen(false);
      setTicketForm({ subject: "", message: "", priority: "medium" });
      const res = await axios.get(`${API}/tickets`, { headers, withCredentials: true });
      setTickets(res.data);
    } catch (err) { toast.error("Gagal mengirim komplain"); }
  };

  // Mock bandwidth data
  const bandwidthData = Array.from({ length: 24 }, (_, i) => ({
    hour: `${i}:00`,
    download: Math.random() * 30 + 5,
    upload: Math.random() * 10 + 2,
  }));

  return (
    <div className="space-y-6" data-testid="customer-portal-page">
      <div>
        <h1 className="text-3xl font-bold tracking-tight font-['Chivo']">Portal Pelanggan</h1>
        <p className="text-sm text-muted-foreground mt-1">Selamat datang, {user?.name}</p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="rounded-sm">
          <TabsTrigger value="overview" className="rounded-sm text-xs" data-testid="tab-overview"><Wifi className="w-3.5 h-3.5 mr-1.5" /> Status</TabsTrigger>
          <TabsTrigger value="billing" className="rounded-sm text-xs" data-testid="tab-billing"><FileText className="w-3.5 h-3.5 mr-1.5" /> Tagihan</TabsTrigger>
          <TabsTrigger value="payments" className="rounded-sm text-xs" data-testid="tab-payments"><CreditCard className="w-3.5 h-3.5 mr-1.5" /> Pembayaran</TabsTrigger>
          <TabsTrigger value="bandwidth" className="rounded-sm text-xs" data-testid="tab-bandwidth"><Activity className="w-3.5 h-3.5 mr-1.5" /> Bandwidth</TabsTrigger>
          <TabsTrigger value="tickets" className="rounded-sm text-xs" data-testid="tab-tickets"><MessageSquare className="w-3.5 h-3.5 mr-1.5" /> Komplain</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border border-border/50 rounded-sm">
              <CardContent className="p-5">
                <h3 className="text-xs text-muted-foreground uppercase tracking-widest mb-4">Status Koneksi</h3>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-full bg-[#00CC66]/15 flex items-center justify-center">
                    <Wifi className="w-6 h-6 text-[#00CC66]" />
                  </div>
                  <div>
                    <p className="text-lg font-bold text-[#00CC66]">Online</p>
                    <p className="text-xs text-muted-foreground">Koneksi aktif</p>
                  </div>
                </div>
                <div className="space-y-2 pt-3 border-t border-border/50">
                  <div className="flex justify-between text-sm"><span className="text-muted-foreground">PPPoE Username</span><span className="font-mono">{user?.email?.split("@")[0] || "pppoe_user"}</span></div>
                  <div className="flex justify-between text-sm"><span className="text-muted-foreground">IP Address</span><span className="font-mono">10.0.1.{Math.floor(Math.random()*254)+1}</span></div>
                  <div className="flex justify-between text-sm"><span className="text-muted-foreground">Uptime</span><span className="font-mono">{Math.floor(Math.random()*72)}h {Math.floor(Math.random()*60)}m</span></div>
                </div>
              </CardContent>
            </Card>
            <Card className="border border-border/50 rounded-sm">
              <CardContent className="p-5">
                <h3 className="text-xs text-muted-foreground uppercase tracking-widest mb-4">Tagihan Terkini</h3>
                {unpaidInvoices.length > 0 ? (
                  <div className="space-y-3">
                    {unpaidInvoices.slice(0, 3).map(inv => (
                      <div key={inv.invoice_id} className="flex items-center justify-between p-3 border border-border/50 rounded-sm">
                        <div>
                          <p className="text-sm font-medium">{inv.period}</p>
                          <p className="text-xs text-muted-foreground font-mono">{inv.invoice_id}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold font-mono">Rp {(inv.amount || 0).toLocaleString("id-ID")}</p>
                          <Badge variant="outline" className="text-xs bg-[#FF3B30]/15 text-[#FF3B30] border-[#FF3B30]/30">Belum Bayar</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <p className="text-sm text-muted-foreground">Semua tagihan lunas</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Billing Tab */}
        <TabsContent value="billing" className="space-y-4">
          <Card className="border border-border/50 rounded-sm" data-testid="portal-invoices-table">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs uppercase tracking-wider">Invoice</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Periode</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Jumlah</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Tidak ada tagihan</TableCell></TableRow>
                  ) : invoices.map(inv => (
                    <TableRow key={inv.invoice_id} className="hover:bg-muted/50">
                      <TableCell className="font-mono text-xs">{inv.invoice_id}</TableCell>
                      <TableCell className="text-sm">{inv.period}</TableCell>
                      <TableCell className="font-mono text-sm">Rp {(inv.amount || 0).toLocaleString("id-ID")}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-xs rounded-sm ${inv.status === "paid" ? "bg-[#00CC66]/15 text-[#00CC66] border-[#00CC66]/30" : "bg-[#FF3B30]/15 text-[#FF3B30] border-[#FF3B30]/30"}`}>
                          {inv.status === "paid" ? "Lunas" : "Belum Bayar"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Payments Tab */}
        <TabsContent value="payments" className="space-y-4">
          <Card className="border border-border/50 rounded-sm" data-testid="portal-payments-table">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs uppercase tracking-wider">ID</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Jumlah</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Metode</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Tanggal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Belum ada pembayaran</TableCell></TableRow>
                  ) : payments.map(p => (
                    <TableRow key={p.payment_id} className="hover:bg-muted/50">
                      <TableCell className="font-mono text-xs">{p.payment_id}</TableCell>
                      <TableCell className="font-mono text-sm font-medium text-[#00CC66]">Rp {(p.amount || 0).toLocaleString("id-ID")}</TableCell>
                      <TableCell className="text-sm capitalize">{p.method}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{p.created_at ? new Date(p.created_at).toLocaleDateString("id-ID") : "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Bandwidth Tab */}
        <TabsContent value="bandwidth" className="space-y-4">
          <Card className="border border-border/50 rounded-sm" data-testid="bandwidth-chart">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs uppercase tracking-widest text-muted-foreground">Penggunaan Bandwidth 24 Jam (Mbps)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={bandwidthData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="hour" stroke="hsl(var(--muted-foreground))" fontSize={10} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} />
                    <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "2px", fontSize: 11 }} />
                    <Area type="monotone" dataKey="download" stroke="#0057FF" fill="#0057FF" fillOpacity={0.15} strokeWidth={1.5} name="Download" />
                    <Area type="monotone" dataKey="upload" stroke="#00CC66" fill="#00CC66" fillOpacity={0.1} strokeWidth={1.5} name="Upload" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tickets Tab */}
        <TabsContent value="tickets" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => setTicketDialogOpen(true)} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="create-ticket-btn">
              <Plus className="w-4 h-4 mr-2" /> Buat Komplain
            </Button>
          </div>
          <Card className="border border-border/50 rounded-sm" data-testid="tickets-table">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs uppercase tracking-wider">ID</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Subjek</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Prioritas</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Tanggal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tickets.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Belum ada komplain</TableCell></TableRow>
                  ) : tickets.map(t => (
                    <TableRow key={t.ticket_id} className="hover:bg-muted/50">
                      <TableCell className="font-mono text-xs">{t.ticket_id}</TableCell>
                      <TableCell className="text-sm">{t.subject}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-xs rounded-sm ${t.priority === "high" ? "bg-[#FF3B30]/15 text-[#FF3B30]" : t.priority === "medium" ? "bg-[#FF9500]/15 text-[#FF9500]" : "bg-muted text-muted-foreground"}`}>
                          {t.priority}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-xs rounded-sm ${t.status === "open" ? "bg-[#0057FF]/15 text-[#0057FF]" : "bg-[#00CC66]/15 text-[#00CC66]"}`}>
                          {t.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{t.created_at ? new Date(t.created_at).toLocaleDateString("id-ID") : "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Ticket Dialog */}
      <Dialog open={ticketDialogOpen} onOpenChange={setTicketDialogOpen}>
        <DialogContent className="max-w-md rounded-sm">
          <DialogHeader><DialogTitle className="font-['Chivo']">Buat Komplain</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2"><Label>Subjek</Label><Input value={ticketForm.subject} onChange={e => setTicketForm({...ticketForm, subject: e.target.value})} className="rounded-sm" placeholder="Contoh: Internet lambat" data-testid="input-ticket-subject" /></div>
            <div className="space-y-2"><Label>Pesan</Label><Textarea value={ticketForm.message} onChange={e => setTicketForm({...ticketForm, message: e.target.value})} className="rounded-sm min-h-[100px]" placeholder="Jelaskan masalah Anda..." data-testid="input-ticket-message" /></div>
            <div className="space-y-2">
              <Label>Prioritas</Label>
              <Select value={ticketForm.priority} onValueChange={v => setTicketForm({...ticketForm, priority: v})}>
                <SelectTrigger className="rounded-sm" data-testid="select-ticket-priority"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Rendah</SelectItem>
                  <SelectItem value="medium">Sedang</SelectItem>
                  <SelectItem value="high">Tinggi</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setTicketDialogOpen(false)} className="rounded-sm">Batal</Button>
              <Button onClick={handleCreateTicket} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="submit-ticket-btn">Kirim</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
