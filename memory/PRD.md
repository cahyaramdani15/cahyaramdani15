# NetCore ISP Management System - PRD

## Original Problem Statement
Build a comprehensive ISP management system (RT RW Net) called "NetCore ISP Management System" with:
- Multi MikroTik Router management
- Multi OLT (GPON/EPON) management
- Customer management
- Billing & Payment system (Manual + Midtrans)
- Auto-isolation
- Real-time monitoring (mocked for MVP)
- Customer portal
- Dashboard Admin
- Role-based access (Super Admin, Admin Cabang, Teknisi, Pelanggan)
- Google OAuth + JWT authentication
- Dark/Light mode

## Architecture
- **Frontend**: React + Tailwind CSS + Shadcn UI + Recharts
- **Backend**: FastAPI (Python)
- **Database**: MongoDB
- **Auth**: JWT + Google OAuth (Emergent Auth)
- **Payment**: Midtrans infrastructure (manual payments active)

## User Personas
1. **Super Admin** - Full access, multi-branch management
2. **Admin Cabang** - Branch-level customer/billing management
3. **Teknisi** - Monitoring and technical operations
4. **Pelanggan** - Self-service portal

## What's Been Implemented (Feb 2026)
- [x] JWT + Google OAuth authentication
- [x] Role-based access control (4 roles)
- [x] Dashboard with real-time stats and charts
- [x] Customer CRUD with search/filter
- [x] MikroTik Router management with mock monitoring
- [x] OLT management with mock ONU monitoring
- [x] Invoice/Billing system with monthly generation
- [x] Payment recording (manual: cash, transfer, e-wallet)
- [x] Customer portal (status, bills, bandwidth, complaints)
- [x] Auto-isolation check system
- [x] Branch management
- [x] User management
- [x] Activity logs
- [x] Ticket/complaint system
- [x] Dark/Light mode toggle
- [x] Mobile responsive design
- [x] Seed data (20 customers, 5 routers, 3 OLTs, 3 branches)

## Prioritized Backlog
### P0 (Critical)
- [ ] Real MikroTik API integration
- [ ] Real OLT SSH/Telnet/SNMP integration
- [ ] Midtrans payment gateway with actual keys

### P1 (High)
- [ ] WhatsApp notification integration
- [ ] Telegram notification for admins
- [ ] PPPoE management page
- [ ] Invoice PDF generation/download
- [ ] Auto-isolation cron job
- [ ] Real-time WebSocket monitoring

### P2 (Medium)
- [ ] Deposit system for customers
- [ ] Reseller management
- [ ] Financial reports with Excel/PDF export
- [ ] Backup system
- [ ] IP conflict detection
- [ ] Midnight login alerts

### P3 (Nice to have)
- [ ] Multi-tenant isolation
- [ ] External API for 3rd party
- [ ] Uptime monitoring
- [ ] KTP photo upload
- [ ] Bandwidth graph per customer
