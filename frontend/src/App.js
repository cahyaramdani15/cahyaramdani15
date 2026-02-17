import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import "@/App.css";

import { ThemeProvider } from "@/components/ThemeProvider";
import { Layout } from "@/components/Layout";
import LoginPage from "@/pages/LoginPage";
import DashboardPage from "@/pages/DashboardPage";
import CustomersPage from "@/pages/CustomersPage";
import RoutersPage from "@/pages/RoutersPage";
import OLTsPage from "@/pages/OLTsPage";
import BillingPage from "@/pages/BillingPage";
import PaymentsPage from "@/pages/PaymentsPage";
import SettingsPage from "@/pages/SettingsPage";
import CustomerPortalPage from "@/pages/CustomerPortalPage";
import PPPoEPage from "@/pages/PPPoEPage";
import PublicPage from "@/pages/PublicPage";
import { Toaster } from "@/components/ui/sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

// Auth Context
export const AuthContext = createContext(null);

export const useAuth = () => useContext(AuthContext);

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem("nc_token"));
  const [loading, setLoading] = useState(true);

  const login = useCallback(async (email, password) => {
    const res = await axios.post(`${API}/auth/login`, { email, password });
    const { token: t, user: u } = res.data;
    localStorage.setItem("nc_token", t);
    setToken(t);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try {
      await axios.post(`${API}/auth/logout`, {}, { withCredentials: true, headers: token ? { Authorization: `Bearer ${token}` } : {} });
    } catch (e) { /* ignore */ }
    localStorage.removeItem("nc_token");
    setToken(null);
    setUser(null);
  }, [token]);

  const checkAuth = useCallback(async () => {
    try {
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await axios.get(`${API}/auth/me`, { withCredentials: true, headers });
      setUser(res.data);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { checkAuth(); }, [checkAuth]);

  return (
    <AuthContext.Provider value={{ user, token, login, logout, loading, setUser, checkAuth }}>
      {children}
    </AuthContext.Provider>
  );
};

// Auth Callback for Google OAuth
const AuthCallback = () => {
  const navigate = useNavigate();
  const { setUser, checkAuth } = useAuth();
  const hasProcessed = useRef(false);

  useEffect(() => {
    if (hasProcessed.current) return;
    hasProcessed.current = true;

    const hash = window.location.hash;
    const sessionId = new URLSearchParams(hash.replace("#", "?")).get("session_id");
    if (!sessionId) { navigate("/login"); return; }

    (async () => {
      try {
        const res = await axios.post(`${API}/auth/session`, { session_id: sessionId }, { withCredentials: true });
        setUser(res.data);
        // Store token if returned
        if (res.data.session_token) {
          localStorage.setItem("nc_token", res.data.session_token);
        }
        navigate("/dashboard", { state: { user: res.data } });
      } catch {
        navigate("/login");
      }
    })();
  }, [navigate, setUser, checkAuth]);

  return <div className="flex items-center justify-center h-screen bg-background"><div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" /></div>;
};

// Protected Route
const ProtectedRoute = ({ children, roles }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="flex items-center justify-center h-screen bg-background"><div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" /></div>;
  }
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
};

function AppRouter() {
  const location = useLocation();

  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  // Check URL fragment for session_id synchronously
  if (location.hash?.includes("session_id=")) {
    return <AuthCallback />;
  }

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/web" element={<PublicPage />} />
      <Route path="/dashboard" element={<ProtectedRoute><Layout><DashboardPage /></Layout></ProtectedRoute>} />
      <Route path="/customers" element={<ProtectedRoute roles={["super_admin", "admin_cabang"]}><Layout><CustomersPage /></Layout></ProtectedRoute>} />
      <Route path="/pppoe" element={<ProtectedRoute roles={["super_admin", "admin_cabang", "teknisi"]}><Layout><PPPoEPage /></Layout></ProtectedRoute>} />
      <Route path="/routers" element={<ProtectedRoute roles={["super_admin", "admin_cabang", "teknisi"]}><Layout><RoutersPage /></Layout></ProtectedRoute>} />
      <Route path="/olts" element={<ProtectedRoute roles={["super_admin", "admin_cabang", "teknisi"]}><Layout><OLTsPage /></Layout></ProtectedRoute>} />
      <Route path="/billing" element={<ProtectedRoute roles={["super_admin", "admin_cabang"]}><Layout><BillingPage /></Layout></ProtectedRoute>} />
      <Route path="/payments" element={<ProtectedRoute roles={["super_admin", "admin_cabang"]}><Layout><PaymentsPage /></Layout></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute roles={["super_admin"]}><Layout><SettingsPage /></Layout></ProtectedRoute>} />
      <Route path="/portal" element={<ProtectedRoute roles={["pelanggan"]}><Layout><CustomerPortalPage /></Layout></ProtectedRoute>} />
      <Route path="/" element={<Navigate to="/web" replace />} />
      <Route path="*" element={<Navigate to="/web" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <AppRouter />
          <Toaster position="top-right" />
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
