-- =============================================================================
-- Tare Pay — Nigerian Cooperative Society Platform
-- Migration 001: Initial Production Schema, Double-Entry Ledger, Triggers,
--                PL/pgSQL Business Logic RPCs, and Row Level Security (RLS)
-- =============================================================================
-- All monetary amounts are strictly stored as BIGINT in kobo (1 NGN = 100 kobo).
-- Interest rates are stored in basis points (100 bps = 1.00%).
--
-- Double-Entry Normal Balance Sign Convention:
--   DEBIT-normal (Debit +, Credit -):
--     cash_bank, loan_principal, operational_expense
--   CREDIT-normal (Credit +, Debit -):
--     ordinary_savings, target_savings, fixed_deposit, share_capital,
--     interest_income, penalty_income, reserve_fund
--
-- Under this convention, every non-contra account maintains balance >= 0.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Extensions & Sequences
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SEQUENCE IF NOT EXISTS public.member_number_seq START 1 INCREMENT 1;
CREATE SEQUENCE IF NOT EXISTS public.loan_number_seq START 1 INCREMENT 1;

-- -----------------------------------------------------------------------------
-- 2. Enum Types
-- -----------------------------------------------------------------------------
CREATE TYPE public.user_role AS ENUM (
  'member',
  'treasurer',
  'president',
  'auditor',
  'admin'
);

CREATE TYPE public.member_status AS ENUM (
  'pending_kyc',
  'active',
  'dormant',
  'suspended',
  'withdrawn'
);

CREATE TYPE public.account_type AS ENUM (
  'ordinary_savings',
  'target_savings',
  'fixed_deposit',
  'share_capital',
  'loan_principal',
  'interest_income',
  'penalty_income',
  'reserve_fund',
  'cash_bank',
  'operational_expense'
);

CREATE TYPE public.transaction_type AS ENUM (
  'deposit',
  'withdrawal',
  'share_purchase',
  'loan_disbursement',
  'loan_repayment',
  'dividend',
  'penalty',
  'expense'
);

CREATE TYPE public.transaction_status AS ENUM (
  'pending',
  'successful',
  'failed',
  'reversed'
);

CREATE TYPE public.transaction_channel AS ENUM (
  'virtual_account',
  'card',
  'direct_debit',
  'manual_cash',
  'internal'
);

CREATE TYPE public.entry_direction AS ENUM (
  'debit',
  'credit'
);

CREATE TYPE public.loan_category AS ENUM (
  'emergency',
  'business',
  'personal',
  'asset'
);

CREATE TYPE public.interest_method AS ENUM (
  'flat',
  'reducing'
);

CREATE TYPE public.loan_status AS ENUM (
  'draft',
  'awaiting_guarantors',
  'pending_executive_approval',
  'approved',
  'disbursed',
  'completed',
  'defaulted',
  'rejected'
);

CREATE TYPE public.guarantor_status AS ENUM (
  'pending',
  'approved',
  'declined'
);

CREATE TYPE public.repayment_status AS ENUM (
  'upcoming',
  'due',
  'paid',
  'overdue'
);

-- -----------------------------------------------------------------------------
-- 3. Tables
-- -----------------------------------------------------------------------------

-- 3.1 Cooperative Policy Settings (single-row configuration table)
CREATE TABLE public.cooperative_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  cooperative_name TEXT NOT NULL DEFAULT 'Tare Pay Multipurpose Cooperative Society Ltd',
  registration_number TEXT NOT NULL DEFAULT 'LSCS-PENDING',
  state_of_registration TEXT NOT NULL DEFAULT 'Lagos',
  financial_year_start_month SMALLINT NOT NULL DEFAULT 1 CHECK (financial_year_start_month BETWEEN 1 AND 12),
  loan_eligibility_multiplier NUMERIC(6, 2) NOT NULL DEFAULT 3.00 CHECK (loan_eligibility_multiplier > 0),
  max_share_capital_ratio NUMERIC(5, 4) NOT NULL DEFAULT 0.2000 CHECK (max_share_capital_ratio > 0 AND max_share_capital_ratio <= 1),
  share_unit_price_kobo BIGINT NOT NULL DEFAULT 100000 CHECK (share_unit_price_kobo > 0), -- ₦1,000.00 per share
  min_guarantors_required SMALLINT NOT NULL DEFAULT 2 CHECK (min_guarantors_required >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.cooperative_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- 3.2 Profiles (extends auth.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  member_number TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  dob DATE,
  state TEXT,
  lga TEXT,
  role public.user_role NOT NULL DEFAULT 'member',
  status public.member_status NOT NULL DEFAULT 'pending_kyc',
  nin_verified BOOLEAN NOT NULL DEFAULT FALSE,
  bvn_verified BOOLEAN NOT NULL DEFAULT FALSE,
  kyc_reference TEXT,
  next_of_kin JSONB NOT NULL DEFAULT '{}'::JSONB,
  virtual_bank_name TEXT,
  virtual_account_number TEXT,
  virtual_account_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT profiles_virtual_account_number_format
    CHECK (virtual_account_number IS NULL OR virtual_account_number ~ '^[0-9]{10}$'),
  CONSTRAINT profiles_next_of_kin_is_object
    CHECK (jsonb_typeof(next_of_kin) = 'object')
);

CREATE UNIQUE INDEX profiles_virtual_account_number_uidx
  ON public.profiles (virtual_account_number)
  WHERE virtual_account_number IS NOT NULL;

CREATE INDEX profiles_role_idx ON public.profiles (role);
CREATE INDEX profiles_status_idx ON public.profiles (status);
CREATE INDEX profiles_state_idx ON public.profiles (state);
CREATE INDEX profiles_phone_idx ON public.profiles (phone) WHERE phone IS NOT NULL;

-- 3.3 Accounts (Double-Entry Ledger Accounts)
CREATE TABLE public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  account_type public.account_type NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
  balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT accounts_system_vs_member_owner CHECK (
    (
      account_type IN ('cash_bank', 'interest_income', 'penalty_income', 'reserve_fund', 'operational_expense')
      AND owner_id IS NULL
    )
    OR (
      account_type IN ('ordinary_savings', 'target_savings', 'fixed_deposit', 'share_capital', 'loan_principal')
      AND owner_id IS NOT NULL
    )
  )
);

CREATE UNIQUE INDEX accounts_owner_type_currency_uidx
  ON public.accounts (owner_id, account_type, currency)
  WHERE owner_id IS NOT NULL;

CREATE UNIQUE INDEX accounts_system_type_currency_uidx
  ON public.accounts (account_type, currency)
  WHERE owner_id IS NULL;

CREATE INDEX accounts_owner_id_idx ON public.accounts (owner_id) WHERE owner_id IS NOT NULL;
CREATE INDEX accounts_type_idx ON public.accounts (account_type);

-- Seed system GL accounts (idempotent)
INSERT INTO public.accounts (owner_id, account_type, currency, balance)
VALUES
  (NULL, 'cash_bank', 'NGN', 0),
  (NULL, 'interest_income', 'NGN', 0),
  (NULL, 'penalty_income', 'NGN', 0),
  (NULL, 'reserve_fund', 'NGN', 0),
  (NULL, 'operational_expense', 'NGN', 0)
ON CONFLICT DO NOTHING;

-- 3.4 Transactions
CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference TEXT NOT NULL UNIQUE CHECK (char_length(trim(reference)) >= 4),
  type public.transaction_type NOT NULL,
  amount_kobo BIGINT NOT NULL CHECK (amount_kobo > 0),
  status public.transaction_status NOT NULL DEFAULT 'pending',
  channel public.transaction_channel NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT transactions_metadata_is_object CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE INDEX transactions_type_idx ON public.transactions (type);
CREATE INDEX transactions_status_idx ON public.transactions (status);
CREATE INDEX transactions_channel_idx ON public.transactions (channel);
CREATE INDEX transactions_created_by_idx ON public.transactions (created_by) WHERE created_by IS NOT NULL;
CREATE INDEX transactions_created_at_idx ON public.transactions (created_at DESC);

-- 3.5 Ledger Entries (Immutable double-entry legs)
CREATE TABLE public.ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE RESTRICT,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  direction public.entry_direction NOT NULL,
  amount_kobo BIGINT NOT NULL CHECK (amount_kobo > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX ledger_entries_transaction_id_idx ON public.ledger_entries (transaction_id);
CREATE INDEX ledger_entries_account_id_idx ON public.ledger_entries (account_id, created_at DESC);

-- 3.6 Loans
CREATE TABLE public.loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_number TEXT NOT NULL UNIQUE,
  member_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  category public.loan_category NOT NULL,
  purpose TEXT,
  principal_kobo BIGINT NOT NULL CHECK (principal_kobo > 0),
  interest_rate_bps INTEGER NOT NULL CHECK (interest_rate_bps >= 0 AND interest_rate_bps <= 10000),
  interest_method public.interest_method NOT NULL DEFAULT 'reducing',
  tenure_months INTEGER NOT NULL CHECK (tenure_months BETWEEN 1 AND 120),
  moratorium_months INTEGER NOT NULL DEFAULT 0 CHECK (moratorium_months >= 0 AND moratorium_months < tenure_months),
  required_guarantors SMALLINT NOT NULL DEFAULT 2 CHECK (required_guarantors >= 1),
  monthly_repayment_kobo BIGINT NOT NULL CHECK (monthly_repayment_kobo >= 0),
  outstanding_kobo BIGINT NOT NULL CHECK (outstanding_kobo >= 0),
  status public.loan_status NOT NULL DEFAULT 'draft',
  rejection_reason TEXT,
  president_approved_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  president_approved_at TIMESTAMPTZ,
  treasurer_approved_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  treasurer_approved_at TIMESTAMPTZ,
  disbursement_transaction_id UUID REFERENCES public.transactions(id) ON DELETE RESTRICT,
  disbursed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Enforce dual sign-off at table constraint level
  CONSTRAINT loans_dual_signoff_required CHECK (
    status NOT IN ('approved', 'disbursed', 'completed', 'defaulted')
    OR (
      president_approved_by IS NOT NULL
      AND president_approved_at IS NOT NULL
      AND treasurer_approved_by IS NOT NULL
      AND treasurer_approved_at IS NOT NULL
      AND president_approved_by <> treasurer_approved_by
    )
  ),
  CONSTRAINT loans_disbursed_timestamp CHECK (
    status <> 'disbursed' OR disbursed_at IS NOT NULL
  )
);

CREATE INDEX loans_member_id_idx ON public.loans (member_id);
CREATE INDEX loans_status_idx ON public.loans (status);
CREATE INDEX loans_category_idx ON public.loans (category);
CREATE INDEX loans_created_at_idx ON public.loans (created_at DESC);

-- 3.7 Loan Guarantors
CREATE TABLE public.loan_guarantors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id UUID NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  guarantor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  guaranteed_amount_kobo BIGINT NOT NULL CHECK (guaranteed_amount_kobo > 0),
  status public.guarantor_status NOT NULL DEFAULT 'pending',
  signed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT loan_guarantors_unique_pair UNIQUE (loan_id, guarantor_id),
  CONSTRAINT loan_guarantors_signed_check CHECK (
    status = 'pending' OR signed_at IS NOT NULL
  )
);

CREATE INDEX loan_guarantors_loan_id_idx ON public.loan_guarantors (loan_id);
CREATE INDEX loan_guarantors_guarantor_id_idx ON public.loan_guarantors (guarantor_id, status);

-- 3.8 Repayment Schedules
CREATE TABLE public.repayment_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id UUID NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  installment_number INTEGER NOT NULL CHECK (installment_number >= 1),
  due_date DATE NOT NULL,
  principal_kobo BIGINT NOT NULL CHECK (principal_kobo >= 0),
  interest_kobo BIGINT NOT NULL CHECK (interest_kobo >= 0),
  penalty_kobo BIGINT NOT NULL DEFAULT 0 CHECK (penalty_kobo >= 0),
  paid_kobo BIGINT NOT NULL DEFAULT 0 CHECK (paid_kobo >= 0),
  status public.repayment_status NOT NULL DEFAULT 'upcoming',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT repayment_schedules_unique_installment UNIQUE (loan_id, installment_number)
);

CREATE INDEX repayment_schedules_loan_id_idx ON public.repayment_schedules (loan_id, installment_number);
CREATE INDEX repayment_schedules_status_due_date_idx ON public.repayment_schedules (status, due_date);

-- 3.9 Audit Logs (Immutable)
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  old_data JSONB,
  new_data JSONB,
  ip_address INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX audit_logs_actor_id_idx ON public.audit_logs (actor_id) WHERE actor_id IS NOT NULL;
CREATE INDEX audit_logs_entity_idx ON public.audit_logs (entity_type, entity_id);
CREATE INDEX audit_logs_action_idx ON public.audit_logs (action);
CREATE INDEX audit_logs_created_at_idx ON public.audit_logs (created_at DESC);

-- Immediately lock down mutations on immutable tables
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM PUBLIC, anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.ledger_entries FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Helper & Role Functions
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.account_normal_side(p_type public.account_type)
RETURNS public.entry_direction
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_type IN ('cash_bank', 'loan_principal', 'operational_expense')
      THEN 'debit'::public.entry_direction
    ELSE 'credit'::public.entry_direction
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_service_context()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(auth.role(), '') = 'service_role'
      OR current_user IN ('postgres', 'supabase_admin');
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.has_any_role(p_roles public.user_role[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = ANY(p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_actor_id UUID,
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id UUID,
  p_old_data JSONB DEFAULT NULL,
  p_new_data JSONB DEFAULT NULL,
  p_ip_address INET DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.audit_logs (
    actor_id, action, entity_type, entity_id, old_data, new_data, ip_address
  ) VALUES (
    p_actor_id, p_action, p_entity_type, p_entity_id, p_old_data, p_new_data, p_ip_address
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.ensure_member_accounts(p_owner_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.accounts (owner_id, account_type, currency, balance)
  VALUES
    (p_owner_id, 'ordinary_savings', 'NGN', 0),
    (p_owner_id, 'target_savings', 'NGN', 0),
    (p_owner_id, 'fixed_deposit', 'NGN', 0),
    (p_owner_id, 'share_capital', 'NGN', 0),
    (p_owner_id, 'loan_principal', 'NGN', 0)
  ON CONFLICT DO NOTHING;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Triggers (Updated-at, Immutability, Double-Entry, Profile Guard, Auth Sync)
-- -----------------------------------------------------------------------------

-- 5.1 Generic updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_cooperative_settings_updated_at
  BEFORE UPDATE ON public.cooperative_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_accounts_updated_at
  BEFORE UPDATE ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_loans_updated_at
  BEFORE UPDATE ON public.loans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_loan_guarantors_updated_at
  BEFORE UPDATE ON public.loan_guarantors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_repayment_schedules_updated_at
  BEFORE UPDATE ON public.repayment_schedules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5.2 Immutable audit_logs & ledger_entries triggers
CREATE OR REPLACE FUNCTION public.prevent_immutable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Table %.% is immutable; % operations are forbidden',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

CREATE TRIGGER trg_ledger_entries_immutable
  BEFORE UPDATE OR DELETE ON public.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

-- 5.3 Deferred Double-Entry Balance Constraint Trigger
-- Ensures that by transaction COMMIT, every transaction with ledger entries
-- has at least 2 legs, sum(debits) = sum(credits), and equals transactions.amount_kobo.
CREATE OR REPLACE FUNCTION public.enforce_balanced_ledger_entry()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_debit_sum BIGINT;
  v_credit_sum BIGINT;
  v_entry_count BIGINT;
  v_tx_amount BIGINT;
BEGIN
  SELECT
    COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount_kobo ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount_kobo ELSE 0 END), 0),
    COUNT(*)
  INTO v_debit_sum, v_credit_sum, v_entry_count
  FROM public.ledger_entries
  WHERE transaction_id = NEW.transaction_id;

  SELECT amount_kobo
  INTO v_tx_amount
  FROM public.transactions
  WHERE id = NEW.transaction_id;

  IF v_entry_count < 2 THEN
    RAISE EXCEPTION 'Double-entry violation for transaction %: at least 2 ledger entries required (found %)',
      NEW.transaction_id, v_entry_count
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_debit_sum <> v_credit_sum THEN
    RAISE EXCEPTION 'Double-entry violation for transaction %: debits (%) <> credits (%)',
      NEW.transaction_id, v_debit_sum, v_credit_sum
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_tx_amount IS NOT NULL AND v_debit_sum <> v_tx_amount THEN
    RAISE EXCEPTION 'Double-entry violation for transaction %: ledger total (%) <> transaction amount (%)',
      NEW.transaction_id, v_debit_sum, v_tx_amount
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER trg_enforce_balanced_ledger
  AFTER INSERT ON public.ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.enforce_balanced_ledger_entry();

-- 5.4 Protect privileged profile columns from self-escalation via client UPDATE
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_service_context() OR public.has_any_role(ARRAY['admin'::public.user_role]) THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.member_number IS DISTINCT FROM OLD.member_number
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.nin_verified IS DISTINCT FROM OLD.nin_verified
     OR NEW.bvn_verified IS DISTINCT FROM OLD.bvn_verified
     OR NEW.kyc_reference IS DISTINCT FROM OLD.kyc_reference
     OR NEW.virtual_bank_name IS DISTINCT FROM OLD.virtual_bank_name
     OR NEW.virtual_account_number IS DISTINCT FROM OLD.virtual_account_number
     OR NEW.virtual_account_name IS DISTINCT FROM OLD.virtual_account_name
  THEN
    RAISE EXCEPTION 'You are not permitted to modify protected profile fields'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_protect_privileged
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_fields();

-- 5.5 Protect loan dual-signoff state transitions
CREATE OR REPLACE FUNCTION public.enforce_loan_transition_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Disallow mutating approvals once disbursed/completed/defaulted
  IF OLD.status IN ('disbursed', 'completed', 'defaulted') THEN
    IF NEW.president_approved_by IS DISTINCT FROM OLD.president_approved_by
       OR NEW.treasurer_approved_by IS DISTINCT FROM OLD.treasurer_approved_by
       OR NEW.principal_kobo IS DISTINCT FROM OLD.principal_kobo
       OR NEW.member_id IS DISTINCT FROM OLD.member_id
    THEN
      RAISE EXCEPTION 'Cannot alter principal, borrower, or sign-offs on a disbursed loan'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  -- Prevent jumping directly from draft/awaiting_guarantors to approved/disbursed
  IF OLD.status IN ('draft', 'awaiting_guarantors')
     AND NEW.status IN ('approved', 'disbursed')
  THEN
    RAISE EXCEPTION 'Loan must pass guarantor approval before executive sign-off'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_loans_transition_integrity
  BEFORE UPDATE ON public.loans
  FOR EACH ROW EXECUTE FUNCTION public.enforce_loan_transition_integrity();

-- 5.5b Guard immutable guarantor fields & ensure direct client updates cannot alter amount
CREATE OR REPLACE FUNCTION public.protect_loan_guarantor_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.loan_id IS DISTINCT FROM OLD.loan_id
     OR NEW.guarantor_id IS DISTINCT FROM OLD.guarantor_id
     OR NEW.guaranteed_amount_kobo IS DISTINCT FROM OLD.guaranteed_amount_kobo
  THEN
    RAISE EXCEPTION 'Cannot modify loan_id, guarantor_id, or guaranteed_amount_kobo after creation'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT public.is_service_context() AND OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'Guarantor decision has already been recorded and cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status IN ('approved', 'declined') AND NEW.signed_at IS NULL THEN
    NEW.signed_at := NOW();
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_loan_guarantors_protect
  BEFORE UPDATE ON public.loan_guarantors
  FOR EACH ROW EXECUTE FUNCTION public.protect_loan_guarantor_fields();

-- 5.6 Auto-provision profile + default member accounts when auth.users row is created
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_member_number TEXT;
  v_full_name TEXT;
  v_dob DATE;
BEGIN
  v_member_number := 'TP-' || EXTRACT(YEAR FROM NOW())::INT::TEXT || '-'
    || LPAD(nextval('public.member_number_seq')::TEXT, 5, '0');

  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(COALESCE(NEW.email, 'member@tarepay.ng'), '@', 1)
  );

  BEGIN
    v_dob := NULLIF(NEW.raw_user_meta_data ->> 'dob', '')::DATE;
  EXCEPTION WHEN OTHERS THEN
    v_dob := NULL;
  END;

  INSERT INTO public.profiles (
    id,
    member_number,
    full_name,
    email,
    phone,
    dob,
    state,
    lga,
    role,
    status,
    nin_verified,
    bvn_verified
  ) VALUES (
    NEW.id,
    v_member_number,
    v_full_name,
    LOWER(NEW.email),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'phone'), ''),
    v_dob,
    NULLIF(trim(NEW.raw_user_meta_data ->> 'state'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'lga'), ''),
    'member',      -- Never trust client-supplied role
    'pending_kyc', -- Never trust client-supplied status
    FALSE,
    FALSE
  )
  ON CONFLICT (id) DO NOTHING;

  PERFORM public.ensure_member_accounts(NEW.id);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 6. Critical Business Logic RPC Functions (Atomic PL/pgSQL)
-- -----------------------------------------------------------------------------

-- 6.1 Atomic Double-Entry Ledger Posting
-- Locks accounts in ascending UUID order to eliminate deadlocks, enforces
-- idempotency via advisory lock on reference, validates debit = credit = amount,
-- prevents negative balances, writes ledger entries & audit log atomically.
CREATE OR REPLACE FUNCTION public.post_double_entry_transaction(
  p_reference TEXT,
  p_type public.transaction_type,
  p_amount_kobo BIGINT,
  p_channel public.transaction_channel,
  p_entries JSONB,
  p_metadata JSONB DEFAULT '{}'::JSONB,
  p_created_by UUID DEFAULT NULL,
  p_status public.transaction_status DEFAULT 'successful'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.transactions%ROWTYPE;
  v_tx_id UUID;
  v_tx_created_at TIMESTAMPTZ;
  v_debit_total BIGINT := 0;
  v_credit_total BIGINT := 0;
  v_entry_count INTEGER := 0;
  v_acc_rec RECORD;
  v_entry RECORD;
  v_new_balance BIGINT;
BEGIN
  IF p_reference IS NULL OR char_length(trim(p_reference)) < 4 THEN
    RAISE EXCEPTION 'Transaction reference must be at least 4 characters'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_amount_kobo IS NULL OR p_amount_kobo <= 0 THEN
    RAISE EXCEPTION 'Transaction amount_kobo must be a positive integer'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' THEN
    RAISE EXCEPTION 'p_entries must be a JSON array of ledger legs'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Serialize duplicate requests carrying the same idempotency reference
  PERFORM pg_advisory_xact_lock(hashtextextended('tarepay:tx:' || trim(p_reference), 0));

  SELECT * INTO v_existing
  FROM public.transactions
  WHERE reference = trim(p_reference);

  IF FOUND THEN
    RETURN jsonb_build_object(
      'idempotent_replay', TRUE,
      'transaction_id', v_existing.id,
      'reference', v_existing.reference,
      'type', v_existing.type,
      'status', v_existing.status,
      'amount_kobo', v_existing.amount_kobo,
      'channel', v_existing.channel,
      'created_at', v_existing.created_at
    );
  END IF;

  -- Validate entry shape & double-entry balance
  FOR v_entry IN
    SELECT
      (e ->> 'account_id')::UUID AS account_id,
      (e ->> 'direction')::public.entry_direction AS direction,
      (e ->> 'amount_kobo')::BIGINT AS amount_kobo
    FROM jsonb_array_elements(p_entries) AS e
  LOOP
    IF v_entry.account_id IS NULL THEN
      RAISE EXCEPTION 'Each ledger entry requires a valid account_id'
        USING ERRCODE = 'invalid_parameter_value';
    END IF;
    IF v_entry.amount_kobo IS NULL OR v_entry.amount_kobo <= 0 THEN
      RAISE EXCEPTION 'Each ledger entry requires a positive integer amount_kobo'
        USING ERRCODE = 'invalid_parameter_value';
    END IF;

    v_entry_count := v_entry_count + 1;
    IF v_entry.direction = 'debit' THEN
      v_debit_total := v_debit_total + v_entry.amount_kobo;
    ELSE
      v_credit_total := v_credit_total + v_entry.amount_kobo;
    END IF;
  END LOOP;

  IF v_entry_count < 2 THEN
    RAISE EXCEPTION 'Double-entry transaction requires at least 2 entries'
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_debit_total <> v_credit_total THEN
    RAISE EXCEPTION 'Unbalanced ledger entries: debits (%) <> credits (%)',
      v_debit_total, v_credit_total
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_debit_total <> p_amount_kobo THEN
    RAISE EXCEPTION 'Ledger entry total (%) does not match transaction amount_kobo (%)',
      v_debit_total, p_amount_kobo
      USING ERRCODE = 'check_violation';
  END IF;

  -- Lock ALL involved accounts in ascending UUID order (deadlock-free)
  PERFORM 1
  FROM public.accounts a
  WHERE a.id IN (
    SELECT DISTINCT (e ->> 'account_id')::UUID
    FROM jsonb_array_elements(p_entries) AS e
  )
  ORDER BY a.id
  FOR UPDATE;

  -- Ensure every referenced account exists and is active
  IF (
    SELECT COUNT(*)
    FROM public.accounts a
    WHERE a.id IN (
      SELECT DISTINCT (e ->> 'account_id')::UUID
      FROM jsonb_array_elements(p_entries) AS e
    )
    AND a.is_active = TRUE
  ) <> (
    SELECT COUNT(DISTINCT (e ->> 'account_id')::UUID)
    FROM jsonb_array_elements(p_entries) AS e
  ) THEN
    RAISE EXCEPTION 'One or more ledger accounts do not exist or are inactive'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- Compute aggregated signed deltas per account and verify non-negative balances
  -- (Only apply balance mutations when status = 'successful')
  IF p_status = 'successful' THEN
    FOR v_acc_rec IN
      SELECT
        a.id AS account_id,
        a.account_type,
        a.balance,
        SUM(
          CASE
            WHEN (e ->> 'direction')::public.entry_direction = public.account_normal_side(a.account_type)
              THEN (e ->> 'amount_kobo')::BIGINT
            ELSE -((e ->> 'amount_kobo')::BIGINT)
          END
        ) AS delta_kobo
      FROM jsonb_array_elements(p_entries) AS e
      JOIN public.accounts a ON a.id = (e ->> 'account_id')::UUID
      GROUP BY a.id, a.account_type, a.balance
      ORDER BY a.id
    LOOP
      v_new_balance := v_acc_rec.balance + v_acc_rec.delta_kobo;
      IF v_new_balance < 0 THEN
        RAISE EXCEPTION 'Insufficient balance on account % (%): available %, required delta %',
          v_acc_rec.account_id, v_acc_rec.account_type, v_acc_rec.balance, v_acc_rec.delta_kobo
          USING ERRCODE = 'check_violation';
      END IF;
    END LOOP;
  END IF;

  -- Insert transaction header
  INSERT INTO public.transactions (
    reference, type, amount_kobo, status, channel, metadata, created_by
  ) VALUES (
    trim(p_reference),
    p_type,
    p_amount_kobo,
    p_status,
    p_channel,
    COALESCE(p_metadata, '{}'::JSONB),
    p_created_by
  )
  RETURNING id, created_at INTO v_tx_id, v_tx_created_at;

  -- Insert balanced ledger legs
  INSERT INTO public.ledger_entries (transaction_id, account_id, direction, amount_kobo)
  SELECT
    v_tx_id,
    (e ->> 'account_id')::UUID,
    (e ->> 'direction')::public.entry_direction,
    (e ->> 'amount_kobo')::BIGINT
  FROM jsonb_array_elements(p_entries) AS e;

  -- Atomically apply cached balance deltas
  IF p_status = 'successful' THEN
    UPDATE public.accounts a
    SET balance = a.balance + d.delta_kobo
    FROM (
      SELECT
        (e ->> 'account_id')::UUID AS account_id,
        SUM(
          CASE
            WHEN (e ->> 'direction')::public.entry_direction = public.account_normal_side(ac.account_type)
              THEN (e ->> 'amount_kobo')::BIGINT
            ELSE -((e ->> 'amount_kobo')::BIGINT)
          END
        ) AS delta_kobo
      FROM jsonb_array_elements(p_entries) AS e
      JOIN public.accounts ac ON ac.id = (e ->> 'account_id')::UUID
      GROUP BY (e ->> 'account_id')::UUID
    ) d
    WHERE a.id = d.account_id;
  END IF;

  PERFORM public.write_audit_log(
    p_created_by,
    'transaction.posted',
    'transactions',
    v_tx_id,
    NULL,
    jsonb_build_object(
      'reference', trim(p_reference),
      'type', p_type,
      'amount_kobo', p_amount_kobo,
      'channel', p_channel,
      'status', p_status
    )
  );

  RETURN jsonb_build_object(
    'idempotent_replay', FALSE,
    'transaction_id', v_tx_id,
    'reference', trim(p_reference),
    'type', p_type,
    'status', p_status,
    'amount_kobo', p_amount_kobo,
    'channel', p_channel,
    'created_at', v_tx_created_at
  );
END;
$$;

-- 6.2 20% Share Capital Cap Enforcement (Nigerian Co-operative Societies Act)
CREATE OR REPLACE FUNCTION public.purchase_shares(
  p_member_id UUID,
  p_amount_kobo BIGINT,
  p_reference TEXT,
  p_channel public.transaction_channel DEFAULT 'internal',
  p_created_by UUID DEFAULT NULL,
  p_source TEXT DEFAULT 'savings', -- 'savings' | 'external'
  p_metadata JSONB DEFAULT '{}'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.transactions%ROWTYPE;
  v_settings public.cooperative_settings%ROWTYPE;
  v_member public.profiles%ROWTYPE;
  v_member_share_acc UUID;
  v_debit_acc UUID;
  v_total_shares_before BIGINT;
  v_total_shares_after BIGINT;
  v_member_shares_before BIGINT;
  v_member_shares_after BIGINT;
  v_new_ratio NUMERIC(10, 6);
  v_tx_result JSONB;
BEGIN
  IF p_amount_kobo IS NULL OR p_amount_kobo <= 0 THEN
    RAISE EXCEPTION 'Share purchase amount must be positive'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_source NOT IN ('savings', 'external') THEN
    RAISE EXCEPTION 'p_source must be either ''savings'' or ''external'''
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Check idempotency BEFORE enforcing the cap so retries return original receipt
  SELECT * INTO v_existing
  FROM public.transactions
  WHERE reference = trim(p_reference);

  IF FOUND THEN
    RETURN jsonb_build_object(
      'idempotent_replay', TRUE,
      'transaction_id', v_existing.id,
      'reference', v_existing.reference,
      'type', v_existing.type,
      'status', v_existing.status,
      'amount_kobo', v_existing.amount_kobo
    );
  END IF;

  -- Serialize all concurrent share purchases society-wide to prevent cap races
  PERFORM pg_advisory_xact_lock(hashtextextended('tarepay:share_capital_cap', 0));

  SELECT * INTO v_settings FROM public.cooperative_settings WHERE id = 1;
  SELECT * INTO v_member FROM public.profiles WHERE id = p_member_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member % not found', p_member_id
      USING ERRCODE = 'no_data_found';
  END IF;

  IF v_member.status <> 'active' THEN
    RAISE EXCEPTION 'Only active members may purchase shares (current status: %)', v_member.status
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_amount_kobo % v_settings.share_unit_price_kobo <> 0 THEN
    RAISE EXCEPTION 'Share purchase amount (%) must be a multiple of unit share price (%)',
      p_amount_kobo, v_settings.share_unit_price_kobo
      USING ERRCODE = 'check_violation';
  END IF;

  PERFORM public.ensure_member_accounts(p_member_id);

  SELECT id, balance INTO v_member_share_acc, v_member_shares_before
  FROM public.accounts
  WHERE owner_id = p_member_id AND account_type = 'share_capital' AND currency = 'NGN'
  FOR UPDATE;

  SELECT COALESCE(SUM(balance), 0) INTO v_total_shares_before
  FROM public.accounts
  WHERE account_type = 'share_capital' AND currency = 'NGN';

  v_member_shares_after := v_member_shares_before + p_amount_kobo;
  v_total_shares_after := v_total_shares_before + p_amount_kobo;
  v_new_ratio := v_member_shares_after::NUMERIC / NULLIF(v_total_shares_after, 0)::NUMERIC;

  IF v_new_ratio > v_settings.max_share_capital_ratio THEN
    RAISE EXCEPTION
      'Share capital cap exceeded: purchase would raise member ownership to % percent (limit: % percent per Nigerian Co-operative Societies Act)',
      ROUND(v_new_ratio * 100, 2),
      ROUND(v_settings.max_share_capital_ratio * 100, 2)
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_source = 'savings' THEN
    SELECT id INTO v_debit_acc
    FROM public.accounts
    WHERE owner_id = p_member_id AND account_type = 'ordinary_savings' AND currency = 'NGN';
  ELSE
    SELECT id INTO v_debit_acc
    FROM public.accounts
    WHERE owner_id IS NULL AND account_type = 'cash_bank' AND currency = 'NGN';
  END IF;

  v_tx_result := public.post_double_entry_transaction(
    p_reference => p_reference,
    p_type => 'share_purchase',
    p_amount_kobo => p_amount_kobo,
    p_channel => p_channel,
    p_entries => jsonb_build_array(
      jsonb_build_object('account_id', v_debit_acc, 'direction', 'debit', 'amount_kobo', p_amount_kobo),
      jsonb_build_object('account_id', v_member_share_acc, 'direction', 'credit', 'amount_kobo', p_amount_kobo)
    ),
    p_metadata => COALESCE(p_metadata, '{}'::JSONB) || jsonb_build_object(
      'member_id', p_member_id,
      'source', p_source,
      'units_purchased', p_amount_kobo / v_settings.share_unit_price_kobo,
      'ownership_ratio_after', ROUND(v_new_ratio, 6)
    ),
    p_created_by => COALESCE(p_created_by, p_member_id),
    p_status => 'successful'
  );

  RETURN v_tx_result || jsonb_build_object(
    'member_share_capital_kobo', v_member_shares_after,
    'society_share_capital_kobo', v_total_shares_after,
    'ownership_percentage', ROUND(v_new_ratio * 100, 2)
  );
END;
$$;

-- 6.3 Loan Eligibility Check
CREATE OR REPLACE FUNCTION public.check_loan_eligibility(
  p_member_id UUID,
  p_principal_kobo BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.cooperative_settings%ROWTYPE;
  v_member public.profiles%ROWTYPE;
  v_savings_kobo BIGINT := 0;
  v_shares_kobo BIGINT := 0;
  v_active_exposure_kobo BIGINT := 0;
  v_has_defaulted BOOLEAN := FALSE;
  v_max_eligible_kobo BIGINT := 0;
  v_available_limit_kobo BIGINT := 0;
  v_reasons TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF NOT public.is_service_context()
     AND auth.uid() IS DISTINCT FROM p_member_id
     AND NOT public.has_any_role(ARRAY['treasurer'::public.user_role, 'president'::public.user_role, 'auditor'::public.user_role, 'admin'::public.user_role])
  THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_principal_kobo IS NULL OR p_principal_kobo <= 0 THEN
    RAISE EXCEPTION 'p_principal_kobo must be positive' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT * INTO v_settings FROM public.cooperative_settings WHERE id = 1;
  SELECT * INTO v_member FROM public.profiles WHERE id = p_member_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('eligible', FALSE, 'reasons', ARRAY['Member profile not found']);
  END IF;

  IF v_member.status <> 'active' THEN
    v_reasons := array_append(v_reasons, 'Member account must be active (current status: ' || v_member.status::TEXT || ')');
  END IF;

  IF NOT (v_member.nin_verified AND v_member.bvn_verified) THEN
    v_reasons := array_append(v_reasons, 'Both NIN and BVN verification are required before applying for a loan');
  END IF;

  SELECT
    COALESCE(SUM(CASE WHEN account_type = 'ordinary_savings' THEN balance ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN account_type = 'share_capital' THEN balance ELSE 0 END), 0)
  INTO v_savings_kobo, v_shares_kobo
  FROM public.accounts
  WHERE owner_id = p_member_id
    AND currency = 'NGN'
    AND account_type IN ('ordinary_savings', 'share_capital');

  SELECT
    COALESCE(BOOL_OR(status = 'defaulted'), FALSE),
    COALESCE(SUM(
      CASE
        WHEN status IN ('awaiting_guarantors', 'pending_executive_approval', 'approved') THEN principal_kobo
        WHEN status IN ('disbursed', 'defaulted') THEN outstanding_kobo
        ELSE 0
      END
    ), 0)
  INTO v_has_defaulted, v_active_exposure_kobo
  FROM public.loans
  WHERE member_id = p_member_id
    AND status IN ('awaiting_guarantors', 'pending_executive_approval', 'approved', 'disbursed', 'defaulted');

  IF v_has_defaulted THEN
    v_reasons := array_append(v_reasons, 'Member has an active defaulted loan');
  END IF;

  v_max_eligible_kobo := FLOOR((v_savings_kobo + v_shares_kobo) * v_settings.loan_eligibility_multiplier)::BIGINT;
  v_available_limit_kobo := GREATEST(0, v_max_eligible_kobo - v_active_exposure_kobo);

  IF p_principal_kobo > v_available_limit_kobo THEN
    v_reasons := array_append(
      v_reasons,
      format(
        'Requested amount (%s kobo) exceeds available loan limit (%s kobo based on %sx savings + share capital less active exposure)',
        p_principal_kobo, v_available_limit_kobo, v_settings.loan_eligibility_multiplier
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'eligible', COALESCE(array_length(v_reasons, 1), 0) = 0,
    'savings_kobo', v_savings_kobo,
    'share_capital_kobo', v_shares_kobo,
    'multiplier', v_settings.loan_eligibility_multiplier,
    'max_eligible_kobo', v_max_eligible_kobo,
    'current_exposure_kobo', v_active_exposure_kobo,
    'available_limit_kobo', v_available_limit_kobo,
    'requested_principal_kobo', p_principal_kobo,
    'has_defaulted_loan', v_has_defaulted,
    'reasons', to_jsonb(v_reasons)
  );
END;
$$;

-- 6.4 Guarantor Exposure Check
CREATE OR REPLACE FUNCTION public.check_guarantor_exposure(
  p_guarantor_id UUID,
  p_requested_amount_kobo BIGINT,
  p_exclude_loan_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_guarantor public.profiles%ROWTYPE;
  v_savings_kobo BIGINT := 0;
  v_active_liability_kobo BIGINT := 0;
  v_available_kobo BIGINT := 0;
  v_reasons TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF NOT public.is_service_context()
     AND auth.uid() IS DISTINCT FROM p_guarantor_id
     AND NOT public.has_any_role(ARRAY['treasurer'::public.user_role, 'president'::public.user_role, 'auditor'::public.user_role, 'admin'::public.user_role])
  THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_requested_amount_kobo IS NULL OR p_requested_amount_kobo <= 0 THEN
    RAISE EXCEPTION 'p_requested_amount_kobo must be positive' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT * INTO v_guarantor FROM public.profiles WHERE id = p_guarantor_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('eligible', FALSE, 'reasons', ARRAY['Guarantor profile not found']);
  END IF;

  IF v_guarantor.status <> 'active' THEN
    v_reasons := array_append(v_reasons, 'Guarantor account is not active');
  END IF;

  SELECT COALESCE(balance, 0) INTO v_savings_kobo
  FROM public.accounts
  WHERE owner_id = p_guarantor_id
    AND account_type = 'ordinary_savings'
    AND currency = 'NGN';

  SELECT COALESCE(SUM(lg.guaranteed_amount_kobo), 0) INTO v_active_liability_kobo
  FROM public.loan_guarantors lg
  JOIN public.loans l ON l.id = lg.loan_id
  WHERE lg.guarantor_id = p_guarantor_id
    AND lg.status IN ('pending', 'approved')
    AND l.status IN ('awaiting_guarantors', 'pending_executive_approval', 'approved', 'disbursed', 'defaulted')
    AND (p_exclude_loan_id IS NULL OR lg.loan_id <> p_exclude_loan_id);

  v_available_kobo := GREATEST(0, v_savings_kobo - v_active_liability_kobo);

  IF (v_active_liability_kobo + p_requested_amount_kobo) > v_savings_kobo THEN
    v_reasons := array_append(
      v_reasons,
      format(
        'Guarantor exposure exceeded: active guarantees (%s kobo) + requested (%s kobo) > available savings (%s kobo)',
        v_active_liability_kobo, p_requested_amount_kobo, v_savings_kobo
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'eligible', COALESCE(array_length(v_reasons, 1), 0) = 0,
    'guarantor_id', p_guarantor_id,
    'savings_balance_kobo', v_savings_kobo,
    'active_liability_kobo', v_active_liability_kobo,
    'available_guarantee_capacity_kobo', v_available_kobo,
    'requested_amount_kobo', p_requested_amount_kobo,
    'reasons', to_jsonb(v_reasons)
  );
END;
$$;

-- 6.5 Atomic Loan Application + Amortization Schedule Generation
CREATE OR REPLACE FUNCTION public.apply_for_loan(
  p_member_id UUID,
  p_category public.loan_category,
  p_purpose TEXT,
  p_principal_kobo BIGINT,
  p_interest_rate_bps INTEGER,
  p_interest_method public.interest_method,
  p_tenure_months INTEGER,
  p_moratorium_months INTEGER,
  p_guarantors JSONB -- [{"guarantor_id": "...", "guaranteed_amount_kobo": 100000}]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.cooperative_settings%ROWTYPE;
  v_elig JSONB;
  v_guarantor_rec RECORD;
  v_guarantor_check JSONB;
  v_guarantor_count INTEGER := 0;
  v_guaranteed_total BIGINT := 0;
  v_loan_id UUID;
  v_loan_number TEXT;
  v_active_months INTEGER;
  v_monthly_rate NUMERIC;
  v_total_interest_kobo BIGINT := 0;
  v_monthly_payment_kobo BIGINT := 0;
  v_remaining_principal BIGINT;
  v_remaining_interest BIGINT;
  v_installment_principal BIGINT;
  v_installment_interest BIGINT;
  v_base_principal BIGINT;
  v_base_interest BIGINT;
  v_pmt NUMERIC;
  v_factor NUMERIC;
  v_i INTEGER;
  v_due_date DATE;
BEGIN
  -- Serialize loan applications per member
  PERFORM pg_advisory_xact_lock(hashtextextended('tarepay:loan_apply:' || p_member_id::TEXT, 0));

  SELECT * INTO v_settings FROM public.cooperative_settings WHERE id = 1;

  IF p_tenure_months < 1 OR p_tenure_months > 120 THEN
    RAISE EXCEPTION 'tenure_months must be between 1 and 120' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF p_moratorium_months < 0 OR p_moratorium_months >= p_tenure_months THEN
    RAISE EXCEPTION 'moratorium_months must be >= 0 and < tenure_months' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF p_interest_rate_bps < 0 OR p_interest_rate_bps > 10000 THEN
    RAISE EXCEPTION 'interest_rate_bps must be between 0 and 10000' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Eligibility check
  v_elig := public.check_loan_eligibility(p_member_id, p_principal_kobo);
  IF NOT COALESCE((v_elig ->> 'eligible')::BOOLEAN, FALSE) THEN
    RAISE EXCEPTION 'Loan eligibility failed: %', (v_elig -> 'reasons')::TEXT
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_guarantors IS NULL OR jsonb_typeof(p_guarantors) <> 'array' THEN
    RAISE EXCEPTION 'p_guarantors must be a JSON array' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Lock candidate guarantor savings accounts in deterministic order to avoid exposure races
  PERFORM 1
  FROM public.accounts a
  WHERE a.owner_id IN (
    SELECT DISTINCT (g ->> 'guarantor_id')::UUID
    FROM jsonb_array_elements(p_guarantors) AS g
  )
  AND a.account_type = 'ordinary_savings'
  ORDER BY a.id
  FOR UPDATE;

  FOR v_guarantor_rec IN
    SELECT
      (g ->> 'guarantor_id')::UUID AS guarantor_id,
      (g ->> 'guaranteed_amount_kobo')::BIGINT AS guaranteed_amount_kobo
    FROM jsonb_array_elements(p_guarantors) AS g
  LOOP
    IF v_guarantor_rec.guarantor_id IS NULL THEN
      RAISE EXCEPTION 'Invalid guarantor_id' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    IF v_guarantor_rec.guarantor_id = p_member_id THEN
      RAISE EXCEPTION 'Borrower cannot guarantee their own loan' USING ERRCODE = 'check_violation';
    END IF;
    IF v_guarantor_rec.guaranteed_amount_kobo IS NULL OR v_guarantor_rec.guaranteed_amount_kobo <= 0 THEN
      RAISE EXCEPTION 'Each guaranteed_amount_kobo must be positive' USING ERRCODE = 'invalid_parameter_value';
    END IF;

    v_guarantor_check := public.check_guarantor_exposure(
      v_guarantor_rec.guarantor_id,
      v_guarantor_rec.guaranteed_amount_kobo,
      NULL
    );

    IF NOT COALESCE((v_guarantor_check ->> 'eligible')::BOOLEAN, FALSE) THEN
      RAISE EXCEPTION 'Guarantor % failed exposure check: %',
        v_guarantor_rec.guarantor_id, (v_guarantor_check -> 'reasons')::TEXT
        USING ERRCODE = 'check_violation';
    END IF;

    v_guarantor_count := v_guarantor_count + 1;
    v_guaranteed_total := v_guaranteed_total + v_guarantor_rec.guaranteed_amount_kobo;
  END LOOP;

  IF v_guarantor_count < v_settings.min_guarantors_required THEN
    RAISE EXCEPTION 'At least % guarantors are required (provided: %)',
      v_settings.min_guarantors_required, v_guarantor_count
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_guaranteed_total < p_principal_kobo THEN
    RAISE EXCEPTION 'Total guaranteed amount (% kobo) must cover loan principal (% kobo)',
      v_guaranteed_total, p_principal_kobo
      USING ERRCODE = 'check_violation';
  END IF;

  v_active_months := p_tenure_months - p_moratorium_months;
  v_monthly_rate := (p_interest_rate_bps::NUMERIC / 10000.0) / 12.0;

  -- Estimate standard monthly repayment (headline amount)
  IF p_interest_method = 'flat' THEN
    v_total_interest_kobo := ROUND(
      p_principal_kobo::NUMERIC * (p_interest_rate_bps::NUMERIC / 10000.0) * (p_tenure_months::NUMERIC / 12.0)
    )::BIGINT;
    v_monthly_payment_kobo := ROUND((p_principal_kobo::NUMERIC / v_active_months) + (v_total_interest_kobo::NUMERIC / p_tenure_months))::BIGINT;
  ELSE
    IF v_monthly_rate = 0 THEN
      v_pmt := p_principal_kobo::NUMERIC / v_active_months;
    ELSE
      v_factor := POWER(1 + v_monthly_rate, v_active_months);
      v_pmt := p_principal_kobo::NUMERIC * (v_monthly_rate * v_factor) / (v_factor - 1);
    END IF;
    v_monthly_payment_kobo := ROUND(v_pmt)::BIGINT;
  END IF;

  v_loan_number := 'LN-' || EXTRACT(YEAR FROM NOW())::INT::TEXT || '-'
    || LPAD(nextval('public.loan_number_seq')::TEXT, 5, '0');

  INSERT INTO public.loans (
    loan_number,
    member_id,
    category,
    purpose,
    principal_kobo,
    interest_rate_bps,
    interest_method,
    tenure_months,
    moratorium_months,
    required_guarantors,
    monthly_repayment_kobo,
    outstanding_kobo,
    status
  ) VALUES (
    v_loan_number,
    p_member_id,
    p_category,
    NULLIF(trim(COALESCE(p_purpose, '')), ''),
    p_principal_kobo,
    p_interest_rate_bps,
    p_interest_method,
    p_tenure_months,
    p_moratorium_months,
    v_guarantor_count,
    v_monthly_payment_kobo,
    p_principal_kobo,
    'awaiting_guarantors'
  )
  RETURNING id INTO v_loan_id;

  INSERT INTO public.loan_guarantors (loan_id, guarantor_id, guaranteed_amount_kobo, status)
  SELECT
    v_loan_id,
    (g ->> 'guarantor_id')::UUID,
    (g ->> 'guaranteed_amount_kobo')::BIGINT,
    'pending'
  FROM jsonb_array_elements(p_guarantors) AS g;

  -- Generate authoritative amortization schedule in exact kobo integers
  v_remaining_principal := p_principal_kobo;
  v_remaining_interest := v_total_interest_kobo;
  v_base_principal := FLOOR(p_principal_kobo::NUMERIC / v_active_months)::BIGINT;
  v_base_interest := CASE WHEN p_interest_method = 'flat'
    THEN FLOOR(v_total_interest_kobo::NUMERIC / p_tenure_months)::BIGINT
    ELSE 0
  END;

  FOR v_i IN 1..p_tenure_months LOOP
    v_due_date := (CURRENT_DATE + make_interval(months => v_i))::DATE;

    IF p_interest_method = 'flat' THEN
      IF v_i <= p_moratorium_months THEN
        v_installment_principal := 0;
      ELSIF v_i = p_tenure_months THEN
        v_installment_principal := v_remaining_principal;
      ELSE
        v_installment_principal := v_base_principal;
      END IF;

      IF v_i = p_tenure_months THEN
        v_installment_interest := v_remaining_interest;
      ELSE
        v_installment_interest := v_base_interest;
      END IF;

      v_remaining_principal := v_remaining_principal - v_installment_principal;
      v_remaining_interest := v_remaining_interest - v_installment_interest;
    ELSE
      -- Reducing balance
      v_installment_interest := ROUND(v_remaining_principal::NUMERIC * v_monthly_rate)::BIGINT;
      IF v_i <= p_moratorium_months THEN
        v_installment_principal := 0;
      ELSIF v_i = p_tenure_months THEN
        v_installment_principal := v_remaining_principal;
      ELSE
        v_installment_principal := GREATEST(0, LEAST(v_remaining_principal, ROUND(v_pmt)::BIGINT - v_installment_interest));
      END IF;
      v_remaining_principal := v_remaining_principal - v_installment_principal;
    END IF;

    INSERT INTO public.repayment_schedules (
      loan_id, installment_number, due_date, principal_kobo, interest_kobo, penalty_kobo, paid_kobo, status
    ) VALUES (
      v_loan_id, v_i, v_due_date, v_installment_principal, v_installment_interest, 0, 0, 'upcoming'
    );
  END LOOP;

  PERFORM public.write_audit_log(
    p_member_id,
    'loan.applied',
    'loans',
    v_loan_id,
    NULL,
    jsonb_build_object(
      'loan_number', v_loan_number,
      'category', p_category,
      'principal_kobo', p_principal_kobo,
      'tenure_months', p_tenure_months,
      'interest_method', p_interest_method,
      'guarantors', v_guarantor_count
    )
  );

  RETURN jsonb_build_object(
    'loan_id', v_loan_id,
    'loan_number', v_loan_number,
    'status', 'awaiting_guarantors',
    'principal_kobo', p_principal_kobo,
    'monthly_repayment_kobo', v_monthly_payment_kobo,
    'required_guarantors', v_guarantor_count
  );
END;
$$;

-- 6.6 Guarantor Sign-Off (auto-advances loan to pending_executive_approval)
CREATE OR REPLACE FUNCTION public.respond_to_guarantor_request(
  p_loan_id UUID,
  p_guarantor_id UUID,
  p_decision public.guarantor_status,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan public.loans%ROWTYPE;
  v_lg public.loan_guarantors%ROWTYPE;
  v_exposure JSONB;
  v_approved_count INTEGER;
  v_new_loan_status public.loan_status;
BEGIN
  IF NOT public.is_service_context() AND auth.uid() IS DISTINCT FROM p_guarantor_id THEN
    RAISE EXCEPTION 'Only the designated guarantor may respond to this request'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_decision NOT IN ('approved', 'declined') THEN
    RAISE EXCEPTION 'Decision must be ''approved'' or ''declined'''
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Lock loan row first, then guarantor row
  SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan % not found', p_loan_id USING ERRCODE = 'no_data_found';
  END IF;

  IF v_loan.status <> 'awaiting_guarantors' THEN
    RAISE EXCEPTION 'Loan is not awaiting guarantor approval (status: %)', v_loan.status
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_lg
  FROM public.loan_guarantors
  WHERE loan_id = p_loan_id AND guarantor_id = p_guarantor_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Guarantor record not found for loan %', p_loan_id
      USING ERRCODE = 'no_data_found';
  END IF;

  IF v_lg.status <> 'pending' THEN
    RAISE EXCEPTION 'Guarantor has already responded (%)', v_lg.status
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_decision = 'approved' THEN
    -- Lock guarantor savings row and re-verify exposure at sign-off time
    PERFORM 1 FROM public.accounts
    WHERE owner_id = p_guarantor_id AND account_type = 'ordinary_savings'
    FOR UPDATE;

    v_exposure := public.check_guarantor_exposure(p_guarantor_id, v_lg.guaranteed_amount_kobo, p_loan_id);
    IF NOT COALESCE((v_exposure ->> 'eligible')::BOOLEAN, FALSE) THEN
      RAISE EXCEPTION 'Guarantor exposure check failed at sign-off: %', (v_exposure -> 'reasons')::TEXT
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  UPDATE public.loan_guarantors
  SET
    status = p_decision,
    signed_at = NOW(),
    rejection_reason = CASE WHEN p_decision = 'declined' THEN NULLIF(trim(COALESCE(p_rejection_reason, '')), '') ELSE NULL END
  WHERE id = v_lg.id;

  SELECT COUNT(*) INTO v_approved_count
  FROM public.loan_guarantors
  WHERE loan_id = p_loan_id AND status = 'approved';

  v_new_loan_status := v_loan.status;
  IF p_decision = 'approved' AND v_approved_count >= v_loan.required_guarantors THEN
    v_new_loan_status := 'pending_executive_approval';
    UPDATE public.loans SET status = v_new_loan_status WHERE id = p_loan_id;
  END IF;

  PERFORM public.write_audit_log(
    p_guarantor_id,
    'loan.guarantor_' || p_decision::TEXT,
    'loan_guarantors',
    v_lg.id,
    jsonb_build_object('status', v_lg.status),
    jsonb_build_object('status', p_decision, 'loan_id', p_loan_id, 'new_loan_status', v_new_loan_status)
  );

  RETURN jsonb_build_object(
    'loan_id', p_loan_id,
    'loan_number', v_loan.loan_number,
    'borrower_id', v_loan.member_id,
    'guarantor_status', p_decision,
    'approved_guarantors', v_approved_count,
    'required_guarantors', v_loan.required_guarantors,
    'loan_status', v_new_loan_status,
    'advanced_to_executive_approval', v_new_loan_status = 'pending_executive_approval'
  );
END;
$$;

-- 6.7 Dual Executive Sign-Off & Atomic Disbursement (President + Treasurer)
CREATE OR REPLACE FUNCTION public.executive_approve_loan(
  p_loan_id UUID,
  p_actor_id UUID,
  p_decision TEXT, -- 'approve' | 'reject'
  p_rejection_reason TEXT DEFAULT NULL,
  p_disbursement_reference TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_loan public.loans%ROWTYPE;
  v_cash_acc UUID;
  v_loan_principal_acc UUID;
  v_pres_by UUID;
  v_pres_at TIMESTAMPTZ;
  v_treas_by UUID;
  v_treas_at TIMESTAMPTZ;
  v_disb_ref TEXT;
  v_tx_result JSONB := NULL;
  v_disbursed BOOLEAN := FALSE;
  v_new_status public.loan_status;
  v_elig JSONB;
BEGIN
  IF p_decision NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'Decision must be ''approve'' or ''reject'''
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = p_actor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Executive user % not found', p_actor_id USING ERRCODE = 'no_data_found';
  END IF;

  IF v_actor.role NOT IN ('president', 'treasurer') THEN
    RAISE EXCEPTION 'Dual sign-off requires role ''president'' or ''treasurer'' (got: %)', v_actor.role
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_loan FROM public.loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan % not found', p_loan_id USING ERRCODE = 'no_data_found';
  END IF;

  IF v_loan.member_id = p_actor_id THEN
    RAISE EXCEPTION 'Executives cannot approve or reject their own loan application'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_loan.status <> 'pending_executive_approval' THEN
    RAISE EXCEPTION 'Loan is not pending executive approval (current status: %)', v_loan.status
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_decision = 'reject' THEN
    UPDATE public.loans
    SET
      status = 'rejected',
      rejection_reason = NULLIF(trim(COALESCE(p_rejection_reason, '')), '')
    WHERE id = p_loan_id;

    PERFORM public.write_audit_log(
      p_actor_id,
      'loan.executive_rejected',
      'loans',
      p_loan_id,
      jsonb_build_object('status', v_loan.status),
      jsonb_build_object('status', 'rejected', 'role', v_actor.role, 'reason', p_rejection_reason)
    );

    RETURN jsonb_build_object(
      'loan_id', p_loan_id,
      'loan_number', v_loan.loan_number,
      'borrower_id', v_loan.member_id,
      'loan_status', 'rejected',
      'disbursed', FALSE,
      'actor_role', v_actor.role
    );
  END IF;

  v_pres_by := v_loan.president_approved_by;
  v_pres_at := v_loan.president_approved_at;
  v_treas_by := v_loan.treasurer_approved_by;
  v_treas_at := v_loan.treasurer_approved_at;

  IF v_actor.role = 'president' THEN
    IF v_pres_by IS NOT NULL THEN
      RAISE EXCEPTION 'President sign-off has already been recorded for this loan'
        USING ERRCODE = 'check_violation';
    END IF;
    v_pres_by := p_actor_id;
    v_pres_at := NOW();
  ELSE
    IF v_treas_by IS NOT NULL THEN
      RAISE EXCEPTION 'Treasurer sign-off has already been recorded for this loan'
        USING ERRCODE = 'check_violation';
    END IF;
    v_treas_by := p_actor_id;
    v_treas_at := NOW();
  END IF;

  -- Check if dual sign-off is now complete with TWO distinct officers
  IF v_pres_by IS NOT NULL AND v_treas_by IS NOT NULL THEN
    IF v_pres_by = v_treas_by THEN
      RAISE EXCEPTION 'President and Treasurer sign-offs must be performed by two distinct officers'
        USING ERRCODE = 'check_violation';
    END IF;

    -- Re-verify borrower standing & eligibility just before releasing funds
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = v_loan.member_id AND status = 'active'
    ) THEN
      RAISE EXCEPTION 'Borrower account is not active; disbursement blocked'
        USING ERRCODE = 'check_violation';
    END IF;

    v_elig := public.check_loan_eligibility(v_loan.member_id, v_loan.principal_kobo);
    -- Allow self-exposure since this loan itself is counted in pending_executive_approval
    IF COALESCE((v_elig ->> 'has_defaulted_loan')::BOOLEAN, FALSE) THEN
      RAISE EXCEPTION 'Borrower now has a defaulted loan; disbursement blocked'
        USING ERRCODE = 'check_violation';
    END IF;

    PERFORM public.ensure_member_accounts(v_loan.member_id);

    SELECT id INTO v_cash_acc FROM public.accounts
    WHERE owner_id IS NULL AND account_type = 'cash_bank' AND currency = 'NGN';

    SELECT id INTO v_loan_principal_acc FROM public.accounts
    WHERE owner_id = v_loan.member_id AND account_type = 'loan_principal' AND currency = 'NGN';

    v_disb_ref := COALESCE(NULLIF(trim(COALESCE(p_disbursement_reference, '')), ''), 'DISB-' || v_loan.loan_number);

    -- Double-entry disbursement: DEBIT loan_principal (+asset), CREDIT cash_bank (-asset)
    v_tx_result := public.post_double_entry_transaction(
      p_reference => v_disb_ref,
      p_type => 'loan_disbursement',
      p_amount_kobo => v_loan.principal_kobo,
      p_channel => 'internal',
      p_entries => jsonb_build_array(
        jsonb_build_object('account_id', v_loan_principal_acc, 'direction', 'debit', 'amount_kobo', v_loan.principal_kobo),
        jsonb_build_object('account_id', v_cash_acc, 'direction', 'credit', 'amount_kobo', v_loan.principal_kobo)
      ),
      p_metadata => jsonb_build_object(
        'loan_id', p_loan_id,
        'loan_number', v_loan.loan_number,
        'borrower_id', v_loan.member_id,
        'president_approved_by', v_pres_by,
        'treasurer_approved_by', v_treas_by
      ),
      p_created_by => p_actor_id,
      p_status => 'successful'
    );

    v_new_status := 'disbursed';
    v_disbursed := TRUE;

    UPDATE public.loans
    SET
      president_approved_by = v_pres_by,
      president_approved_at = v_pres_at,
      treasurer_approved_by = v_treas_by,
      treasurer_approved_at = v_treas_at,
      status = 'disbursed',
      disbursement_transaction_id = (v_tx_result ->> 'transaction_id')::UUID,
      disbursed_at = NOW()
    WHERE id = p_loan_id;

    -- Re-anchor repayment due dates relative to actual disbursement date
    UPDATE public.repayment_schedules
    SET due_date = (CURRENT_DATE + make_interval(months => installment_number))::DATE
    WHERE loan_id = p_loan_id AND status = 'upcoming';
  ELSE
    -- First executive has signed; remain in pending_executive_approval
    v_new_status := 'pending_executive_approval';
    UPDATE public.loans
    SET
      president_approved_by = v_pres_by,
      president_approved_at = v_pres_at,
      treasurer_approved_by = v_treas_by,
      treasurer_approved_at = v_treas_at
    WHERE id = p_loan_id;
  END IF;

  PERFORM public.write_audit_log(
    p_actor_id,
    CASE WHEN v_disbursed THEN 'loan.disbursed' ELSE 'loan.executive_signed' END,
    'loans',
    p_loan_id,
    jsonb_build_object('status', v_loan.status),
    jsonb_build_object(
      'status', v_new_status,
      'actor_role', v_actor.role,
      'president_approved_by', v_pres_by,
      'treasurer_approved_by', v_treas_by,
      'disbursed', v_disbursed
    )
  );

  RETURN jsonb_build_object(
    'loan_id', p_loan_id,
    'loan_number', v_loan.loan_number,
    'borrower_id', v_loan.member_id,
    'loan_status', v_new_status,
    'president_signed', v_pres_by IS NOT NULL,
    'treasurer_signed', v_treas_by IS NOT NULL,
    'disbursed', v_disbursed,
    'disbursement', v_tx_result
  );
END;
$$;

-- 6.8 Governance Metrics RPC (Liquidity, Loan Portfolio, PAR/NPL, Members)
CREATE OR REPLACE FUNCTION public.get_cooperative_metrics()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cash_bank_kobo BIGINT := 0;
  v_total_savings_kobo BIGINT := 0;
  v_total_share_capital_kobo BIGINT := 0;
  v_reserve_fund_kobo BIGINT := 0;
  v_interest_income_kobo BIGINT := 0;
  v_penalty_income_kobo BIGINT := 0;
  v_operational_expense_kobo BIGINT := 0;
  v_loan_portfolio_kobo BIGINT := 0;
  v_npl_kobo BIGINT := 0;
  v_par30_kobo BIGINT := 0;
  v_active_members BIGINT := 0;
  v_pending_kyc_members BIGINT := 0;
  v_pending_exec_loans BIGINT := 0;
  v_awaiting_guarantor_loans BIGINT := 0;
BEGIN
  SELECT
    COALESCE(SUM(CASE WHEN account_type = 'cash_bank' THEN balance ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN account_type IN ('ordinary_savings', 'target_savings', 'fixed_deposit') THEN balance ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN account_type = 'share_capital' THEN balance ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN account_type = 'reserve_fund' THEN balance ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN account_type = 'interest_income' THEN balance ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN account_type = 'penalty_income' THEN balance ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN account_type = 'operational_expense' THEN balance ELSE 0 END), 0)
  INTO
    v_cash_bank_kobo,
    v_total_savings_kobo,
    v_total_share_capital_kobo,
    v_reserve_fund_kobo,
    v_interest_income_kobo,
    v_penalty_income_kobo,
    v_operational_expense_kobo
  FROM public.accounts
  WHERE currency = 'NGN';

  SELECT
    COALESCE(SUM(outstanding_kobo), 0),
    COALESCE(SUM(CASE WHEN status = 'defaulted' THEN outstanding_kobo ELSE 0 END), 0)
  INTO v_loan_portfolio_kobo, v_npl_kobo
  FROM public.loans
  WHERE status IN ('disbursed', 'defaulted');

  -- Portfolio at Risk > 30 days (outstanding balance of loans with any unpaid installment overdue > 30 days)
  SELECT COALESCE(SUM(l.outstanding_kobo), 0)
  INTO v_par30_kobo
  FROM public.loans l
  WHERE l.status IN ('disbursed', 'defaulted')
    AND EXISTS (
      SELECT 1 FROM public.repayment_schedules rs
      WHERE rs.loan_id = l.id
        AND rs.status IN ('due', 'overdue')
        AND rs.paid_kobo < (rs.principal_kobo + rs.interest_kobo + rs.penalty_kobo)
        AND rs.due_date < (CURRENT_DATE - 30)
    );

  SELECT
    COUNT(*) FILTER (WHERE status = 'active'),
    COUNT(*) FILTER (WHERE status = 'pending_kyc')
  INTO v_active_members, v_pending_kyc_members
  FROM public.profiles;

  SELECT
    COUNT(*) FILTER (WHERE status = 'pending_executive_approval'),
    COUNT(*) FILTER (WHERE status = 'awaiting_guarantors')
  INTO v_pending_exec_loans, v_awaiting_guarantor_loans
  FROM public.loans;

  RETURN jsonb_build_object(
    'currency', 'NGN',
    'as_of', NOW(),
    'liquidity', jsonb_build_object(
      'cash_and_bank_kobo', v_cash_bank_kobo,
      'total_member_savings_kobo', v_total_savings_kobo,
      'total_share_capital_kobo', v_total_share_capital_kobo,
      'reserve_fund_kobo', v_reserve_fund_kobo
    ),
    'income_statement_ytd', jsonb_build_object(
      'interest_income_kobo', v_interest_income_kobo,
      'penalty_income_kobo', v_penalty_income_kobo,
      'operational_expense_kobo', v_operational_expense_kobo,
      'net_surplus_kobo', (v_interest_income_kobo + v_penalty_income_kobo - v_operational_expense_kobo)
    ),
    'loan_portfolio', jsonb_build_object(
      'total_outstanding_kobo', v_loan_portfolio_kobo,
      'npl_amount_kobo', v_npl_kobo,
      'par_30_amount_kobo', v_par30_kobo,
      'npl_ratio_percent', CASE WHEN v_loan_portfolio_kobo = 0 THEN 0 ELSE ROUND((v_npl_kobo::NUMERIC / v_loan_portfolio_kobo::NUMERIC) * 100, 2) END,
      'par_30_ratio_percent', CASE WHEN v_loan_portfolio_kobo = 0 THEN 0 ELSE ROUND((v_par30_kobo::NUMERIC / v_loan_portfolio_kobo::NUMERIC) * 100, 2) END,
      'pending_executive_approval_count', v_pending_exec_loans,
      'awaiting_guarantors_count', v_awaiting_guarantor_loans
    ),
    'membership', jsonb_build_object(
      'active_members', v_active_members,
      'pending_kyc_members', v_pending_kyc_members
    )
  );
END;
$$;

-- 6.9 Annual Return Report (State Ministry of Commerce & Cooperatives Format)
CREATE OR REPLACE FUNCTION public.get_annual_return_report(p_year INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.cooperative_settings%ROWTYPE;
  v_start_ts TIMESTAMPTZ;
  v_end_ts TIMESTAMPTZ;
  v_summary JSONB;
  v_members JSONB;
BEGIN
  IF p_year < 2000 OR p_year > 2100 THEN
    RAISE EXCEPTION 'Invalid reporting year: %', p_year USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT * INTO v_settings FROM public.cooperative_settings WHERE id = 1;
  v_start_ts := make_timestamptz(p_year, 1, 1, 0, 0, 0, 'Africa/Lagos');
  v_end_ts := make_timestamptz(p_year + 1, 1, 1, 0, 0, 0, 'Africa/Lagos');

  SELECT jsonb_build_object(
    'total_deposits_kobo', COALESCE(SUM(amount_kobo) FILTER (WHERE type = 'deposit' AND status = 'successful'), 0),
    'total_withdrawals_kobo', COALESCE(SUM(amount_kobo) FILTER (WHERE type = 'withdrawal' AND status = 'successful'), 0),
    'total_share_purchases_kobo', COALESCE(SUM(amount_kobo) FILTER (WHERE type = 'share_purchase' AND status = 'successful'), 0),
    'total_loans_disbursed_kobo', COALESCE(SUM(amount_kobo) FILTER (WHERE type = 'loan_disbursement' AND status = 'successful'), 0),
    'total_loan_repayments_kobo', COALESCE(SUM(amount_kobo) FILTER (WHERE type = 'loan_repayment' AND status = 'successful'), 0),
    'total_dividends_paid_kobo', COALESCE(SUM(amount_kobo) FILTER (WHERE type = 'dividend' AND status = 'successful'), 0),
    'total_penalties_kobo', COALESCE(SUM(amount_kobo) FILTER (WHERE type = 'penalty' AND status = 'successful'), 0),
    'total_expenses_kobo', COALESCE(SUM(amount_kobo) FILTER (WHERE type = 'expense' AND status = 'successful'), 0),
    'transaction_count', COUNT(*) FILTER (WHERE status = 'successful')
  )
  INTO v_summary
  FROM public.transactions
  WHERE created_at >= v_start_ts AND created_at < v_end_ts;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY row_data ->> 'member_number'), '[]'::JSONB)
  INTO v_members
  FROM (
    SELECT jsonb_build_object(
      'member_number', p.member_number,
      'full_name', p.full_name,
      'state', COALESCE(p.state, ''),
      'lga', COALESCE(p.lga, ''),
      'status', p.status,
      'kyc_verified', (p.nin_verified AND p.bvn_verified),
      'ordinary_savings_kobo', COALESCE(MAX(CASE WHEN a.account_type = 'ordinary_savings' THEN a.balance END), 0),
      'target_savings_kobo', COALESCE(MAX(CASE WHEN a.account_type = 'target_savings' THEN a.balance END), 0),
      'fixed_deposit_kobo', COALESCE(MAX(CASE WHEN a.account_type = 'fixed_deposit' THEN a.balance END), 0),
      'share_capital_kobo', COALESCE(MAX(CASE WHEN a.account_type = 'share_capital' THEN a.balance END), 0),
      'loan_outstanding_kobo', COALESCE(MAX(CASE WHEN a.account_type = 'loan_principal' THEN a.balance END), 0),
      'joined_at', p.created_at
    ) AS row_data
    FROM public.profiles p
    LEFT JOIN public.accounts a ON a.owner_id = p.id AND a.currency = 'NGN'
    WHERE p.created_at < v_end_ts
    GROUP BY p.id, p.member_number, p.full_name, p.state, p.lga, p.status, p.nin_verified, p.bvn_verified, p.created_at
  ) sub;

  RETURN jsonb_build_object(
    'report_type', 'ANNUAL_RETURN_STATE_MINISTRY_OF_COMMERCE_AND_COOPERATIVES',
    'financial_year', p_year,
    'generated_at', NOW(),
    'society', jsonb_build_object(
      'name', v_settings.cooperative_name,
      'registration_number', v_settings.registration_number,
      'state_of_registration', v_settings.state_of_registration,
      'share_unit_price_kobo', v_settings.share_unit_price_kobo
    ),
    'annual_flow_summary', v_summary,
    'member_register_schedule', v_members
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. RPC Execution Grants (Least Privilege)
-- -----------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.post_double_entry_transaction(TEXT, public.transaction_type, BIGINT, public.transaction_channel, JSONB, JSONB, UUID, public.transaction_status) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.purchase_shares(UUID, BIGINT, TEXT, public.transaction_channel, UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_for_loan(UUID, public.loan_category, TEXT, BIGINT, INTEGER, public.interest_method, INTEGER, INTEGER, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.executive_approve_loan(UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_cooperative_metrics() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_annual_return_report(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.write_audit_log(UUID, TEXT, TEXT, UUID, JSONB, JSONB, INET) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_member_accounts(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.post_double_entry_transaction(TEXT, public.transaction_type, BIGINT, public.transaction_channel, JSONB, JSONB, UUID, public.transaction_status) TO service_role;
GRANT EXECUTE ON FUNCTION public.purchase_shares(UUID, BIGINT, TEXT, public.transaction_channel, UUID, TEXT, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.apply_for_loan(UUID, public.loan_category, TEXT, BIGINT, INTEGER, public.interest_method, INTEGER, INTEGER, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.executive_approve_loan(UUID, UUID, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_cooperative_metrics() TO service_role;
GRANT EXECUTE ON FUNCTION public.get_annual_return_report(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.write_audit_log(UUID, TEXT, TEXT, UUID, JSONB, JSONB, INET) TO service_role;
GRANT EXECUTE ON FUNCTION public.ensure_member_accounts(UUID) TO service_role;

REVOKE EXECUTE ON FUNCTION public.check_loan_eligibility(UUID, BIGINT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.check_guarantor_exposure(UUID, BIGINT, UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.respond_to_guarantor_request(UUID, UUID, public.guarantor_status, TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.check_loan_eligibility(UUID, BIGINT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_guarantor_exposure(UUID, BIGINT, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_to_guarantor_request(UUID, UUID, public.guarantor_status, TEXT) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 8. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.cooperative_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_guarantors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repayment_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 8.1 cooperative_settings
CREATE POLICY settings_select_authenticated
  ON public.cooperative_settings FOR SELECT
  TO authenticated
  USING (TRUE);

CREATE POLICY settings_update_admin_only
  ON public.cooperative_settings FOR UPDATE
  TO authenticated
  USING (public.has_any_role(ARRAY['admin'::public.user_role]))
  WITH CHECK (public.has_any_role(ARRAY['admin'::public.user_role]));

-- 8.2 profiles
CREATE POLICY profiles_select_own_or_oversight
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.has_any_role(ARRAY['treasurer'::public.user_role, 'president'::public.user_role, 'auditor'::public.user_role, 'admin'::public.user_role])
  );

-- Members update own profile only; trigger blocks privileged columns
CREATE POLICY profiles_update_own
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE POLICY profiles_update_admin
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.has_any_role(ARRAY['admin'::public.user_role]))
  WITH CHECK (public.has_any_role(ARRAY['admin'::public.user_role]));

-- 8.3 accounts
-- Direct writes to accounts are intentionally blocked for all authenticated roles;
-- mutations must flow through atomic double-entry RPCs.
CREATE POLICY accounts_select_own_or_oversight
  ON public.accounts FOR SELECT
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR public.has_any_role(ARRAY['treasurer'::public.user_role, 'president'::public.user_role, 'auditor'::public.user_role, 'admin'::public.user_role])
  );

-- 8.4 transactions
CREATE POLICY transactions_select_own_or_oversight
  ON public.transactions FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['treasurer'::public.user_role, 'president'::public.user_role, 'auditor'::public.user_role, 'admin'::public.user_role])
    OR created_by = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.ledger_entries le
      JOIN public.accounts a ON a.id = le.account_id
      WHERE le.transaction_id = transactions.id
        AND a.owner_id = auth.uid()
    )
  );

-- 8.5 ledger_entries (read-only for authorized viewers; immutable)
CREATE POLICY ledger_entries_select_own_or_oversight
  ON public.ledger_entries FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['treasurer'::public.user_role, 'president'::public.user_role, 'auditor'::public.user_role, 'admin'::public.user_role])
    OR EXISTS (
      SELECT 1
      FROM public.accounts a
      WHERE a.id = ledger_entries.account_id
        AND a.owner_id = auth.uid()
    )
  );

-- 8.6 loans
-- Members read own loans and loans they are asked to guarantee.
-- NO direct INSERT/UPDATE policies for authenticated roles — origination and dual
-- executive approval MUST execute via the validated RPCs so no single role can
-- bypass guarantor or dual-signatory rules.
CREATE POLICY loans_select_own_guarantor_or_oversight
  ON public.loans FOR SELECT
  TO authenticated
  USING (
    member_id = auth.uid()
    OR public.has_any_role(ARRAY['treasurer'::public.user_role, 'president'::public.user_role, 'auditor'::public.user_role, 'admin'::public.user_role])
    OR EXISTS (
      SELECT 1
      FROM public.loan_guarantors lg
      WHERE lg.loan_id = loans.id
        AND lg.guarantor_id = auth.uid()
    )
  );

-- 8.7 loan_guarantors
CREATE POLICY loan_guarantors_select_involved_or_oversight
  ON public.loan_guarantors FOR SELECT
  TO authenticated
  USING (
    guarantor_id = auth.uid()
    OR public.has_any_role(ARRAY['treasurer'::public.user_role, 'president'::public.user_role, 'auditor'::public.user_role, 'admin'::public.user_role])
    OR EXISTS (
      SELECT 1
      FROM public.loans l
      WHERE l.id = loan_guarantors.loan_id
        AND l.member_id = auth.uid()
    )
  );

-- Guarantors can only act on their own pending rows (and still recommended via RPC)
CREATE POLICY loan_guarantors_update_self_pending
  ON public.loan_guarantors FOR UPDATE
  TO authenticated
  USING (guarantor_id = auth.uid() AND status = 'pending')
  WITH CHECK (guarantor_id = auth.uid() AND status IN ('approved', 'declined'));

-- 8.8 repayment_schedules
CREATE POLICY repayment_schedules_select_own_or_oversight
  ON public.repayment_schedules FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['treasurer'::public.user_role, 'president'::public.user_role, 'auditor'::public.user_role, 'admin'::public.user_role])
    OR EXISTS (
      SELECT 1
      FROM public.loans l
      WHERE l.id = repayment_schedules.loan_id
        AND (
          l.member_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.loan_guarantors lg
            WHERE lg.loan_id = l.id AND lg.guarantor_id = auth.uid()
          )
        )
    )
  );

-- 8.9 audit_logs (strict read-only for auditor/admin/president/treasurer)
CREATE POLICY audit_logs_select_oversight
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['auditor'::public.user_role, 'admin'::public.user_role, 'president'::public.user_role, 'treasurer'::public.user_role])
  );

COMMIT;
