export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "member" | "treasurer" | "president" | "auditor" | "admin";
export type MemberStatus = "pending_kyc" | "active" | "dormant" | "suspended" | "withdrawn";
export type AccountType =
  | "ordinary_savings"
  | "target_savings"
  | "fixed_deposit"
  | "share_capital"
  | "loan_principal"
  | "interest_income"
  | "penalty_income"
  | "reserve_fund"
  | "cash_bank"
  | "operational_expense";

export type TransactionType =
  | "deposit"
  | "withdrawal"
  | "share_purchase"
  | "loan_disbursement"
  | "loan_repayment"
  | "dividend"
  | "penalty"
  | "expense";

export type TransactionStatus = "pending" | "successful" | "failed" | "reversed";
export type TransactionChannel =
  | "virtual_account"
  | "card"
  | "direct_debit"
  | "manual_cash"
  | "internal";

export type EntryDirection = "debit" | "credit";
export type LoanCategory = "emergency" | "business" | "personal" | "asset";
export type InterestMethod = "flat" | "reducing";
export type LoanStatus =
  | "draft"
  | "awaiting_guarantors"
  | "pending_executive_approval"
  | "approved"
  | "disbursed"
  | "completed"
  | "defaulted"
  | "rejected";

export type GuarantorStatus = "pending" | "approved" | "declined";
export type RepaymentStatus = "upcoming" | "due" | "paid" | "overdue";

export interface NextOfKinJson {
  full_name?: string;
  relationship?: string;
  phone?: string;
  email?: string;
  address?: string;
  [key: string]: Json | undefined;
}

export interface Database {
  public: {
    Tables: {
      cooperative_settings: {
        Row: {
          id: number;
          cooperative_name: string;
          registration_number: string;
          state_of_registration: string;
          financial_year_start_month: number;
          loan_eligibility_multiplier: number;
          max_share_capital_ratio: number;
          share_unit_price_kobo: number;
          min_guarantors_required: number;
          updated_at: string;
        };
        Insert: {
          id?: number;
          cooperative_name?: string;
          registration_number?: string;
          state_of_registration?: string;
          financial_year_start_month?: number;
          loan_eligibility_multiplier?: number;
          max_share_capital_ratio?: number;
          share_unit_price_kobo?: number;
          min_guarantors_required?: number;
          updated_at?: string;
        };
        Update: {
          id?: number;
          cooperative_name?: string;
          registration_number?: string;
          state_of_registration?: string;
          financial_year_start_month?: number;
          loan_eligibility_multiplier?: number;
          max_share_capital_ratio?: number;
          share_unit_price_kobo?: number;
          min_guarantors_required?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          member_number: string;
          full_name: string;
          email: string;
          phone: string | null;
          dob: string | null;
          state: string | null;
          lga: string | null;
          role: UserRole;
          status: MemberStatus;
          nin_verified: boolean;
          bvn_verified: boolean;
          kyc_reference: string | null;
          next_of_kin: Json;
          virtual_bank_name: string | null;
          virtual_account_number: string | null;
          virtual_account_name: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          member_number: string;
          full_name: string;
          email: string;
          phone?: string | null;
          dob?: string | null;
          state?: string | null;
          lga?: string | null;
          role?: UserRole;
          status?: MemberStatus;
          nin_verified?: boolean;
          bvn_verified?: boolean;
          kyc_reference?: string | null;
          next_of_kin?: Json;
          virtual_bank_name?: string | null;
          virtual_account_number?: string | null;
          virtual_account_name?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          member_number?: string;
          full_name?: string;
          email?: string;
          phone?: string | null;
          dob?: string | null;
          state?: string | null;
          lga?: string | null;
          role?: UserRole;
          status?: MemberStatus;
          nin_verified?: boolean;
          bvn_verified?: boolean;
          kyc_reference?: string | null;
          next_of_kin?: Json;
          virtual_bank_name?: string | null;
          virtual_account_number?: string | null;
          virtual_account_name?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      accounts: {
        Row: {
          id: string;
          owner_id: string | null;
          account_type: AccountType;
          currency: string;
          balance: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string | null;
          account_type: AccountType;
          currency?: string;
          balance?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string | null;
          account_type?: AccountType;
          currency?: string;
          balance?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string;
          reference: string;
          type: TransactionType;
          amount_kobo: number;
          status: TransactionStatus;
          channel: TransactionChannel;
          metadata: Json;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          reference: string;
          type: TransactionType;
          amount_kobo: number;
          status?: TransactionStatus;
          channel: TransactionChannel;
          metadata?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          reference?: string;
          type?: TransactionType;
          amount_kobo?: number;
          status?: TransactionStatus;
          channel?: TransactionChannel;
          metadata?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      ledger_entries: {
        Row: {
          id: string;
          transaction_id: string;
          account_id: string;
          direction: EntryDirection;
          amount_kobo: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          transaction_id: string;
          account_id: string;
          direction: EntryDirection;
          amount_kobo: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          transaction_id?: string;
          account_id?: string;
          direction?: EntryDirection;
          amount_kobo?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      loans: {
        Row: {
          id: string;
          loan_number: string;
          member_id: string;
          category: LoanCategory;
          purpose: string | null;
          principal_kobo: number;
          interest_rate_bps: number;
          interest_method: InterestMethod;
          tenure_months: number;
          moratorium_months: number;
          required_guarantors: number;
          monthly_repayment_kobo: number;
          outstanding_kobo: number;
          status: LoanStatus;
          rejection_reason: string | null;
          president_approved_by: string | null;
          president_approved_at: string | null;
          treasurer_approved_by: string | null;
          treasurer_approved_at: string | null;
          disbursement_transaction_id: string | null;
          disbursed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          loan_number: string;
          member_id: string;
          category: LoanCategory;
          purpose?: string | null;
          principal_kobo: number;
          interest_rate_bps: number;
          interest_method?: InterestMethod;
          tenure_months: number;
          moratorium_months?: number;
          required_guarantors?: number;
          monthly_repayment_kobo: number;
          outstanding_kobo: number;
          status?: LoanStatus;
          rejection_reason?: string | null;
          president_approved_by?: string | null;
          president_approved_at?: string | null;
          treasurer_approved_by?: string | null;
          treasurer_approved_at?: string | null;
          disbursement_transaction_id?: string | null;
          disbursed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          loan_number?: string;
          member_id?: string;
          category?: LoanCategory;
          purpose?: string | null;
          principal_kobo?: number;
          interest_rate_bps?: number;
          interest_method?: InterestMethod;
          tenure_months?: number;
          moratorium_months?: number;
          required_guarantors?: number;
          monthly_repayment_kobo?: number;
          outstanding_kobo?: number;
          status?: LoanStatus;
          rejection_reason?: string | null;
          president_approved_by?: string | null;
          president_approved_at?: string | null;
          treasurer_approved_by?: string | null;
          treasurer_approved_at?: string | null;
          disbursement_transaction_id?: string | null;
          disbursed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      loan_guarantors: {
        Row: {
          id: string;
          loan_id: string;
          guarantor_id: string;
          guaranteed_amount_kobo: number;
          status: GuarantorStatus;
          signed_at: string | null;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          loan_id: string;
          guarantor_id: string;
          guaranteed_amount_kobo: number;
          status?: GuarantorStatus;
          signed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          loan_id?: string;
          guarantor_id?: string;
          guaranteed_amount_kobo?: number;
          status?: GuarantorStatus;
          signed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      repayment_schedules: {
        Row: {
          id: string;
          loan_id: string;
          installment_number: number;
          due_date: string;
          principal_kobo: number;
          interest_kobo: number;
          penalty_kobo: number;
          paid_kobo: number;
          status: RepaymentStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          loan_id: string;
          installment_number: number;
          due_date: string;
          principal_kobo: number;
          interest_kobo: number;
          penalty_kobo?: number;
          paid_kobo?: number;
          status?: RepaymentStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          loan_id?: string;
          installment_number?: number;
          due_date?: string;
          principal_kobo?: number;
          interest_kobo?: number;
          penalty_kobo?: number;
          paid_kobo?: number;
          status?: RepaymentStatus;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          old_data: Json | null;
          new_data: Json | null;
          ip_address: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          old_data?: Json | null;
          new_data?: Json | null;
          ip_address?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      post_double_entry_transaction: {
        Args: {
          p_reference: string;
          p_type: TransactionType;
          p_amount_kobo: number;
          p_channel: TransactionChannel;
          p_entries: Json;
          p_metadata?: Json;
          p_created_by?: string | null;
          p_status?: TransactionStatus;
        };
        Returns: Json;
      };
      purchase_shares: {
        Args: {
          p_member_id: string;
          p_amount_kobo: number;
          p_reference: string;
          p_channel?: TransactionChannel;
          p_created_by?: string | null;
          p_source?: string;
          p_metadata?: Json;
        };
        Returns: Json;
      };
      check_loan_eligibility: {
        Args: {
          p_member_id: string;
          p_principal_kobo: number;
        };
        Returns: Json;
      };
      check_guarantor_exposure: {
        Args: {
          p_guarantor_id: string;
          p_requested_amount_kobo: number;
          p_exclude_loan_id?: string | null;
        };
        Returns: Json;
      };
      apply_for_loan: {
        Args: {
          p_member_id: string;
          p_category: LoanCategory;
          p_purpose: string | null;
          p_principal_kobo: number;
          p_interest_rate_bps: number;
          p_interest_method: InterestMethod;
          p_tenure_months: number;
          p_moratorium_months: number;
          p_guarantors: Json;
        };
        Returns: Json;
      };
      respond_to_guarantor_request: {
        Args: {
          p_loan_id: string;
          p_guarantor_id: string;
          p_decision: GuarantorStatus;
          p_rejection_reason?: string | null;
        };
        Returns: Json;
      };
      executive_approve_loan: {
        Args: {
          p_loan_id: string;
          p_actor_id: string;
          p_decision: string;
          p_rejection_reason?: string | null;
          p_disbursement_reference?: string | null;
        };
        Returns: Json;
      };
      get_cooperative_metrics: {
        Args: Record<string, never>;
        Returns: Json;
      };
      get_annual_return_report: {
        Args: {
          p_year: number;
        };
        Returns: Json;
      };
      write_audit_log: {
        Args: {
          p_actor_id: string | null;
          p_action: string;
          p_entity_type: string;
          p_entity_id: string | null;
          p_old_data?: Json | null;
          p_new_data?: Json | null;
          p_ip_address?: string | null;
        };
        Returns: string;
      };
      ensure_member_accounts: {
        Args: {
          p_owner_id: string;
        };
        Returns: void;
      };
    };
    Enums: {
      user_role: UserRole;
      member_status: MemberStatus;
      account_type: AccountType;
      transaction_type: TransactionType;
      transaction_status: TransactionStatus;
      transaction_channel: TransactionChannel;
      entry_direction: EntryDirection;
      loan_category: LoanCategory;
      interest_method: InterestMethod;
      loan_status: LoanStatus;
      guarantor_status: GuarantorStatus;
      repayment_status: RepaymentStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}
