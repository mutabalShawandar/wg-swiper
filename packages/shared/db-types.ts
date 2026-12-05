export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey";
            columns: ["blocked_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey";
            columns: ["blocker_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_documents: {
        Row: {
          id: string;
          kind: Database["public"]["Enums"]["consent_document_kind"];
          published_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          kind: Database["public"]["Enums"]["consent_document_kind"];
          published_at?: string;
          version: number;
        };
        Update: {
          id?: string;
          kind?: Database["public"]["Enums"]["consent_document_kind"];
          published_at?: string;
          version?: number;
        };
        Relationships: [];
      };
      lifestyle_tags: {
        Row: {
          category: string;
          label_de: string;
          label_en: string;
          slug: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          label_de: string;
          label_en: string;
          slug: string;
          sort_order?: number;
        };
        Update: {
          category?: string;
          label_de?: string;
          label_en?: string;
          slug?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      listing_photos: {
        Row: {
          created_at: string;
          id: string;
          listing_id: string;
          path: string;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          listing_id: string;
          path: string;
          position: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          listing_id?: string;
          path?: string;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: "listing_photos_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
        ];
      };
      listings: {
        Row: {
          anmeldung: boolean;
          available_from: string;
          available_until: string | null;
          city: string;
          created_at: string;
          description: string | null;
          district: string | null;
          furnished: boolean;
          host_id: string;
          id: string;
          is_active: boolean;
          location: unknown;
          plz: string;
          rent_cold: number;
          rent_warm: number;
          room_size: number;
          updated_at: string;
          wg_size: number;
          wg_type: Database["public"]["Enums"]["wg_type"];
        };
        ComputedFields: never;
        Insert: {
          anmeldung?: boolean;
          available_from: string;
          available_until?: string | null;
          city: string;
          created_at?: string;
          description?: string | null;
          district?: string | null;
          furnished?: boolean;
          host_id?: string;
          id?: string;
          is_active?: boolean;
          location: unknown;
          plz: string;
          rent_cold: number;
          rent_warm: number;
          room_size: number;
          updated_at?: string;
          wg_size: number;
          wg_type: Database["public"]["Enums"]["wg_type"];
        };
        Update: {
          anmeldung?: boolean;
          available_from?: string;
          available_until?: string | null;
          city?: string;
          created_at?: string;
          description?: string | null;
          district?: string | null;
          furnished?: boolean;
          host_id?: string;
          id?: string;
          is_active?: boolean;
          location?: unknown;
          plz?: string;
          rent_cold?: number;
          rent_warm?: number;
          room_size?: number;
          updated_at?: string;
          wg_size?: number;
          wg_type?: Database["public"]["Enums"]["wg_type"];
        };
        Relationships: [
          {
            foreignKeyName: "listings_host_id_fkey";
            columns: ["host_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      matches: {
        Row: {
          created_at: string;
          id: string;
          unmatched_at: string | null;
          user_a: string;
          user_b: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          unmatched_at?: string | null;
          user_a: string;
          user_b: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          unmatched_at?: string | null;
          user_a?: string;
          user_b?: string;
        };
        Relationships: [
          {
            foreignKeyName: "matches_user_a_fkey";
            columns: ["user_a"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "matches_user_b_fkey";
            columns: ["user_b"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          match_id: string;
          sender_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          match_id: string;
          sender_id?: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          match_id?: string;
          sender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_photos: {
        Row: {
          created_at: string;
          id: string;
          path: string;
          position: number;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          path: string;
          position: number;
          profile_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          path?: string;
          position?: number;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profile_photos_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_tags: {
        Row: {
          created_at: string;
          profile_id: string;
          tag_slug: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          profile_id?: string;
          tag_slug: string;
        };
        Update: {
          created_at?: string;
          profile_id?: string;
          tag_slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profile_tags_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profile_tags_tag_slug_fkey";
            columns: ["tag_slug"];
            isOneToOne: false;
            referencedRelation: "lifestyle_tags";
            referencedColumns: ["slug"];
          },
        ];
      };
      profiles: {
        Row: {
          bio: string | null;
          birthdate: string | null;
          created_at: string;
          display_name: string | null;
          id: string;
          locale: string;
          onboarding_done: boolean;
          role: Database["public"]["Enums"]["user_role"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          birthdate?: string | null;
          created_at?: string;
          display_name?: string | null;
          id: string;
          locale?: string;
          onboarding_done?: boolean;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
        };
        Update: {
          bio?: string | null;
          birthdate?: string | null;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          locale?: string;
          onboarding_done?: boolean;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
      reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: string;
          reason: Database["public"]["Enums"]["report_reason"];
          reported_id: string;
          reporter_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason: Database["public"]["Enums"]["report_reason"];
          reported_id: string;
          reporter_id: string;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason?: Database["public"]["Enums"]["report_reason"];
          reported_id?: string;
          reporter_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reports_reported_id_fkey";
            columns: ["reported_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      seeker_prefs: {
        Row: {
          budget_max: number;
          budget_min: number;
          city: string;
          created_at: string;
          location: unknown;
          move_in_from: string | null;
          move_in_to: string | null;
          preferred_wg_types: Database["public"]["Enums"]["wg_type"][];
          profile_id: string;
          radius_km: number;
          stay_months: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          budget_max: number;
          budget_min?: number;
          city: string;
          created_at?: string;
          location?: unknown;
          move_in_from?: string | null;
          move_in_to?: string | null;
          preferred_wg_types?: Database["public"]["Enums"]["wg_type"][];
          profile_id?: string;
          radius_km?: number;
          stay_months?: number | null;
          updated_at?: string;
        };
        Update: {
          budget_max?: number;
          budget_min?: number;
          city?: string;
          created_at?: string;
          location?: unknown;
          move_in_from?: string | null;
          move_in_to?: string | null;
          preferred_wg_types?: Database["public"]["Enums"]["wg_type"][];
          profile_id?: string;
          radius_km?: number;
          stay_months?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "seeker_prefs_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      swipes: {
        Row: {
          created_at: string;
          direction: Database["public"]["Enums"]["swipe_direction"];
          swiper_id: string;
          target_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          direction: Database["public"]["Enums"]["swipe_direction"];
          swiper_id: string;
          target_id: string;
        };
        Update: {
          created_at?: string;
          direction?: Database["public"]["Enums"]["swipe_direction"];
          swiper_id?: string;
          target_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "swipes_swiper_id_fkey";
            columns: ["swiper_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "swipes_target_id_fkey";
            columns: ["target_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_consents: {
        Row: {
          consented_at: string;
          document_kind: Database["public"]["Enums"]["consent_document_kind"];
          document_version: number;
          id: string;
          method: Database["public"]["Enums"]["consent_method"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          consented_at?: string;
          document_kind: Database["public"]["Enums"]["consent_document_kind"];
          document_version: number;
          id?: string;
          method: Database["public"]["Enums"]["consent_method"];
          user_id: string;
        };
        Update: {
          consented_at?: string;
          document_kind?: Database["public"]["Enums"]["consent_document_kind"];
          document_version?: number;
          id?: string;
          method?: Database["public"]["Enums"]["consent_method"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_consents_known_document";
            columns: ["document_kind", "document_version"];
            isOneToOne: false;
            referencedRelation: "legal_documents";
            referencedColumns: ["kind", "version"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      block: { Args: { p_target: string }; Returns: undefined };
      complete_onboarding: {
        Args: { p_role: Database["public"]["Enums"]["user_role"] };
        Returns: undefined;
      };
      get_consent_status: {
        Args: Record<PropertyKey, never>;
        Returns: {
          consented_version: number;
          current_version: number;
          kind: Database["public"]["Enums"]["consent_document_kind"];
          needs_consent: boolean;
        }[];
      };
      get_discovery_feed: {
        Args: { p_cursor?: string; p_limit?: number };
        Returns: {
          age: number;
          bio: string;
          budget_max: number;
          budget_min: number;
          city: string;
          cursor: string;
          display_name: string;
          distance_km: number;
          district: string;
          listings: Json;
          move_in_from: string;
          move_in_to: string;
          photo_paths: string[];
          plz: string;
          profile_id: string;
          role: Database["public"]["Enums"]["user_role"];
          tag_slugs: string[];
        }[];
      };
      get_matches: {
        Args: Record<PropertyKey, never>;
        Returns: {
          age: number;
          bio: string;
          display_name: string;
          match_id: string;
          matched_at: string;
          photo_paths: string[];
          profile_id: string;
          role: Database["public"]["Enums"]["user_role"];
          tag_slugs: string[];
        }[];
      };
      record_consent: {
        Args: {
          p_method?: Database["public"]["Enums"]["consent_method"];
          p_privacy_version: number;
          p_terms_version: number;
        };
        Returns: undefined;
      };
      reorder_listing_photos: {
        Args: { p_listing_id: string; p_photo_ids: string[] };
        Returns: undefined;
      };
      reorder_profile_photos: {
        Args: { p_photo_ids: string[] };
        Returns: undefined;
      };
      report_user: {
        Args: {
          p_details?: string;
          p_reason: Database["public"]["Enums"]["report_reason"];
          p_target: string;
        };
        Returns: string;
      };
      swipe: {
        Args: {
          p_direction: Database["public"]["Enums"]["swipe_direction"];
          p_target: string;
        };
        Returns: {
          match_id: string;
          matched: boolean;
        }[];
      };
      unblock: { Args: { p_target: string }; Returns: undefined };
      unmatch: { Args: { p_match: string }; Returns: undefined };
    };
    Enums: {
      consent_document_kind: "terms" | "privacy" | "age_18_plus";
      consent_method: "signup_checkbox" | "reconsent_checkbox";
      report_reason:
        | "fake_profile"
        | "inappropriate_content"
        | "harassment"
        | "spam"
        | "scam"
        | "underage"
        | "other";
      swipe_direction: "like" | "pass";
      user_role: "seeker" | "host";
      wg_type:
        | "zweck_wg"
        | "studenten_wg"
        | "berufstaetigen_wg"
        | "azubi_wg"
        | "gemischte_wg";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      consent_document_kind: ["terms", "privacy", "age_18_plus"],
      consent_method: ["signup_checkbox", "reconsent_checkbox"],
      report_reason: [
        "fake_profile",
        "inappropriate_content",
        "harassment",
        "spam",
        "scam",
        "underage",
        "other",
      ],
      swipe_direction: ["like", "pass"],
      user_role: ["seeker", "host"],
      wg_type: [
        "zweck_wg",
        "studenten_wg",
        "berufstaetigen_wg",
        "azubi_wg",
        "gemischte_wg",
      ],
    },
  },
} as const;
