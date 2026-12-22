export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      account_blocks: {
        Row: {
          actor_id: string
          created_at: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          reason: string
          user_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_blocks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          target: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          target: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          target?: string
        }
        Relationships: []
      }
      demo_wallets: {
        Row: {
          credits: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          credits?: number
          user_id: string
        }
        Update: {
          credits?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_accounts: {
        Row: {
          available_cents: number
          reserved_cents: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          available_cents?: number
          reserved_cents?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          available_cents?: number
          reserved_cents?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          detail: NonNullable<Json>
          id: number
          ref: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          ref?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          ref?: string
          user_id?: string | null
        }
        Relationships: []
      }
      fin_deposits: {
        Row: {
          amount_cents: number
          copy_paste: string | null
          created_at: string
          expires_at: string | null
          fee_cents: number | null
          id: string
          idempotency_key: string
          last_checked_at: string | null
          last_error: string | null
          net_cents: number | null
          paid_at: string | null
          provider: string
          provider_id: string | null
          refunded_cents: number
          request_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          copy_paste?: string | null
          created_at?: string
          expires_at?: string | null
          fee_cents?: number | null
          id?: string
          idempotency_key: string
          last_checked_at?: string | null
          last_error?: string | null
          net_cents?: number | null
          paid_at?: string | null
          provider?: string
          provider_id?: string | null
          refunded_cents?: number
          request_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          copy_paste?: string | null
          created_at?: string
          expires_at?: string | null
          fee_cents?: number | null
          id?: string
          idempotency_key?: string
          last_checked_at?: string | null
          last_error?: string | null
          net_cents?: number | null
          paid_at?: string | null
          provider?: string
          provider_id?: string | null
          refunded_cents?: number
          request_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_deposits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_ledger: {
        Row: {
          available_after: number
          available_delta: number
          created_at: string
          entry_type: string
          id: number
          ref_id: string
          ref_type: string
          reserved_after: number
          reserved_delta: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          available_after: number
          available_delta: number
          created_at?: string
          entry_type: string
          id?: never
          ref_id: string
          ref_type: string
          reserved_after: number
          reserved_delta: number
          user_id: string
        }
        Update: {
          available_after?: number
          available_delta?: number
          created_at?: string
          entry_type?: string
          id?: never
          ref_id?: string
          ref_type?: string
          reserved_after?: number
          reserved_delta?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_reconciliations: {
        Row: {
          actor_id: string | null
          created_at: string
          deposits_checked: number
          detail: string
          fixed: number
          id: string
          origin: string
          status: string
          withdrawals_checked: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          deposits_checked?: number
          detail?: string
          fixed?: number
          id?: string
          origin: string
          status: string
          withdrawals_checked?: number
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          deposits_checked?: number
          detail?: string
          fixed?: number
          id?: string
          origin?: string
          status?: string
          withdrawals_checked?: number
        }
        Relationships: []
      }
      fin_webhook_events: {
        Row: {
          delivery_id: string | null
          detail: string
          event_id: string
          event_type: string
          payload: NonNullable<Json>
          processed_at: string | null
          provider_ref: string | null
          received_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          delivery_id?: string | null
          detail?: string
          event_id: string
          event_type: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          provider_ref?: string | null
          received_at?: string
          status?: string
        }
        Update: {
          delivery_id?: string | null
          detail?: string
          event_id?: string
          event_type?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          provider_ref?: string | null
          received_at?: string
          status?: string
        }
        Relationships: []
      }
      fin_withdrawal_events: {
        Row: {
          actor_id: string | null
          created_at: string
          detail: string
          from_status: string | null
          id: number
          to_status: string
          user_id: string
          withdrawal_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          detail?: string
          from_status?: string | null
          id?: never
          to_status: string
          user_id: string
          withdrawal_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          detail?: string
          from_status?: string | null
          id?: never
          to_status?: string
          user_id?: string
          withdrawal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_withdrawal_events_withdrawal_id_fkey"
            columns: ["withdrawal_id"]
            isOneToOne: false
            referencedRelation: "fin_withdrawals"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_withdrawals: {
        Row: {
          amount_cents: number
          completed_at: string | null
          created_at: string
          end_to_end_id: string | null
          failure_reason: string | null
          id: string
          idempotency_key: string
          key_type: string
          last_checked_at: string | null
          last_error: string | null
          pix_key: string
          provider: string
          provider_fee_cents: number | null
          provider_id: string | null
          request_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          completed_at?: string | null
          created_at?: string
          end_to_end_id?: string | null
          failure_reason?: string | null
          id?: string
          idempotency_key: string
          key_type: string
          last_checked_at?: string | null
          last_error?: string | null
          pix_key: string
          provider?: string
          provider_fee_cents?: number | null
          provider_id?: string | null
          request_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          completed_at?: string | null
          created_at?: string
          end_to_end_id?: string | null
          failure_reason?: string | null
          id?: string
          idempotency_key?: string
          key_type?: string
          last_checked_at?: string | null
          last_error?: string | null
          pix_key?: string
          provider?: string
          provider_fee_cents?: number | null
          provider_id?: string | null
          request_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_withdrawals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      game_sessions: {
        Row: {
          created_at: string
          demo_amount: number
          id: string
          mode: string
          rounds: number
          score: number
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          demo_amount?: number
          id: string
          mode: string
          rounds?: number
          score?: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          demo_amount?: number
          id?: string
          mode?: string
          rounds?: number
          score?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          tutorial_seen: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          id: string
          tutorial_seen?: boolean
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          tutorial_seen?: boolean
        }
        Relationships: []
      }
      referrals: {
        Row: {
          created_at: string
          referred_id: string
          referrer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          referred_id: string
          referrer_id: string
        }
        Update: {
          created_at?: string
          referred_id?: string
          referrer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referred_id_fkey"
            columns: ["referred_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_banners: {
        Row: {
          alt_text: string
          enabled: boolean
          height: number
          slot: string
          storage_path: string | null
          updated_at: string
          width: number
        }
        ComputedFields: never
        Insert: {
          alt_text?: string
          enabled?: boolean
          height?: number
          slot: string
          storage_path?: string | null
          updated_at?: string
          width?: number
        }
        Update: {
          alt_text?: string
          enabled?: boolean
          height?: number
          slot?: string
          storage_path?: string | null
          updated_at?: string
          width?: number
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          id: number
          max_deposit_cents: number
          max_withdrawal_cents: number
          min_deposit_cents: number
          min_withdrawal_cents: number
          site_name: string
          tagline: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          max_deposit_cents?: number
          max_withdrawal_cents?: number
          min_deposit_cents?: number
          min_withdrawal_cents?: number
          site_name?: string
          tagline?: string
          updated_at?: string
        }
        Update: {
          id?: number
          max_deposit_cents?: number
          max_withdrawal_cents?: number
          min_deposit_cents?: number
          min_withdrawal_cents?: number
          site_name?: string
          tagline?: string
          updated_at?: string
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          created_at: string
          id: string
          message: string
          reply: string
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          reply?: string
          status?: string
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          reply?: string
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      system_checks: {
        Row: {
          created_at: string
          detail: string
          id: string
          latency_ms: number | null
          service: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail: string
          id?: string
          latency_ms?: number | null
          service: string
          status: string
        }
        Update: {
          created_at?: string
          detail?: string
          id?: string
          latency_ms?: number | null
          service?: string
          status?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          permissions: string[]
          role: Database["public"]["Enums"]["hexa_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          permissions?: string[]
          role: Database["public"]["Enums"]["hexa_role"]
          user_id: string
        }
        Update: {
          id?: string
          permissions?: string[]
          role?: Database["public"]["Enums"]["hexa_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          direction: string
          id: string
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          direction: string
          id?: string
          request_id: string
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          direction?: string
          id?: string
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      fin_admin_report: {
        Args: {
          bucket?: string
          days?: number
          page_number?: number
          search_text?: string
          section: string
          status_filter?: string
        }
        Returns: Json
      }
      fin_apply_payment: {
        Args: {
          p_amount: number
          p_fee: number
          p_net: number
          p_paid_at: string
          p_provider_id: string
          p_refunded: number
          p_source: string
          p_status: string
        }
        Returns: string
      }
      fin_attach_charge: {
        Args: {
          p_copy: string
          p_deposit: string
          p_expires: string
          p_provider_id: string
        }
        Returns: undefined
      }
      fin_cancel_withdrawal: { Args: { p_id: string }; Returns: undefined }
      fin_create_deposit: {
        Args: { p_amount: number; p_request: string }
        Returns: {
          amount_cents: number
          copy_paste: string | null
          created_at: string
          expires_at: string | null
          fee_cents: number | null
          id: string
          idempotency_key: string
          last_checked_at: string | null
          last_error: string | null
          net_cents: number | null
          paid_at: string | null
          provider: string
          provider_id: string | null
          refunded_cents: number
          request_id: string
          status: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "fin_deposits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fin_fail_deposit: {
        Args: { p_definitive: boolean; p_deposit: string; p_error: string }
        Returns: undefined
      }
      fin_move: {
        Args: {
          p_avail: number
          p_ref: string
          p_ref_type: string
          p_res: number
          p_type: string
          p_user: string
        }
        Returns: undefined
      }
      fin_period_totals: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      fin_record_webhook: {
        Args: {
          p_delivery: string
          p_event_id: string
          p_payload: Json
          p_ref: string
          p_type: string
        }
        Returns: boolean
      }
      fin_request_withdrawal: {
        Args: {
          p_amount: number
          p_key: string
          p_key_type: string
          p_request: string
        }
        Returns: {
          amount_cents: number
          completed_at: string | null
          created_at: string
          end_to_end_id: string | null
          failure_reason: string | null
          id: string
          idempotency_key: string
          key_type: string
          last_checked_at: string | null
          last_error: string | null
          pix_key: string
          provider: string
          provider_fee_cents: number | null
          provider_id: string | null
          request_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "fin_withdrawals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fin_review_withdrawal: {
        Args: { p_approve: boolean; p_id: string; p_reason: string }
        Returns: {
          amount_cents: number
          completed_at: string | null
          created_at: string
          end_to_end_id: string | null
          failure_reason: string | null
          id: string
          idempotency_key: string
          key_type: string
          last_checked_at: string | null
          last_error: string | null
          pix_key: string
          provider: string
          provider_fee_cents: number | null
          provider_id: string | null
          request_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "fin_withdrawals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fin_update_limits: {
        Args: {
          p_max_dep: number
          p_max_wd: number
          p_min_dep: number
          p_min_wd: number
        }
        Returns: undefined
      }
      fin_withdrawal_requeue: {
        Args: { p_error: string; p_id: string }
        Returns: undefined
      }
      fin_withdrawal_result: {
        Args: {
          p_e2e: string
          p_fee: number
          p_id: string
          p_provider_id: string
          p_reason: string
          p_source: string
          p_status: string
        }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["hexa_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hexa_register_affiliate_click: { Args: { p_code: string }; Returns: undefined }
      hexa_claim_affiliate: { Args: { p_code: string }; Returns: undefined }
      hexa_affiliate_apply: { Args: Record<PropertyKey, never>; Returns: Json }
      hexa_affiliate_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      hexa_affiliate_request_payout: { Args: { p_amount: number; p_key: string; p_key_type: string }; Returns: string }
      hexa_admin_affiliates: { Args: { p_action: string; p_user?: string | null; p_rate?: number | null; p_note?: string }; Returns: Json }
      hexa_admin_access: { Args: Record<PropertyKey, never>; Returns: Json }
      hexa_admin_action: {
        Args: { action_name: string; payload: Json }
        Returns: undefined
      }
      hexa_admin_report: {
        Args: {
          days?: number
          page_number?: number
          search_text?: string
          section: string
        }
        Returns: Json
      }
      hexa_claim_referral: { Args: { referrer: string }; Returns: undefined }
      hexa_demo_transfer:
        | { Args: { amount: number; direction: string }; Returns: number }
        | {
            Args: { amount: number; direction: string; request_id: string }
            Returns: number
          }
      hexa_permission: { Args: { permission: string }; Returns: boolean }
      hexa_personal_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      hexa_record_game: {
        Args: {
          demonstration: number
          game_mode: string
          game_rounds: number
          game_score: number
          game_status: string
          session_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      hexa_role: "owner" | "admin" | "support" | "analyst"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      hexa_role: ["owner", "admin", "support", "analyst"],
    },
  },
} as const
