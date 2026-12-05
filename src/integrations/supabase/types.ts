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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_config: {
        Row: {
          key: string
          value: string
        }
        Insert: {
          key: string
          value?: string
        }
        Update: {
          key?: string
          value?: string
        }
        Relationships: []
      }
      marketplace_jobs: {
        Row: {
          id: string
          payload: Json
          updated_at: string
        }
        Insert: {
          id: string
          payload: Json
          updated_at?: string
        }
        Update: {
          id?: string
          payload?: Json
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          display_name: string | null
          documents: Json
          email: string
          id: string
          phone: string | null
          primary_role: string | null
          ride_categories: string[] | null
          roles: string[]
          runner_stage: string | null
          runner_status: string | null
          updated_at: string
        }
        Insert: {
          display_name?: string | null
          documents?: Json
          email: string
          id: string
          phone?: string | null
          primary_role?: string | null
          ride_categories?: string[] | null
          roles?: string[]
          runner_stage?: string | null
          runner_status?: string | null
          updated_at?: string
        }
        Update: {
          display_name?: string | null
          documents?: Json
          email?: string
          id?: string
          phone?: string | null
          primary_role?: string | null
          ride_categories?: string[] | null
          roles?: string[]
          runner_stage?: string | null
          runner_status?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      runner_locations: {
        Row: {
          heading: number | null
          lat: number
          lng: number
          runner_id: string
          updated_at: string
        }
        Insert: {
          heading?: number | null
          lat: number
          lng: number
          runner_id: string
          updated_at?: string
        }
        Update: {
          heading?: number | null
          lat?: number
          lng?: number
          runner_id?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_marketplace_job: {
        Args: {
          p_job_id: string
          p_runner_name: string
          p_runner_phone?: string
        }
        Returns: Json
      }
      admin_set_runner_status: {
        Args: { p_runner_status: string; p_target_user_id: string }
        Returns: undefined
      }
      admin_set_runner_ride_categories: {
        Args: { p_ride_categories: string[]; p_target_user_id: string }
        Returns: undefined
      }
      admin_assign_marketplace_job: {
        Args: { p_job_id: string; p_runner_email: string; p_runner_name?: string }
        Returns: Json
      }
      admin_upsert_app_config: {
        Args: { p_key: string; p_value: string }
        Returns: undefined
      }
      auth_runner_id: { Args: never; Returns: string }
      caller_can_modify_job: { Args: { p_payload: Json }; Returns: boolean }
      caller_is_admin: { Args: never; Returns: boolean }
      caller_is_approved_runner: { Args: never; Returns: boolean }
      ensure_bootstrap_admin: { Args: never; Returns: boolean }
      ensure_profile_for_user: {
        Args: {
          p_display_name?: string
          p_email: string
          p_phone?: string
          p_primary_role?: string
          p_roles?: string[]
          p_runner_stage?: string
          p_runner_status?: string
        }
        Returns: string
      }
      update_my_runner_status: {
        Args: { p_runner_status: string }
        Returns: undefined
      }
      fetch_marketplace_jobs_feed: {
        Args: never
        Returns: {
          id: string
          payload: Json
          updated_at: string
        }[]
      }
      fetch_profiles_for_admin: {
        Args: never
        Returns: {
          display_name: string | null
          documents: Json
          email: string
          id: string
          phone: string | null
          primary_role: string | null
          roles: string[]
          runner_stage: string | null
          runner_status: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      job_is_open_pending: { Args: { job_payload: Json }; Returns: boolean }
      job_owner_business_email: { Args: { job_payload: Json }; Returns: string }
      job_owner_customer_email: { Args: { job_payload: Json }; Returns: string }
      job_runner_email: { Args: { job_payload: Json }; Returns: string }
      parse_roles_from_metadata: { Args: { meta: Json }; Returns: string[] }
      user_has_admin_role: { Args: never; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
