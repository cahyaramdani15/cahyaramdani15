import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/App";
import { useTheme } from "@/components/ThemeProvider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  LayoutDashboard, Users, Router, Radio, FileText, CreditCard,
  Settings, Bell, Sun, Moon, ChevronLeft, ChevronRight, Menu,
  LogOut, User, Wifi, Shield, MonitorSpeaker, X, Globe, Network
} from "lucide-react";

const adminNav = [
  { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { path: "/customers", label: "Pelanggan", icon: Users, roles: ["super_admin", "admin_cabang"] },
  { path: "/pppoe", label: "PPPoE", icon: Network, roles: ["super_admin", "admin_cabang", "teknisi"] },
  { path: "/routers", label: "MikroTik", icon: Router, roles: ["super_admin", "admin_cabang", "teknisi"] },
  { path: "/olts", label: "OLT / ONU", icon: Radio, roles: ["super_admin", "admin_cabang", "teknisi"] },
  { path: "/billing", label: "Tagihan", icon: FileText, roles: ["super_admin", "admin_cabang"] },
  { path: "/payments", label: "Pembayaran", icon: CreditCard, roles: ["super_admin", "admin_cabang"] },
  { path: "/settings", label: "Pengaturan", icon: Settings, roles: ["super_admin"] },
];

const customerNav = [
  { path: "/portal", label: "Portal Pelanggan", icon: MonitorSpeaker },
];

export const Layout = ({ children }) => {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = user?.role === "pelanggan" ? customerNav : adminNav;
  const filteredNav = navItems.filter(item => !item.roles || item.roles.includes(user?.role));

  const roleLabels = {
    super_admin: "Super Admin",
    admin_cabang: "Admin Cabang",
    teknisi: "Teknisi",
    pelanggan: "Pelanggan",
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="h-16 flex items-center px-4 border-b border-border/40">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-8 h-8 rounded-sm bg-[#0057FF] flex items-center justify-center flex-shrink-0">
            <Wifi className="w-4 h-4 text-white" />
          </div>
          {!collapsed && (
            <div className="animate-fade-in-up">
              <h1 className="font-bold text-sm tracking-tight font-['Chivo']" data-testid="app-title">NetCore</h1>
              <p className="text-[10px] text-muted-foreground tracking-widest uppercase">ISP Management</p>
            </div>
          )}
        </div>
      </div>

      {/* Navigation */}
      <ScrollArea className="flex-1 py-4">
        <nav className="space-y-1 px-3">
          {filteredNav.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                data-testid={`nav-${item.path.replace("/", "")}`}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-sm text-sm font-medium transition-colors duration-200
                  ${isActive
                    ? "bg-[#0057FF] text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
              >
                <item.icon className="w-4 h-4 flex-shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </ScrollArea>

      {/* User section */}
      <div className="border-t border-border/40 p-3">
        <div className="flex items-center gap-3 px-2">
          <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
            {user?.picture ? (
              <img src={user.picture} alt="" className="w-8 h-8 rounded-full" />
            ) : (
              <User className="w-4 h-4 text-muted-foreground" />
            )}
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user?.name}</p>
              <p className="text-xs text-muted-foreground truncate">{roleLabels[user?.role] || user?.role}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Desktop Sidebar */}
      <aside
        data-testid="sidebar"
        className={`hidden lg:flex flex-col border-r border-border/40 backdrop-blur-xl bg-[hsl(var(--sidebar-bg))] transition-[width] duration-300 ${collapsed ? "w-16" : "w-60"}`}
      >
        <SidebarContent />
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="absolute bottom-20 -right-3 w-6 h-6 rounded-full bg-background border border-border flex items-center justify-center hover:bg-muted z-50 hidden lg:flex"
          data-testid="sidebar-toggle"
        >
          {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
        </button>
      </aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-64 bg-background border-r border-border/40">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-16 border-b border-border/40 flex items-center justify-between px-4 md:px-6 backdrop-blur-md bg-background/80 sticky top-0 z-30" data-testid="header">
          <div className="flex items-center gap-4">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden p-2 hover:bg-muted rounded-sm" data-testid="mobile-menu-btn">
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#0057FF]" />
              <span className="text-sm font-medium text-muted-foreground">
                {roleLabels[user?.role] || "User"}
              </span>
              {user?.branch_id && (
                <Badge variant="outline" className="text-xs">{user.branch_id}</Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Theme Toggle */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="rounded-sm"
              data-testid="theme-toggle"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>

            {/* Notifications */}
            <Button variant="ghost" size="icon" className="rounded-sm relative" data-testid="notifications-btn">
              <Bell className="w-4 h-4" />
              <span className="absolute top-1 right-1 w-2 h-2 bg-[#FF3B30] rounded-full" />
            </Button>

            {/* User Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-sm" data-testid="user-menu-btn">
                  <User className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <div className="px-2 py-1.5">
                  <p className="text-sm font-medium">{user?.name}</p>
                  <p className="text-xs text-muted-foreground">{user?.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} data-testid="logout-btn">
                  <LogOut className="w-4 h-4 mr-2" /> Keluar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-auto" data-testid="main-content">
          <div className="max-w-[1600px] mx-auto p-4 md:p-6 lg:p-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
