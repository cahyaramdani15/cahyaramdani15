import { useState, useEffect } from "react";
import axios from "axios";
import { API, useAuth } from "@/App";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, Router, Radio, CreditCard, Wifi, AlertTriangle, TrendingUp, Activity } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, PieChart, Pie, Cell } from "recharts";

const CHART_COLORS = ["#0057FF", "#00CC66", "#FF3B30", "#FF9500"];

export default function DashboardPage() {
  const { user, token } = useAuth();
  const [stats, setStats] = useState(null);
  const [charts, setCharts] = useState(null);
  const [loading, setLoading] = useState(true);

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, chartsRes] = await Promise.all([
          axios.get(`${API}/dashboard/stats`, { headers, withCredentials: true }),
          axios.get(`${API}/dashboard/charts`, { headers, withCredentials: true }),
        ]);
        setStats(statsRes.data);
        setCharts(chartsRes.data);
      } catch (err) {
        console.error("Dashboard fetch error:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-28 bg-muted/50 rounded-sm animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const statCards = [
    { label: "Total Pelanggan", value: stats?.total_customers || 0, icon: Users, color: "#0057FF", sub: `${stats?.active_customers || 0} aktif` },
    { label: "Pelanggan Aktif", value: stats?.active_customers || 0, icon: Wifi, color: "#00CC66", sub: "Online sekarang" },
    { label: "Isolir", value: stats?.isolated_customers || 0, icon: AlertTriangle, color: "#FF3B30", sub: "Belum bayar" },
    { label: "Total Router", value: stats?.total_routers || 0, icon: Router, color: "#0057FF", sub: "MikroTik" },
    { label: "Total OLT", value: stats?.total_olts || 0, icon: Radio, color: "#FF9500", sub: `${stats?.total_onus || 0} ONU` },
    { label: "PPPoE Aktif", value: stats?.active_pppoe || 0, icon: Activity, color: "#00CC66", sub: "Koneksi aktif" },
    { label: "Pemasukan Bulan Ini", value: `Rp ${((stats?.total_revenue || 0) / 1000000).toFixed(1)}M`, icon: TrendingUp, color: "#00CC66", sub: "Revenue" },
    { label: "Tagihan Belum Bayar", value: stats?.unpaid_invoices || 0, icon: CreditCard, color: "#FF3B30", sub: "Invoice unpaid" },
  ];

  return (
    <div className="space-y-6" data-testid="dashboard-page">
      {/* Welcome */}
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight font-['Chivo']">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">Selamat datang kembali, {user?.name}</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-testid="stats-grid">
        {statCards.map((card, i) => (
          <Card
            key={i}
            className={`border border-border/50 rounded-sm hover:border-primary/30 transition-colors duration-200 animate-fade-in-up stagger-${i + 1}`}
            data-testid={`stat-card-${i}`}
          >
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium">{card.label}</p>
                  <p className="text-2xl font-bold mt-2 font-['Chivo']">{card.value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{card.sub}</p>
                </div>
                <div className="w-10 h-10 rounded-sm flex items-center justify-center" style={{ backgroundColor: `${card.color}15` }}>
                  <card.icon className="w-5 h-5" style={{ color: card.color }} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
        {/* Revenue Chart */}
        <Card className="lg:col-span-2 border border-border/50 rounded-sm" data-testid="revenue-chart">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium uppercase tracking-widest text-muted-foreground">Pemasukan Bulanan</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts?.revenue_chart || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickFormatter={v => `${(v/1000000).toFixed(0)}M`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "2px", fontSize: 12 }}
                    formatter={v => [`Rp ${v.toLocaleString("id-ID")}`, "Revenue"]}
                  />
                  <Bar dataKey="revenue" fill="#0057FF" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Package Distribution */}
        <Card className="border border-border/50 rounded-sm" data-testid="package-chart">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium uppercase tracking-widest text-muted-foreground">Distribusi Paket</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[280px] flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts?.package_distribution || []}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={90}
                    dataKey="value"
                    paddingAngle={2}
                  >
                    {(charts?.package_distribution || []).map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "2px", fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-3 mt-2">
              {(charts?.package_distribution || []).map((item, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                  <span className="text-muted-foreground">{item.name}: {item.value}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* User Activity Chart */}
      <Card className="border border-border/50 rounded-sm" data-testid="activity-chart">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium uppercase tracking-widest text-muted-foreground">Aktivitas User 24 Jam</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts?.user_activity || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="hour" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "2px", fontSize: 12 }} />
                <Area type="monotone" dataKey="active" stroke="#0057FF" fill="#0057FF" fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
