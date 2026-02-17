# NetCore ISP Management System - PRD

## Original Problem Statement
Build comprehensive ISP management system (RT RW Net) "NetCore ISP Management System"

## Architecture
- Frontend: React + Tailwind CSS + Shadcn UI + Recharts
- Backend: FastAPI (Python)
- Database: MongoDB
- Auth: JWT + Google OAuth (Emergent Auth)

## What's Been Implemented (Feb 2026)

### Phase 1 (MVP)
- JWT + Google OAuth authentication
- Role-based access (Super Admin, Admin Cabang, Teknisi, Pelanggan)
- Dashboard with stats & charts
- Customer CRUD with search/filter
- MikroTik Router management with mock monitoring
- OLT management with mock monitoring
- Invoice/Billing with monthly generation
- Payment recording (cash/transfer/e-wallet)
- Customer portal
- Dark/Light mode

### Phase 2 (Current)
- **PPPoE Management** (Full):
  - Secrets: list, add, edit, delete, enable/disable, disconnect
  - Active sessions: real-time monitoring with bandwidth info
  - Profiles: CRUD for speed profiles (10M, 20M, 50M, 100M, Isolir)
  - Profile change from table dropdown
  - Connection type tracking (FTTH/ONU vs Wireless/AP)
- **ONU Management** (Enhanced):
  - ONU listing with customer mapping
  - Enable/Disable/Reboot ONU
  - Power levels (RX/TX)
- **Customer Enhancement**:
  - Connection type (FTTH/Wireless) visible in table
  - AP name field for wireless customers
- **Public Website** (/web):
  - Landing page for potential customers
  - Coverage area check (kecamatan/kelurahan)
  - Internet packages display with features
  - Online registration form
  - Admin-managed coverage areas & packages
- **Internet Packages** management
- **Coverage Areas** management (10 areas seeded)
- **Registration System** for new customers

## Prioritized Backlog
### P0
- Real MikroTik API integration (RouterOS API)
- Real OLT SSH/Telnet/SNMP integration
- Midtrans payment gateway activation

### P1
- WhatsApp notification (H-3, H, isolir, payment)
- WebSocket real-time PPPoE monitoring
- Invoice PDF generation
- Auto-isolation cron job
- Registration approval workflow

### P2
- Financial reports (Excel/PDF export)
- Deposit system
- Reseller management
- IP conflict detection
- Bandwidth graph per customer

### P3
- Multi-tenant isolation
- External API
- Uptime monitoring
- KTP photo upload
