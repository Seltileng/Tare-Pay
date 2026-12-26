# Tare-pay

Tare-pay is a cooperative finance platform for modern Nigerian cooperative societies, combining a Next.js App Router frontend with a production-ready Supabase PostgreSQL double-entry ledger backend. It supports member savings, share capital, guarantor-backed loans with dual executive approval, dedicated virtual accounts, KYC verification, governance metrics, and regulatory reporting.

## Table of Contents

- [Core Features](#core-features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Database Schema & Accounting Model](#database-schema--accounting-model)
- [API Reference](#api-reference)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Security & Compliance](#security--compliance)

## Core Features

### Frontend & UI
- **Landing & Auth Flows**: Public landing page (`/`), plus login, registration, and forgot-password routes under `app/(auth)/`.
- **Member & Admin Shells**: Role-aware layout shells (`components/layout/`), role switcher, dark/light theme toggle, and command palette.
- **Dashboard & UX Components**: Balance hero card, interactive Recharts visualizations, financial health widget, obligations timeline, announcements carousel, notifications popover, transaction drawer, and reusable data table/UI primitives.
- **Client Security UX**: Biometric lock, transaction PIN, and session timeout modals, backed by Zustand stores (`stores/`) and mock API fixtures (`mocks/`) for frontend development.

### Double-Entry Cooperative Backend
- **Strict Kobo Accounting**: All monetary values are stored as `BIGINT` in integer kobo (`1 NGN = 100 kobo`), and interest rates are stored in basis points (`100 bps = 1.00%`).
- **Balanced, Immutable Ledger**: Deferred database constraint triggers ensure every posted transaction balances, while `ledger_entries` and `audit_logs` are immutable via trigger.
- **Share Capital Cap**: Enforces the 20% maximum share capital holding ratio per member (Nigerian Co-operative Societies Act) inside `purchase_shares`.
- **Guarantor-Backed Lending & Dual Sign-Off**: Atomic loan application with exact-kobo amortization schedules, guarantor exposure checks, automatic progression once required guarantors approve, and mandatory dual executive approval (`president` + `treasurer`) before disbursement.
- **Governance & Regulatory Reporting**: Real-time cooperative metrics (liquidity, loan portfolio, PAR/NPL, membership) and annual return exports in JSON or CSV formatted for State Ministry of Commerce & Cooperatives filings.

### External Provider Integrations
- **Payments & Virtual Accounts**: Paystack and Monnify support for dedicated virtual account provisioning and HMAC-verified payment webhooks (`lib/server/providers/payments.ts`).
- **KYC Verification**: Nigerian NIN and BVN verification via Prembly (IdentityPass) or Smile ID (`lib/server/providers/kyc.ts`).
- **Notifications**: SMS/OTP alerts via Termii and email notifications via Resend with Brevo fallback (`lib/server/providers/notifications.ts`).

## Tech Stack

- **Framework**: Next.js 14 (App Router), React 18, TypeScript 5
- **Styling & UI**: Tailwind CSS 3, Framer Motion, Lucide Icons, Sonner, `next-themes`
- **State & Validation**: Zustand 5, Zod 3
- **Charts**: Recharts 2
- **Database & Auth**: Supabase (PostgreSQL, Row Level Security, PL/pgSQL RPCs, `@supabase/ssr`, `@supabase/supabase-js`*)
- **Integrations**: Paystack / Monnify, Prembly / Smile ID, Termii, Resend / Brevo

> **Note:** `@supabase/ssr` and `@supabase/supabase-js` are imported by `lib/supabase/*` and `utils/supabase/*` but are not yet listed in `package.json`. Install them during setup (see [Getting Started](#getting-started)).

## Project Structure

```text
tare-pay/
├── app/
│   ├── (auth)/                     # Login, register, and forgot-password pages
│   ├── (member)/                   # Member role route group layout
│   ├── (admin)/                    # Admin role route group layout
│   ├── api/                        # Next.js Route Handlers (REST API)
│   │   ├── admin/
│   │   │   ├── metrics/            # Cooperative governance metrics
│   │   │   └── reports/annual-return/  # Annual return export (JSON / CSV)
│   │   ├── kyc/verify/             # NIN / BVN verification
│   │   ├── loans/
│   │   │   ├── apply/              # Loan application + amortization schedule
│   │   │   └── [id]/
│   │   │       ├── guarantee/      # Guarantor approve / decline
│   │   │       └── executive-approve/  # President + Treasurer dual sign-off
│   │   ├── payments/
│   │   │   ├── manual/             # Treasurer / Admin manual deposit posting
│   │   │   ├── virtual-account/    # Dedicated virtual account provisioning
│   │   │   └── webhook/            # Paystack & Monnify HMAC webhooks
│   │   └── shares/purchase/        # Member share capital purchases
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                    # Public landing page
├── components/
│   ├── features/                   # Charts, cards, modals, drawers, widgets
│   ├── layout/                     # Member/admin shells, theme & role switchers
│   └── ui/                         # Base UI primitives (button, card, table, etc.)
├── lib/
│   ├── server/
│   │   ├── auth.ts                 # Cookie-based session & role guards
│   │   ├── csv.ts                  # CSV export builder
│   │   ├── http.ts                 # ApiError, JSON envelope, idempotency helpers
│   │   ├── loans.ts                # Amortization schedule calculator
│   │   ├── money.ts                # Integer kobo & identifier masking helpers
│   │   └── providers/              # KYC, payments, and notification adapters
│   ├── supabase/
│   │   ├── admin.ts                # Server-only service-role client (bypasses RLS)
│   │   ├── client.ts               # Typed browser client (anon/publishable key)
│   │   └── server.ts               # Typed server client (cookie session, RLS)
│   ├── nigerian-data.ts            # Nigerian states and bank constants
│   └── utils.ts                    # Shared frontend utilities
├── utils/supabase/                 # Middleware & cookie session helpers
├── stores/                         # Zustand stores (auth, notifications, onboarding)
├── mocks/                          # Mock API & fixture data for UI development
├── supabase/migrations/
│   └── 001_initial_schema.sql      # Schema, enums, triggers, RPCs, and RLS policies
├── types/
│   ├── database.ts                 # Generated/typed Supabase database definitions
│   └── index.ts                    # Frontend domain types
├── middleware.ts                   # Supabase session refresh middleware
└── .env.example                    # Environment variable template
```

## Database Schema & Accounting Model

Defined in [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql):

### Tables
| Table | Purpose |
| :--- | :--- |
| `cooperative_settings` | Single-row policy config (registration info, 3× loan multiplier, 20% share cap, ₦1,000 share unit price, minimum 2 guarantors). |
| `profiles` | Extends `auth.users` with member number, role, status, KYC flags, next of kin, and virtual account details. |
| `accounts` | System GL accounts (`cash_bank`, `interest_income`, `penalty_income`, `reserve_fund`, `operational_expense`) and member accounts (`ordinary_savings`, `target_savings`, `fixed_deposit`, `share_capital`, `loan_principal`). |
| `transactions` | Financial transaction headers with unique idempotency `reference`, type, status, channel, and metadata. |
| `ledger_entries` | Immutable debit/credit legs tied to `transactions` and `accounts`. |
| `loans` | Loan applications, interest configuration (flat/reducing, bps), tenure, moratorium, and dual sign-off fields. |
| `loan_guarantors` | Guarantor pledges, exposure amounts, and approve/decline status. |
| `repayment_schedules` | Installment-level principal, interest, penalty, due date, and payment status. |
| `audit_logs` | Immutable audit trail of privileged and sensitive actions. |

### Normal Balance Convention
- **Debit-normal** (`Debit +`, `Credit -`): `cash_bank`, `loan_principal`, `operational_expense`
- **Credit-normal** (`Credit +`, `Debit -`): `ordinary_savings`, `target_savings`, `fixed_deposit`, `share_capital`, `interest_income`, `penalty_income`, `reserve_fund`

### Roles
`member`, `treasurer`, `president`, `auditor`, `admin`

### Key PL/pgSQL RPCs
- `post_double_entry_transaction` — Atomic, idempotent balanced ledger posting
- `purchase_shares` — Enforces the 20% share capital cap
- `check_loan_eligibility` & `check_guarantor_exposure` — Policy & risk checks
- `apply_for_loan` — Atomic loan creation, guarantor links, and amortization schedule
- `respond_to_guarantor_request` — Auto-advances loan to executive approval when requirements are met
- `executive_approve_loan` — Dual President + Treasurer sign-off and atomic disbursement
- `get_cooperative_metrics` — Governance dashboard aggregates
- `get_annual_return_report` — Financial-year member register and flow summary

## API Reference

All routes return JSON wrapped as `{ "ok": true, "data": ... }` (except CSV downloads). Money mutation endpoints accept an `Idempotency-Key` (or `x-idempotency-key`) header or `reference` field.

| Method | Endpoint | Access | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/kyc/verify` | Authenticated member | Verifies 11-digit `nin` or `bvn`; activates `pending_kyc` profile once both pass. |
| `POST` | `/api/shares/purchase` | Authenticated member | Purchases shares from `savings` or `external`; enforces idempotency and 20% cap. |
| `POST` | `/api/loans/apply` | Authenticated member | Validates eligibility & guarantor exposure; stores exact-kobo repayment schedule. |
| `POST` | `/api/loans/[id]/guarantee` | Authenticated guarantor | `approved` or `declined` (requires `rejection_reason` when declining). |
| `POST` | `/api/loans/[id]/executive-approve` | `president`, `treasurer` | Dual sign-off (`approve`/`reject`); `admin` cannot bypass. |
| `POST` | `/api/payments/virtual-account` | Authenticated member | Idempotently provisions a Paystack or Monnify dedicated virtual account. |
| `POST` | `/api/payments/manual` | `treasurer`, `admin` | Logs verified manual deposits with required `proof_url` and audit log entry. |
| `POST` | `/api/payments/webhook` | Public (HMAC-signed) | Verifies `x-paystack-signature` or `monnify-signature` against raw body; posts double-entry deposit. |
| `GET` | `/api/admin/metrics` | `treasurer`, `president`, `auditor`, `admin` | Returns cooperative liquidity, loan portfolio, PAR/NPL, and member metrics. |
| `GET` | `/api/admin/reports/annual-return` | `treasurer`, `president`, `auditor`, `admin` | Supports `?year=YYYY&format=json|csv` for regulatory filing. |

## Getting Started

### Prerequisites
- Node.js `18+` and npm
- A Supabase project (cloud or local CLI)
- Optional sandbox/test credentials for Paystack/Monnify, Prembly/Smile ID, Termii, and Resend/Brevo

### 1. Clone and install dependencies
```bash
git clone https://github.com/your-repo/tare-pay.git
cd tare-pay
npm install
npm install @supabase/ssr @supabase/supabase-js
```

### 2. Configure environment variables
Copy the template and fill in your credentials (never commit `.env.local` or `.env`):
```bash
cp .env.example .env.local
```
See [Environment Variables](#environment-variables) below for all supported keys.

### 3. Apply the database migration
Run [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) in your Supabase SQL Editor, or push it via the Supabase CLI:
```bash
supabase db push
```
This creates all enums, tables, sequences, system GL accounts, triggers, PL/pgSQL RPCs, and Row Level Security policies.

### 4. Run the application
```bash
npm run dev      # Start development server at http://localhost:3000
npm run lint     # Run ESLint checks
npm run build    # Create production build
npm run start    # Start production server
```

## Environment Variables

All keys are documented in [`.env.example`](.env.example):

- **Supabase**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), and server-only `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`).
- **Payments** (`PAYMENTS_PROVIDER=paystack|monnify`):
  - Paystack: `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_DVA_PREFERRED_BANK`
  - Monnify: `MONNIFY_BASE_URL`, `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE`
- **KYC** (`KYC_PROVIDER=prembly|smile_id`):
  - Prembly: `PREMBLY_BASE_URL`, `PREMBLY_API_KEY`, `PREMBLY_APP_ID`
  - Smile ID: `SMILE_ID_BASE_URL`, `SMILE_ID_PARTNER_ID`, `SMILE_ID_API_KEY`
- **Notifications**:
  - Termii (SMS/OTP): `TERMII_BASE_URL`, `TERMII_API_KEY`, `TERMII_SENDER_ID`, `TERMII_CHANNEL`
  - Email: `EMAIL_FROM`, `EMAIL_FROM_NAME`, `RESEND_API_KEY`, `BREVO_API_KEY`

## Security & Compliance

- **Row Level Security (RLS)**: Enabled on all 9 tables; browser and server cookie clients (`lib/supabase/client.ts`, `lib/supabase/server.ts`) always obey RLS.
- **Service-Role Isolation**: `lib/supabase/admin.ts` throws if imported in client code and must only be used inside verified API routes/webhooks after auth, role, signature, and Zod validation.
- **Privilege & Integrity Guards**: Database triggers prevent self-escalation of privileged `profiles` columns, unauthorized loan state transitions, direct mutation of guarantor pledge amounts, and modification/deletion of `ledger_entries` or `audit_logs`.
- **Webhook Verification**: `/api/payments/webhook` reads the raw request body before JSON parsing to validate Paystack and Monnify HMAC signatures accurately.
- **NDPR Compliance**: Raw NIN and BVN numbers are never persisted to `audit_logs`; identifiers are masked before logging via `maskIdentifier`.
