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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      access_audit: {
        Row: {
          action: string
          actor_id: string
          after_rights: Json
          before_rights: Json
          created_at: string
          employee_id: string
          id: string
          organization_id: string
          reason: string
        }
        Insert: {
          action: string
          actor_id: string
          after_rights: Json
          before_rights: Json
          created_at?: string
          employee_id: string
          id?: string
          organization_id: string
          reason?: string
        }
        Update: {
          action?: string
          actor_id?: string
          after_rights?: Json
          before_rights?: Json
          created_at?: string
          employee_id?: string
          id?: string
          organization_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_audit_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_access_state: {
        Row: {
          organization_id: string
          paused: boolean
          reason: string | null
          updated_at: string
        }
        Insert: {
          organization_id: string
          paused?: boolean
          reason?: string | null
          updated_at?: string
        }
        Update: {
          organization_id?: string
          paused?: boolean
          reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_access_state_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_access: {
        Row: {
          can_edit: boolean
          client_id: string
          email: string | null
          user_id: string
        }
        Insert: {
          can_edit?: boolean
          client_id: string
          email?: string | null
          user_id: string
        }
        Update: {
          can_edit?: boolean
          client_id?: string
          email?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_access_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          code: string | null
          gstin: string | null
          id: string
          name: string
        }
        Insert: {
          address?: string | null
          code?: string | null
          gstin?: string | null
          id?: string
          name: string
        }
        Update: {
          address?: string | null
          code?: string | null
          gstin?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      daily_attendance: {
        Row: {
          client_id: string
          day: string
          employee_id: string
          id: string
          in_time: string | null
          out_time: string | null
          status: string | null
          workbook_status: string | null
        }
        Insert: {
          client_id: string
          day: string
          employee_id: string
          id?: string
          in_time?: string | null
          out_time?: string | null
          status?: string | null
          workbook_status?: string | null
        }
        Update: {
          client_id?: string
          day?: string
          employee_id?: string
          id?: string
          in_time?: string | null
          out_time?: string | null
          status?: string | null
          workbook_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_attendance_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_attendance_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_access: {
        Row: {
          enabled: boolean
          feature: string
          organization_id: string
          user_id: string
        }
        Insert: {
          enabled?: boolean
          feature: string
          organization_id: string
          user_id: string
        }
        Update: {
          enabled?: boolean
          feature?: string
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_access_feature_fkey"
            columns: ["feature"]
            isOneToOne: false
            referencedRelation: "feature_catalog"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "employee_access_organization_id_user_id_fkey"
            columns: ["organization_id", "user_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["organization_id", "user_id"]
          },
        ]
      }
      employee_logins: {
        Row: {
          client_id: string
          employee_id: string
          login_code: string
          must_change_password: boolean
          user_id: string
        }
        Insert: {
          client_id: string
          employee_id: string
          login_code: string
          must_change_password?: boolean
          user_id: string
        }
        Update: {
          client_id?: string
          employee_id?: string
          login_code?: string
          must_change_password?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_logins_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_logins_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_requests: {
        Row: {
          created_at: string
          employee_id: string
          fields: Json
          id: string
          kind: string
          organization_id: string
          status: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          fields: Json
          id?: string
          kind: string
          organization_id: string
          status?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          fields?: Json
          id?: string
          kind?: string
          organization_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_requests_organization_id_employee_id_fkey"
            columns: ["organization_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["organization_id", "user_id"]
          },
        ]
      }
      employees: {
        Row: {
          client_id: string
          doj: string | null
          emp_code: string
          exit_date: string | null
          hr_checklist: Json
          id: string
          manager_employee_id: string | null
          name: string
          status: string
        }
        Insert: {
          client_id: string
          doj?: string | null
          emp_code: string
          exit_date?: string | null
          hr_checklist?: Json
          id?: string
          manager_employee_id?: string | null
          name: string
          status?: string
        }
        Update: {
          client_id?: string
          doj?: string | null
          emp_code?: string
          exit_date?: string | null
          hr_checklist?: Json
          id?: string
          manager_employee_id?: string | null
          name?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_manager_employee_id_fkey"
            columns: ["manager_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      ess_approver_assignments: {
        Row: {
          active: boolean
          client_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          active?: boolean
          client_id: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          active?: boolean
          client_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ess_approver_assignments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      ess_decision_events: {
        Row: {
          action: string | null
          actor_id: string | null
          client_id: string | null
          employee_id: string | null
          id: string
          note: string | null
          occurred_at: string
          previous_stage: string | null
          previous_status: string | null
          request_id: string
          revision: number | null
          stage: string | null
          status: string | null
        }
        Insert: {
          action?: string | null
          actor_id?: string | null
          client_id?: string | null
          employee_id?: string | null
          id?: string
          note?: string | null
          occurred_at?: string
          previous_stage?: string | null
          previous_status?: string | null
          request_id: string
          revision?: number | null
          stage?: string | null
          status?: string | null
        }
        Update: {
          action?: string | null
          actor_id?: string | null
          client_id?: string | null
          employee_id?: string | null
          id?: string
          note?: string | null
          occurred_at?: string
          previous_stage?: string | null
          previous_status?: string | null
          request_id?: string
          revision?: number | null
          stage?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ess_decision_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "ess_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      ess_logins: {
        Row: {
          login_id: string
          organization_id: string
          reserved_at: string
          user_id: string | null
        }
        Insert: {
          login_id: string
          organization_id: string
          reserved_at?: string
          user_id?: string | null
        }
        Update: {
          login_id?: string
          organization_id?: string
          reserved_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ess_logins_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ess_requests: {
        Row: {
          client_id: string
          created_at: string
          current_approver: string | null
          decided_at: string | null
          decided_by: string | null
          decision_note: string
          domain_effect: Json | null
          employee_id: string
          id: string
          kind: string
          payload: Json
          revision: number
          stage: string
          status: string
          submitted_manager: string | null
          workflow_version: number
        }
        Insert: {
          client_id: string
          created_at?: string
          current_approver?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string
          domain_effect?: Json | null
          employee_id: string
          id?: string
          kind: string
          payload?: Json
          revision?: number
          stage?: string
          status?: string
          submitted_manager?: string | null
          workflow_version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          current_approver?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string
          domain_effect?: Json | null
          employee_id?: string
          id?: string
          kind?: string
          payload?: Json
          revision?: number
          stage?: string
          status?: string
          submitted_manager?: string | null
          workflow_version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ess_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ess_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_catalog: {
        Row: {
          key: string
          label: string
          manager_only: boolean
        }
        Insert: {
          key: string
          label: string
          manager_only?: boolean
        }
        Update: {
          key?: string
          label?: string
          manager_only?: boolean
        }
        Relationships: []
      }
      hr_letters: {
        Row: {
          body: string
          candidate_id: string | null
          client_id: string
          created_at: string
          details: NonNullable<Json>
          employee_id: string | null
          id: string
          kind: string
          letter_date: string
          recipient: string
          reference: string
          signatory: string
          status: string
          subject: string
        }
        Insert: {
          body: string
          candidate_id?: string | null
          client_id: string
          created_at?: string
          details?: NonNullable<Json>
          employee_id?: string | null
          id?: string
          kind: string
          letter_date: string
          recipient: string
          reference?: string
          signatory?: string
          status?: string
          subject: string
        }
        Update: {
          body?: string
          candidate_id?: string | null
          client_id?: string
          created_at?: string
          details?: NonNullable<Json>
          employee_id?: string | null
          id?: string
          kind?: string
          letter_date?: string
          recipient?: string
          reference?: string
          signatory?: string
          status?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_letters_client_id_candidate_id_fkey"
            columns: ["client_id", "candidate_id"]
            isOneToOne: false
            referencedRelation: "hr_candidates"
            referencedColumns: ["client_id", "id"]
          },
          {
            foreignKeyName: "hr_letters_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_letters_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          active: boolean
          branch: string
          department: string
          designation: string
          employee_code: string
          manager_id: string | null
          must_change_password: boolean
          organization_id: string
          user_id: string
        }
        Insert: {
          active?: boolean
          branch?: string
          department?: string
          designation?: string
          employee_code: string
          manager_id?: string | null
          must_change_password?: boolean
          organization_id: string
          user_id: string
        }
        Update: {
          active?: boolean
          branch?: string
          department?: string
          designation?: string
          employee_code?: string
          manager_id?: string | null
          must_change_password?: boolean
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_organization_id_manager_id_fkey"
            columns: ["organization_id", "manager_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["organization_id", "user_id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          code: string
          id: string
          name: string
        }
        Insert: {
          code: string
          id?: string
          name: string
        }
        Update: {
          code?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      payroll_user_roles: {
        Row: {
          role: string
          user_id: string
        }
        Insert: {
          role: string
          user_id: string
        }
        Update: {
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          display_name: string
          id: string
          preferences: Json
        }
        Insert: {
          avatar_url?: string | null
          display_name?: string
          id: string
          preferences?: Json
        }
        Update: {
          avatar_url?: string | null
          display_name?: string
          id?: string
          preferences?: Json
        }
        Relationships: []
      }
      request_events: {
        Row: {
          actor_id: string
          created_at: string
          id: string
          note: string
          request_id: string
          status: string
        }
        Insert: {
          actor_id: string
          created_at?: string
          id?: string
          note?: string
          request_id: string
          status: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: string
          note?: string
          request_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "employee_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["ess_role"]
          user_id: string
        }
        Insert: {
          id?: string
          organization_id: string
          role?: Database["public"]["Enums"]["ess_role"]
          user_id: string
        }
        Update: {
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["ess_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_organization_id_user_id_fkey"
            columns: ["organization_id", "user_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["organization_id", "user_id"]
          },
        ]
      }
      weekly_access_summaries: {
        Row: {
          error_message: string | null
          event_count: number
          generated_at: string | null
          lease_until: string | null
          organization_id: string
          status: string
          summary: string | null
          week_start: string
        }
        Insert: {
          error_message?: string | null
          event_count?: number
          generated_at?: string | null
          lease_until?: string | null
          organization_id: string
          status?: string
          summary?: string | null
          week_start: string
        }
        Update: {
          error_message?: string | null
          event_count?: number
          generated_at?: string | null
          lease_until?: string | null
          organization_id?: string
          status?: string
          summary?: string | null
          week_start: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_access_summaries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acquire_summary_lease: {
        Args: { event_total: number; org: string; week: string }
        Returns: boolean
      }
      can_edit_client: { Args: { p_client: string }; Returns: boolean }
      can_manage_employee: { Args: { p_employee: string }; Returns: boolean }
      can_view_client: { Args: { p_client: string }; Returns: boolean }
      change_ess_access: {
        Args: {
          allowed?: boolean
          feature_key?: string
          note?: string
          operation: string
          org: string
          source_id?: string
          targets: string[]
        }
        Returns: number
      }
      claim_ess_owner: {
        Args: {
          p_company_code: string
          p_company_name: string
          p_login_id: string
          p_user_id: string
        }
        Returns: string
      }
      complete_ess_password_change: { Args: never; Returns: undefined }
      create_ess_workspace: {
        Args: { company_code: string; company_name: string }
        Returns: string
      }
      decide_ess_request: {
        Args: { decision: string; reason?: string; request_uuid: string }
        Returns: undefined
      }
      ess_can_decide: { Args: { p_request: string }; Returns: boolean }
      ess_can_read: { Args: { p_request: string }; Returns: boolean }
      ess_document_access: {
        Args: { p_name: string; p_write?: boolean }
        Returns: boolean
      }
      ess_eligible_approver: {
        Args: { p_client: string; p_role: string; p_user: string }
        Returns: boolean
      }
      ess_feature: {
        Args: { feature_key: string; org: string }
        Returns: boolean
      }
      ess_forward_receivers: { Args: { p_request: string }; Returns: Json }
      ess_has_role: {
        Args: { org: string; roles: Database["public"]["Enums"]["ess_role"][] }
        Returns: boolean
      }
      ess_hr_eligible: {
        Args: { p_client: string; p_user: string }
        Returns: boolean
      }
      ess_hr_reviewer: {
        Args: { p_client: string; p_employee: string }
        Returns: string
      }
      ess_is_amount: {
        Args: { p: Json; p_positive?: boolean }
        Returns: boolean
      }
      ess_is_date: { Args: { p: string }; Returns: boolean }
      ess_joining_items: { Args: never; Returns: string[] }
      ess_list_requests: {
        Args: { p_client?: string; p_offset?: number }
        Returns: Json
      }
      ess_manager: { Args: { p_employee: string }; Returns: string }
      ess_manager_user: { Args: { p_employee: string }; Returns: string }
      ess_member: { Args: { org: string }; Returns: boolean }
      ess_member_of: {
        Args: { p_client: string; p_user: string }
        Returns: boolean
      }
      ess_offboarding_items: { Args: never; Returns: string[] }
      ess_owner_exists: { Args: never; Returns: boolean }
      ess_request_action: {
        Args: {
          p_action: string
          p_id: string
          p_note?: string
          p_receiver?: string
          p_revision: number
        }
        Returns: Json
      }
      ess_submit_request: {
        Args: { p_id: string; p_kind: string; p_payload: Json }
        Returns: Json
      }
      ess_v2_apply: {
        Args: { r: Database["public"]["Tables"]["ess_requests"]["Row"] }
        Returns: Json
      }
      ess_v2_can_decide: { Args: { p_id: string }; Returns: boolean }
      ess_v2_can_read: { Args: { p_id: string }; Returns: boolean }
      ess_v2_file_access: {
        Args: { p_name: string; p_write?: boolean }
        Returns: boolean
      }
      ess_v2_row: {
        Args: { r: Database["public"]["Tables"]["ess_requests"]["Row"] }
        Returns: Json
      }
      ess_v2_validate: {
        Args: {
          e: Database["public"]["Tables"]["employees"]["Row"]
          p: Json
          p_kind: string
        }
        Returns: undefined
      }
      ess_workflow_capabilities: { Args: never; Returns: Json }
      has_role: { Args: { p_role: string; p_user: string }; Returns: boolean }
      my_employee_id: { Args: never; Returns: string }
      provision_ess_employee: {
        Args: {
          p_actor: string
          p_default_access: boolean
          p_dept: string
          p_job: string
          p_location: string
          p_login_id: string
          p_manager: string
          p_org: string
          p_role: Database["public"]["Enums"]["ess_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      release_ess_login: { Args: { p_login_id: string }; Returns: undefined }
      reserve_ess_login: {
        Args: { p_org: string; p_prefix: string }
        Returns: string
      }
      reset_ess_employee_password: {
        Args: { p_actor: string; p_org: string; p_target: string }
        Returns: undefined
      }
      resolve_company_code: { Args: { p_code: string }; Returns: string }
      submit_ess_request: {
        Args: { org: string; request_fields: Json; request_kind: string }
        Returns: string
      }
      update_ess_employee: {
        Args: {
          code: string
          dept: string
          is_active: boolean
          job: string
          location: string
          manager: string
          new_role: Database["public"]["Enums"]["ess_role"]
          org: string
          target: string
        }
        Returns: undefined
      }
    }
    Enums: {
      ess_role: "employee" | "manager" | "admin" | "owner"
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
    ? DefaultSchema["CompositeTypes"][DefaultSchemaEnumNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      ess_role: ["employee", "manager", "admin", "owner"],
    },
  },
} as const
