import { useState, useEffect } from "react";
import axios from "axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Wifi, MapPin, Check, ArrowRight, Zap, Shield, Clock, Phone, ChevronDown, X, Sun, Moon } from "lucide-react";
import { toast, Toaster } from "sonner";
import { useNavigate } from "react-router-dom";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function PublicPage() {
  const navigate = useNavigate();
  const [packages, setPackages] = useState([]);
  const [coverageAreas, setCoverageAreas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkResult, setCheckResult] = useState(null);
  const [checkDistrict, setCheckDistrict] = useState("");
  const [checkVillage, setCheckVillage] = useState("");
  const [checking, setChecking] = useState(false);
  const [regOpen, setRegOpen] = useState(false);
  const [regForm, setRegForm] = useState({ name: "", phone: "", email: "", address: "", district: "", village: "", package_id: "", connection_type: "ftth", notes: "" });
  const [registering, setRegistering] = useState(false);
  const [regSuccess, setRegSuccess] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem("nc_theme") || "dark");

  useEffect(() => {
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(theme);
    localStorage.setItem("nc_theme", theme);
  }, [theme]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [pkgRes, areaRes] = await Promise.all([
          axios.get(`${API}/public/packages`),
          axios.get(`${API}/public/coverage-areas`),
        ]);
        setPackages(pkgRes.data);
        setCoverageAreas(areaRes.data);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    fetchData();
  }, []);

  const districts = [...new Set(coverageAreas.map(a => a.district))].sort();
  const villages = coverageAreas.filter(a => a.district === checkDistrict).map(a => a.village).sort();

  const handleCheck = async () => {
    if (!checkDistrict) { toast.error("Pilih kecamatan terlebih dahulu"); return; }
    setChecking(true);
    try {
      const res = await axios.post(`${API}/public/check-coverage`, { district: checkDistrict, village: checkVillage });
      setCheckResult(res.data);
    } catch { toast.error("Gagal mengecek coverage"); }
    finally { setChecking(false); }
  };

  const handleRegister = async () => {
    if (!regForm.name || !regForm.phone || !regForm.address || !regForm.package_id) {
      toast.error("Lengkapi semua field yang wajib diisi");
      return;
    }
    setRegistering(true);
    try {
      const res = await axios.post(`${API}/public/register`, regForm);
      setRegSuccess(res.data);
      setRegOpen(false);
      toast.success("Pendaftaran berhasil!");
    } catch (err) { toast.error(err.response?.data?.detail || "Gagal mendaftar"); }
    finally { setRegistering(false); }
  };

  const openRegister = (pkg = null) => {
    setRegForm({
      name: "", phone: "", email: "", address: "",
      district: checkDistrict, village: checkVillage,
      package_id: pkg?.package_id || "",
      connection_type: "ftth", notes: "",
    });
    setRegOpen(true);
  };

  return (
    <div className="min-h-screen bg-background" data-testid="public-page">
      <Toaster position="top-right" />

      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border/40 backdrop-blur-lg bg-background/80">
        <div className="max-w-6xl mx-auto flex items-center justify-between h-16 px-4 md:px-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-sm bg-[#0057FF] flex items-center justify-center">
              <Wifi className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-sm tracking-tight font-['Chivo']">NetCore</h1>
              <p className="text-[10px] text-muted-foreground tracking-widest uppercase">Internet Provider</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="rounded-sm" data-testid="public-theme-toggle">
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
            <Button variant="outline" size="sm" className="rounded-sm text-xs" onClick={() => navigate("/login")} data-testid="public-login-btn">
              Login Admin
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative py-20 md:py-32 overflow-hidden">
        <div className="absolute inset-0 opacity-15">
          <div className="absolute top-1/3 left-1/4 w-[500px] h-[500px] bg-[#0057FF] rounded-full blur-[180px]" />
          <div className="absolute bottom-1/4 right-1/3 w-[300px] h-[300px] bg-[#00CC66] rounded-full blur-[120px]" />
        </div>
        <div className="relative max-w-6xl mx-auto px-4 md:px-6">
          <div className="max-w-2xl">
            <Badge variant="outline" className="rounded-sm text-xs mb-6 border-[#0057FF]/30 text-[#0057FF]">
              <Zap className="w-3 h-3 mr-1" /> Internet Cepat & Stabil
            </Badge>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight font-['Chivo'] leading-[1.1]" data-testid="hero-title">
              Internet Fiber Optic untuk Rumah Anda
            </h1>
            <p className="text-base md:text-lg text-muted-foreground mt-6 max-w-lg leading-relaxed">
              Nikmati koneksi internet super cepat dengan jaringan fiber optic. Mulai dari Rp 150.000/bulan dengan kecepatan hingga 100 Mbps.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mt-8">
              <Button size="lg" className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC] h-12 px-8" onClick={() => document.getElementById("coverage-section")?.scrollIntoView({ behavior: "smooth" })} data-testid="cta-check-coverage">
                Cek Ketersediaan <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
              <Button size="lg" variant="outline" className="rounded-sm h-12 px-8" onClick={() => document.getElementById("packages-section")?.scrollIntoView({ behavior: "smooth" })} data-testid="cta-packages">
                Lihat Paket
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-16 border-t border-border/40">
        <div className="max-w-6xl mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { icon: Zap, title: "Super Cepat", desc: "Hingga 100 Mbps download & upload" },
              { icon: Shield, title: "Stabil", desc: "SLA 99.5% uptime tanpa gangguan" },
              { icon: Clock, title: "Support 24/7", desc: "Tim teknisi siap membantu kapan saja" },
              { icon: Phone, title: "Daftar Mudah", desc: "Cek area, pilih paket, langsung pasang" },
            ].map((f, i) => (
              <Card key={i} className="border border-border/50 rounded-sm hover:border-[#0057FF]/30 transition-colors">
                <CardContent className="p-6">
                  <div className="w-10 h-10 rounded-sm bg-[#0057FF]/10 flex items-center justify-center mb-4">
                    <f.icon className="w-5 h-5 text-[#0057FF]" />
                  </div>
                  <h3 className="font-semibold text-sm">{f.title}</h3>
                  <p className="text-xs text-muted-foreground mt-1">{f.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Coverage Check */}
      <section id="coverage-section" className="py-16 border-t border-border/40 bg-muted/30">
        <div className="max-w-6xl mx-auto px-4 md:px-6">
          <div className="max-w-xl mx-auto text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight font-['Chivo']">Cek Ketersediaan Area</h2>
            <p className="text-sm text-muted-foreground mt-2">Masukkan lokasi Anda untuk melihat apakah layanan kami tersedia di wilayah Anda</p>
          </div>

          <Card className="max-w-lg mx-auto border border-border/50 rounded-sm" data-testid="coverage-check-card">
            <CardContent className="p-6 space-y-4">
              <div className="space-y-2">
                <Label className="text-sm">Kecamatan</Label>
                <Select value={checkDistrict} onValueChange={v => { setCheckDistrict(v); setCheckVillage(""); setCheckResult(null); }}>
                  <SelectTrigger className="rounded-sm" data-testid="select-district"><SelectValue placeholder="Pilih Kecamatan" /></SelectTrigger>
                  <SelectContent>
                    {districts.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {checkDistrict && villages.length > 0 && (
                <div className="space-y-2">
                  <Label className="text-sm">Kelurahan</Label>
                  <Select value={checkVillage} onValueChange={v => { setCheckVillage(v); setCheckResult(null); }}>
                    <SelectTrigger className="rounded-sm" data-testid="select-village"><SelectValue placeholder="Pilih Kelurahan" /></SelectTrigger>
                    <SelectContent>
                      {villages.map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <Button onClick={handleCheck} disabled={checking || !checkDistrict} className="w-full rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="check-coverage-btn">
                {checking ? <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" /> : <>
                  <MapPin className="w-4 h-4 mr-2" /> Cek Sekarang
                </>}
              </Button>

              {/* Result */}
              {checkResult && (
                <div className={`p-4 rounded-sm border ${checkResult.covered ? "border-[#00CC66]/30 bg-[#00CC66]/5" : "border-[#FF3B30]/30 bg-[#FF3B30]/5"}`} data-testid="coverage-result">
                  {checkResult.covered ? (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-6 h-6 rounded-full bg-[#00CC66] flex items-center justify-center">
                          <Check className="w-4 h-4 text-white" />
                        </div>
                        <p className="font-semibold text-sm text-[#00CC66]">Area Tercover!</p>
                      </div>
                      <p className="text-xs text-muted-foreground">Layanan internet NetCore tersedia di area {checkDistrict}{checkVillage ? ` / ${checkVillage}` : ""}. Pilih paket di bawah dan daftar sekarang!</p>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-6 h-6 rounded-full bg-[#FF3B30] flex items-center justify-center">
                          <X className="w-4 h-4 text-white" />
                        </div>
                        <p className="font-semibold text-sm text-[#FF3B30]">Belum Tercover</p>
                      </div>
                      <p className="text-xs text-muted-foreground">Maaf, layanan kami belum tersedia di area ini. Anda tetap bisa mendaftar dan kami akan menghubungi Anda saat area Anda sudah tercover.</p>
                      <Button variant="outline" size="sm" className="mt-3 rounded-sm text-xs" onClick={() => openRegister()} data-testid="register-anyway-btn">
                        Daftar Antrian
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Packages */}
      <section id="packages-section" className="py-16 border-t border-border/40">
        <div className="max-w-6xl mx-auto px-4 md:px-6">
          <div className="max-w-xl mx-auto text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight font-['Chivo']">Pilih Paket Internet</h2>
            <p className="text-sm text-muted-foreground mt-2">Berbagai pilihan paket sesuai kebutuhan Anda</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" data-testid="packages-grid">
            {packages.map((pkg, i) => (
              <Card key={pkg.package_id} className={`border rounded-sm transition-all duration-200 hover:scale-[1.02] ${i === 2 ? "border-[#0057FF] shadow-lg shadow-[#0057FF]/10" : "border-border/50 hover:border-[#0057FF]/30"}`} data-testid={`package-card-${pkg.package_id}`}>
                {i === 2 && (
                  <div className="bg-[#0057FF] text-white text-center text-xs font-semibold py-1.5 tracking-wider uppercase">
                    Populer
                  </div>
                )}
                <CardContent className="p-6">
                  <h3 className="font-bold text-base">{pkg.name}</h3>
                  <p className="text-xs text-muted-foreground mt-1">{pkg.description}</p>
                  <div className="mt-4 mb-5">
                    <span className="text-3xl font-black font-['Chivo']">Rp {(pkg.price / 1000).toFixed(0)}K</span>
                    <span className="text-sm text-muted-foreground">/bulan</span>
                  </div>
                  <div className="space-y-2 mb-6">
                    {pkg.features?.map((f, fi) => (
                      <div key={fi} className="flex items-center gap-2 text-xs">
                        <Check className="w-3.5 h-3.5 text-[#00CC66] flex-shrink-0" />
                        <span>{f}</span>
                      </div>
                    ))}
                  </div>
                  <Button onClick={() => openRegister(pkg)} className={`w-full rounded-sm text-sm ${i === 2 ? "bg-[#0057FF] hover:bg-[#0047CC]" : ""}`} variant={i === 2 ? "default" : "outline"} data-testid={`register-btn-${pkg.package_id}`}>
                    Daftar Sekarang
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Success Banner */}
      {regSuccess && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-md w-full px-4">
          <Card className="border-[#00CC66] bg-[#00CC66]/10 rounded-sm shadow-lg" data-testid="registration-success">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-sm text-[#00CC66]">Pendaftaran Berhasil!</p>
                  <p className="text-xs text-muted-foreground mt-1">{regSuccess.message}</p>
                  <p className="text-xs font-mono mt-2">ID: {regSuccess.registration_id}</p>
                </div>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setRegSuccess(null)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-border/40 py-8">
        <div className="max-w-6xl mx-auto px-4 md:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-[#0057FF]" />
            <span className="text-sm font-semibold">NetCore ISP</span>
          </div>
          <p className="text-xs text-muted-foreground">2026 NetCore Internet Service Provider. Semua hak dilindungi.</p>
        </div>
      </footer>

      {/* Registration Dialog */}
      <Dialog open={regOpen} onOpenChange={setRegOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto rounded-sm">
          <DialogHeader><DialogTitle className="font-['Chivo']">Daftar Pemasangan Baru</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Nama Lengkap *</Label>
              <Input value={regForm.name} onChange={e => setRegForm({...regForm, name: e.target.value})} className="rounded-sm" placeholder="Nama lengkap" data-testid="reg-name" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>No. HP *</Label>
                <Input value={regForm.phone} onChange={e => setRegForm({...regForm, phone: e.target.value})} className="rounded-sm" placeholder="08xxxxxxxxxx" data-testid="reg-phone" />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={regForm.email} onChange={e => setRegForm({...regForm, email: e.target.value})} className="rounded-sm" placeholder="email@mail.com" data-testid="reg-email" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Alamat Lengkap *</Label>
              <Textarea value={regForm.address} onChange={e => setRegForm({...regForm, address: e.target.value})} className="rounded-sm min-h-[80px]" placeholder="Jl. Merdeka No. 1, RT 01/RW 02" data-testid="reg-address" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Kecamatan *</Label>
                <Select value={regForm.district} onValueChange={v => setRegForm({...regForm, district: v, village: ""})}>
                  <SelectTrigger className="rounded-sm" data-testid="reg-district"><SelectValue placeholder="Pilih" /></SelectTrigger>
                  <SelectContent>{districts.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Kelurahan</Label>
                <Select value={regForm.village} onValueChange={v => setRegForm({...regForm, village: v})}>
                  <SelectTrigger className="rounded-sm" data-testid="reg-village"><SelectValue placeholder="Pilih" /></SelectTrigger>
                  <SelectContent>{coverageAreas.filter(a => a.district === regForm.district).map(a => <SelectItem key={a.area_id} value={a.village}>{a.village}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Paket Internet *</Label>
                <Select value={regForm.package_id} onValueChange={v => setRegForm({...regForm, package_id: v})}>
                  <SelectTrigger className="rounded-sm" data-testid="reg-package"><SelectValue placeholder="Pilih paket" /></SelectTrigger>
                  <SelectContent>{packages.map(p => <SelectItem key={p.package_id} value={p.package_id}>{p.name} - Rp {p.price.toLocaleString("id-ID")}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Jenis Koneksi</Label>
                <Select value={regForm.connection_type} onValueChange={v => setRegForm({...regForm, connection_type: v})}>
                  <SelectTrigger className="rounded-sm" data-testid="reg-conn-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ftth">FTTH (Fiber Optic)</SelectItem>
                    <SelectItem value="wireless">Wireless</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Catatan</Label>
              <Input value={regForm.notes} onChange={e => setRegForm({...regForm, notes: e.target.value})} className="rounded-sm" placeholder="Catatan tambahan (opsional)" />
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => setRegOpen(false)} className="rounded-sm">Batal</Button>
              <Button onClick={handleRegister} disabled={registering} className="rounded-sm bg-[#0057FF] hover:bg-[#0047CC]" data-testid="submit-registration-btn">
                {registering ? <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" /> : "Daftar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
