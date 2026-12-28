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
      ad_analyses: {
        Row: {
          ad_id: string | null
          advertiser_name: string | null
          created_at: string
          creative_bucket: string | null
          creative_path: string | null
          duration_days: number | null
          id: string
          job_id: string
          last_seen_active_at: string | null
          last_shown_on: string | null
          project_id: string
          report: Json
          source_kind: string
          source_url: string | null
          started_on: string | null
          stopped: boolean | null
          user_id: string
        }
        Insert: {
          ad_id?: string | null
          advertiser_name?: string | null
          created_at?: string
          creative_bucket?: string | null
          creative_path?: string | null
          duration_days?: number | null
          id?: string
          job_id: string
          last_seen_active_at?: string | null
          last_shown_on?: string | null
          project_id: string
          report: Json
          source_kind: string
          source_url?: string | null
          started_on?: string | null
          stopped?: boolean | null
          user_id: string
        }
        Update: {
          ad_id?: string | null
          advertiser_name?: string | null
          created_at?: string
          creative_bucket?: string | null
          creative_path?: string | null
          duration_days?: number | null
          id?: string
          job_id?: string
          last_seen_active_at?: string | null
          last_shown_on?: string | null
          project_id?: string
          report?: Json
          source_kind?: string
          source_url?: string | null
          started_on?: string | null
          stopped?: boolean | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_analyses_ad_id_fkey"
            columns: ["ad_id"]
            isOneToOne: false
            referencedRelation: "ad_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_analyses_ad_id_fkey"
            columns: ["ad_id"]
            isOneToOne: false
            referencedRelation: "ads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_analyses_job_id_project_id_fkey"
            columns: ["job_id", "project_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "project_id"]
          },
          {
            foreignKeyName: "ad_analyses_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "project_overview"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "ad_analyses_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      ad_collection_runs: {
        Row: {
          ads_new: number
          ads_rechecked: number
          ads_sorted: number
          ads_updated: number
          creatives_copied: number
          creatives_failed: number
          error_message: string | null
          finished_at: string | null
          id: string
          keywords_collected: number
          niches_proposed: number
          niches_refreshed: number
          source: string
          started_at: string
          status: string
          trigger: string
        }
        Insert: {
          ads_new?: number
          ads_rechecked?: number
          ads_sorted?: number
          ads_updated?: number
          creatives_copied?: number
          creatives_failed?: number
          error_message?: string | null
          finished_at?: string | null
          id?: string
          keywords_collected?: number
          niches_proposed?: number
          niches_refreshed?: number
          source: string
          started_at?: string
          status?: string
          trigger: string
        }
        Update: {
          ads_new?: number
          ads_rechecked?: number
          ads_sorted?: number
          ads_updated?: number
          creatives_copied?: number
          creatives_failed?: number
          error_message?: string | null
          finished_at?: string | null
          id?: string
          keywords_collected?: number
          niches_proposed?: number
          niches_refreshed?: number
          source?: string
          started_at?: string
          status?: string
          trigger?: string
        }
        Relationships: []
      }
      ad_watch_keywords: {
        Row: {
          active: boolean
          country: string
          created_at: string
          id: string
          keyword: string
          kind: string
          last_collected_at: string | null
          last_error: string | null
          last_result_count: number | null
          last_source: string | null
          market: string | null
          niche_id: string | null
        }
        Insert: {
          active?: boolean
          country: string
          created_at?: string
          id?: string
          keyword: string
          kind?: string
          last_collected_at?: string | null
          last_error?: string | null
          last_result_count?: number | null
          last_source?: string | null
          market?: string | null
          niche_id?: string | null
        }
        Update: {
          active?: boolean
          country?: string
          created_at?: string
          id?: string
          keyword?: string
          kind?: string
          last_collected_at?: string | null
          last_error?: string | null
          last_result_count?: number | null
          last_source?: string | null
          market?: string | null
          niche_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_watch_keywords_niche_id_fkey"
            columns: ["niche_id"]
            isOneToOne: false
            referencedRelation: "niches"
            referencedColumns: ["id"]
          },
        ]
      }
      admins: {
        Row: {
          created_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "admins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ads: {
        Row: {
          advertiser_name: string
          advertiser_ref: string | null
          body: string | null
          classified_at: string | null
          country: string | null
          creatives: Json
          creatives_status: string
          cta_text: string | null
          first_collected_at: string
          id: string
          keywords: string[]
          kind: string | null
          landing_url: string | null
          last_checked_at: string
          last_seen_active_at: string | null
          last_shown_on: string | null
          market: string | null
          media: Database["public"]["Enums"]["ad_media"]
          niche_id: string | null
          platforms: string[]
          price_fcfa: number | null
          product_type: string | null
          relevant: boolean | null
          sort_attempts: number
          source: string
          source_ref: string
          source_url: string | null
          started_on: string | null
          stopped: boolean
          title: string | null
          variants: number | null
        }
        Insert: {
          advertiser_name: string
          advertiser_ref?: string | null
          body?: string | null
          classified_at?: string | null
          country?: string | null
          creatives?: Json
          creatives_status?: string
          cta_text?: string | null
          first_collected_at?: string
          id?: string
          keywords?: string[]
          kind?: string | null
          landing_url?: string | null
          last_checked_at?: string
          last_seen_active_at?: string | null
          last_shown_on?: string | null
          market?: string | null
          media?: Database["public"]["Enums"]["ad_media"]
          niche_id?: string | null
          platforms?: string[]
          price_fcfa?: number | null
          product_type?: string | null
          relevant?: boolean | null
          sort_attempts?: number
          source: string
          source_ref: string
          source_url?: string | null
          started_on?: string | null
          stopped?: boolean
          title?: string | null
          variants?: number | null
        }
        Update: {
          advertiser_name?: string
          advertiser_ref?: string | null
          body?: string | null
          classified_at?: string | null
          country?: string | null
          creatives?: Json
          creatives_status?: string
          cta_text?: string | null
          first_collected_at?: string
          id?: string
          keywords?: string[]
          kind?: string | null
          landing_url?: string | null
          last_checked_at?: string
          last_seen_active_at?: string | null
          last_shown_on?: string | null
          market?: string | null
          media?: Database["public"]["Enums"]["ad_media"]
          niche_id?: string | null
          platforms?: string[]
          price_fcfa?: number | null
          product_type?: string | null
          relevant?: boolean | null
          sort_attempts?: number
          source?: string
          source_ref?: string
          source_url?: string | null
          started_on?: string | null
          stopped?: boolean
          title?: string | null
          variants?: number | null
        }
        Relationships: []
      }
      assets: {
        Row: {
          content: Json | null
          created_at: string
          id: string
          job_id: string | null
          kind: Database["public"]["Enums"]["asset_kind"]
          mime_type: string | null
          project_id: string
          size_bytes: number | null
          status: Database["public"]["Enums"]["asset_status"]
          storage_path: string | null
          title: string | null
          user_id: string
        }
        Insert: {
          content?: Json | null
          created_at?: string
          id?: string
          job_id?: string | null
          kind: Database["public"]["Enums"]["asset_kind"]
          mime_type?: string | null
          project_id: string
          size_bytes?: number | null
          status?: Database["public"]["Enums"]["asset_status"]
          storage_path?: string | null
          title?: string | null
          user_id: string
        }
        Update: {
          content?: Json | null
          created_at?: string
          id?: string
          job_id?: string | null
          kind?: Database["public"]["Enums"]["asset_kind"]
          mime_type?: string | null
          project_id?: string
          size_bytes?: number | null
          status?: Database["public"]["Enums"]["asset_status"]
          storage_path?: string | null
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_job_id_project_id_fkey"
            columns: ["job_id", "project_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "project_id"]
          },
          {
            foreignKeyName: "assets_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "project_overview"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "assets_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          details: Json
          entity_id: string | null
          entity_type: string
          id: number
          occurred_at: string
          user_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          details?: Json
          entity_id?: string | null
          entity_type: string
          id?: never
          occurred_at?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          details?: Json
          entity_id?: string | null
          entity_type?: string
          id?: never
          occurred_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      copy_texts: {
        Row: {
          angle: Database["public"]["Enums"]["copy_angle"] | null
          content: string
          created_at: string
          id: string
          job_id: string | null
          project_id: string
          title: string
          type: Database["public"]["Enums"]["copy_type"]
          updated_at: string
          user_id: string
        }
        Insert: {
          angle?: Database["public"]["Enums"]["copy_angle"] | null
          content: string
          created_at?: string
          id?: string
          job_id?: string | null
          project_id: string
          title: string
          type: Database["public"]["Enums"]["copy_type"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          angle?: Database["public"]["Enums"]["copy_angle"] | null
          content?: string
          created_at?: string
          id?: string
          job_id?: string | null
          project_id?: string
          title?: string
          type?: Database["public"]["Enums"]["copy_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "copy_texts_job_id_project_id_fkey"
            columns: ["job_id", "project_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "project_id"]
          },
          {
            foreignKeyName: "copy_texts_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "project_overview"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "copy_texts_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      credit_transactions: {
        Row: {
          amount: number
          created_at: string
          id: number
          idempotency_key: string | null
          job_id: string | null
          kind: Database["public"]["Enums"]["credit_transaction_kind"]
          payment_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: never
          idempotency_key?: string | null
          job_id?: string | null
          kind: Database["public"]["Enums"]["credit_transaction_kind"]
          payment_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: never
          idempotency_key?: string | null
          job_id?: string | null
          kind?: Database["public"]["Enums"]["credit_transaction_kind"]
          payment_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_payment_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "credit_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ebook_chapters: {
        Row: {
          brief: string | null
          content: string | null
          created_at: string
          ebook_id: string
          id: string
          position: number
          status: Database["public"]["Enums"]["ebook_chapter_status"]
          summary: string | null
          title: string
          updated_at: string
          user_id: string
          word_count: number
        }
        Insert: {
          brief?: string | null
          content?: string | null
          created_at?: string
          ebook_id: string
          id?: string
          position: number
          status?: Database["public"]["Enums"]["ebook_chapter_status"]
          summary?: string | null
          title: string
          updated_at?: string
          user_id?: string
          word_count?: number
        }
        Update: {
          brief?: string | null
          content?: string | null
          created_at?: string
          ebook_id?: string
          id?: string
          position?: number
          status?: Database["public"]["Enums"]["ebook_chapter_status"]
          summary?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          word_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "ebook_chapters_ebook_id_user_id_fkey"
            columns: ["ebook_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ebooks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      ebooks: {
        Row: {
          author_name: string | null
          bible: Json | null
          coherence_notes: string | null
          cover_path: string | null
          created_at: string
          export_template: string
          id: string
          instructions: string | null
          length: Database["public"]["Enums"]["ebook_length"] | null
          project_id: string
          step: number
          subject: string | null
          subtitle: string | null
          summary: string | null
          template: Database["public"]["Enums"]["ebook_template"] | null
          title: string | null
          title_proposals: Json
          tone: string | null
          updated_at: string
          user_id: string
          written_at: string | null
        }
        Insert: {
          author_name?: string | null
          bible?: Json | null
          coherence_notes?: string | null
          cover_path?: string | null
          created_at?: string
          export_template?: string
          id?: string
          instructions?: string | null
          length?: Database["public"]["Enums"]["ebook_length"] | null
          project_id: string
          step?: number
          subject?: string | null
          subtitle?: string | null
          summary?: string | null
          template?: Database["public"]["Enums"]["ebook_template"] | null
          title?: string | null
          title_proposals?: Json
          tone?: string | null
          updated_at?: string
          user_id?: string
          written_at?: string | null
        }
        Update: {
          author_name?: string | null
          bible?: Json | null
          coherence_notes?: string | null
          cover_path?: string | null
          created_at?: string
          export_template?: string
          id?: string
          instructions?: string | null
          length?: Database["public"]["Enums"]["ebook_length"] | null
          project_id?: string
          step?: number
          subject?: string | null
          subtitle?: string | null
          summary?: string | null
          template?: Database["public"]["Enums"]["ebook_template"] | null
          title?: string | null
          title_proposals?: Json
          tone?: string | null
          updated_at?: string
          user_id?: string
          written_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ebooks_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "project_overview"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "ebooks_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      email_outbox: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          data: Json
          dedupe_key: string | null
          id: number
          last_error: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["email_status"]
          template: string
          to_email: string
          user_id: string | null
        }
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          data?: Json
          dedupe_key?: string | null
          id?: never
          last_error?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["email_status"]
          template: string
          to_email: string
          user_id?: string | null
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          data?: Json
          dedupe_key?: string | null
          id?: never
          last_error?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["email_status"]
          template?: string
          to_email?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_outbox_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "email_outbox_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          attempts: number
          continuation: boolean
          created_at: string
          credits_reserved: number
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          heartbeat_at: string | null
          id: string
          input: Json
          kind: string
          max_attempts: number
          output: Json | null
          progress: number
          project_id: string
          run_after: string
          started_at: string | null
          status: Database["public"]["Enums"]["job_status"]
          step: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          attempts?: number
          continuation?: boolean
          created_at?: string
          credits_reserved: number
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          heartbeat_at?: string | null
          id?: string
          input?: Json
          kind: string
          max_attempts?: number
          output?: Json | null
          progress?: number
          project_id: string
          run_after?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          step?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          continuation?: boolean
          created_at?: string
          credits_reserved?: number
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          heartbeat_at?: string | null
          id?: string
          input?: Json
          kind?: string
          max_attempts?: number
          output?: Json | null
          progress?: number
          project_id?: string
          run_after?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          step?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "project_overview"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "jobs_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      market_watch_config: {
        Row: {
          collect_every_hours: number
          current_source: string | null
          enabled: boolean
          id: boolean
          lease_until: string | null
          long_running_days: number
          max_ads_per_keyword: number
          max_pages_per_keyword: number
          recheck_after_hours: number
          recheck_batch: number
          run_requested_at: string | null
          source_paused_until: string | null
          sort_paused_until: string | null
          trends_every_hours: number
          updated_at: string
          video_max_mb: number
        }
        Insert: {
          collect_every_hours?: number
          current_source?: string | null
          enabled?: boolean
          id?: boolean
          lease_until?: string | null
          long_running_days?: number
          max_ads_per_keyword?: number
          max_pages_per_keyword?: number
          recheck_after_hours?: number
          recheck_batch?: number
          run_requested_at?: string | null
          source_paused_until?: string | null
          sort_paused_until?: string | null
          trends_every_hours?: number
          updated_at?: string
          video_max_mb?: number
        }
        Update: {
          collect_every_hours?: number
          current_source?: string | null
          enabled?: boolean
          id?: boolean
          lease_until?: string | null
          long_running_days?: number
          max_ads_per_keyword?: number
          max_pages_per_keyword?: number
          recheck_after_hours?: number
          recheck_batch?: number
          run_requested_at?: string | null
          source_paused_until?: string | null
          sort_paused_until?: string | null
          trends_every_hours?: number
          updated_at?: string
          video_max_mb?: number
        }
        Relationships: []
      }
      niches: {
        Row: {
          ads_signal: Json | null
          angle: string | null
          audience: string | null
          created_at: string
          description: string | null
          dismissed_at: string | null
          id: string
          keywords: string[]
          language: string
          market: string
          market_group: string | null
          missing_sources: string[]
          name: string
          price_max_fcfa: number | null
          price_min_fcfa: number | null
          promise: string | null
          published: boolean
          score: number | null
          score_reasons: Json
          scored_at: string | null
          trends_checked_at: string | null
          trends_signal: Json | null
          updated_at: string
          watch_signal: Json | null
        }
        Insert: {
          ads_signal?: Json | null
          angle?: string | null
          audience?: string | null
          created_at?: string
          description?: string | null
          dismissed_at?: string | null
          id?: string
          keywords: string[]
          language?: string
          market: string
          market_group?: string | null
          missing_sources?: string[]
          name: string
          price_max_fcfa?: number | null
          price_min_fcfa?: number | null
          promise?: string | null
          published?: boolean
          score?: number | null
          score_reasons?: Json
          scored_at?: string | null
          trends_checked_at?: string | null
          trends_signal?: Json | null
          updated_at?: string
          watch_signal?: Json | null
        }
        Update: {
          ads_signal?: Json | null
          angle?: string | null
          audience?: string | null
          created_at?: string
          description?: string | null
          dismissed_at?: string | null
          id?: string
          keywords?: string[]
          language?: string
          market?: string
          market_group?: string | null
          missing_sources?: string[]
          name?: string
          price_max_fcfa?: number | null
          price_min_fcfa?: number | null
          promise?: string | null
          published?: boolean
          score?: number | null
          score_reasons?: Json
          scored_at?: string | null
          trends_checked_at?: string | null
          trends_signal?: Json | null
          updated_at?: string
          watch_signal?: Json | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: number
          kind: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: never
          kind: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: never
          kind?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          event: string | null
          id: number
          outcome: string
          provider: string
          received_at: string
          verified: boolean
        }
        Insert: {
          event?: string | null
          id?: never
          outcome: string
          provider: string
          received_at?: string
          verified: boolean
        }
        Update: {
          event?: string | null
          id?: never
          outcome?: string
          provider?: string
          received_at?: string
          verified?: boolean
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_fcfa: number
          checkout_url: string | null
          created_at: string
          credits: number
          currency: string
          failure_reason: string | null
          grants_access: boolean
          id: string
          idempotency_key: string
          label: string
          offer: string
          paid_at: string | null
          provider: string
          provider_session: string | null
          provider_transaction: string | null
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_fcfa: number
          checkout_url?: string | null
          created_at?: string
          credits: number
          currency: string
          failure_reason?: string | null
          grants_access: boolean
          id?: string
          idempotency_key: string
          label: string
          offer: string
          paid_at?: string | null
          provider: string
          provider_session?: string | null
          provider_transaction?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_fcfa?: number
          checkout_url?: string | null
          created_at?: string
          credits?: number
          currency?: string
          failure_reason?: string | null
          grants_access?: boolean
          id?: string
          idempotency_key?: string
          label?: string
          offer?: string
          paid_at?: string | null
          provider?: string
          provider_session?: string | null
          provider_transaction?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          blocked_at: string | null
          blocked_reason: string | null
          created_at: string
          display_name: string | null
          has_access: boolean
          id: string
          updated_at: string
        }
        Insert: {
          blocked_at?: string | null
          blocked_reason?: string | null
          created_at?: string
          display_name?: string | null
          has_access?: boolean
          id: string
          updated_at?: string
        }
        Update: {
          blocked_at?: string | null
          blocked_reason?: string | null
          created_at?: string
          display_name?: string | null
          has_access?: boolean
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          angle: string | null
          audience: string | null
          benefits: string[]
          call_to_action: string | null
          cover_path: string | null
          created_at: string
          deleted_at: string | null
          guarantee: string | null
          id: string
          language: string
          name: string
          niche: string | null
          niche_id: string | null
          planned_price_fcfa: number | null
          promise: string | null
          status: Database["public"]["Enums"]["project_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          angle?: string | null
          audience?: string | null
          benefits?: string[]
          call_to_action?: string | null
          cover_path?: string | null
          created_at?: string
          deleted_at?: string | null
          guarantee?: string | null
          id?: string
          language?: string
          name: string
          niche?: string | null
          niche_id?: string | null
          planned_price_fcfa?: number | null
          promise?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          angle?: string | null
          audience?: string | null
          benefits?: string[]
          call_to_action?: string | null
          cover_path?: string | null
          created_at?: string
          deleted_at?: string | null
          guarantee?: string | null
          id?: string
          language?: string
          name?: string
          niche?: string | null
          niche_id?: string | null
          planned_price_fcfa?: number | null
          promise?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_niche_id_fkey"
            columns: ["niche_id"]
            isOneToOne: false
            referencedRelation: "niches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "projects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          is_public: boolean
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          is_public?: boolean
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          is_public?: boolean
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          from_staff: boolean
          id: number
          ticket_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          from_staff: boolean
          id?: never
          ticket_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          from_staff?: boolean
          id?: never
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "support_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          created_at: string
          id: string
          last_message_at: string
          status: Database["public"]["Enums"]["ticket_status"]
          subject: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string
          status?: Database["public"]["Enums"]["ticket_status"]
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string
          status?: Database["public"]["Enums"]["ticket_status"]
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "support_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      video_avatars: {
        Row: {
          created_at: string
          id: string
          job_id: string | null
          name: string
          photo_path: string
          ref: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          job_id?: string | null
          name: string
          photo_path: string
          ref: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string | null
          name?: string
          photo_path?: string
          ref?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_avatars_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_avatars_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "video_avatars_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      video_scripts: {
        Row: {
          created_at: string
          id: string
          job_id: string | null
          project_id: string
          scenes: Json
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          job_id?: string | null
          project_id: string
          scenes: Json
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string | null
          project_id?: string
          scenes?: Json
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_scripts_job_id_project_id_fkey"
            columns: ["job_id", "project_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "project_id"]
          },
          {
            foreignKeyName: "video_scripts_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "project_overview"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "video_scripts_project_id_user_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      voice_clones: {
        Row: {
          created_at: string
          id: string
          job_id: string | null
          name: string
          ref: string
          sample_path: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          job_id?: string | null
          name: string
          ref: string
          sample_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string | null
          name?: string
          ref?: string
          sample_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_clones_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_clones_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "voice_clones_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      ad_overview: {
        Row: {
          advertiser_name: string | null
          advertiser_ref: string | null
          body: string | null
          classified_at: string | null
          country: string | null
          creatives: Json | null
          creatives_status: string | null
          cta_text: string | null
          duration_days: number | null
          first_collected_at: string | null
          id: string | null
          keywords: string[] | null
          kind: string | null
          landing_url: string | null
          last_checked_at: string | null
          last_seen_active_at: string | null
          last_shown_on: string | null
          market: string | null
          media: Database["public"]["Enums"]["ad_media"] | null
          niche_id: string | null
          platforms: string[] | null
          price_fcfa: number | null
          product_type: string | null
          relevant: boolean | null
          sort_attempts: number | null
          source: string | null
          source_ref: string | null
          source_url: string | null
          started_on: string | null
          stopped: boolean | null
          title: string | null
          variants: number | null
        }
        Insert: {
          advertiser_name?: string | null
          advertiser_ref?: string | null
          body?: string | null
          classified_at?: string | null
          country?: string | null
          creatives?: Json | null
          creatives_status?: string | null
          cta_text?: string | null
          duration_days?: never
          first_collected_at?: string | null
          id?: string | null
          keywords?: string[] | null
          kind?: string | null
          landing_url?: string | null
          last_checked_at?: string | null
          last_seen_active_at?: string | null
          last_shown_on?: string | null
          market?: string | null
          media?: Database["public"]["Enums"]["ad_media"] | null
          niche_id?: string | null
          platforms?: string[] | null
          price_fcfa?: number | null
          product_type?: string | null
          relevant?: boolean | null
          sort_attempts?: number | null
          source?: string | null
          source_ref?: string | null
          source_url?: string | null
          started_on?: string | null
          stopped?: boolean | null
          title?: string | null
          variants?: number | null
        }
        Update: {
          advertiser_name?: string | null
          advertiser_ref?: string | null
          body?: string | null
          classified_at?: string | null
          country?: string | null
          creatives?: Json | null
          creatives_status?: string | null
          cta_text?: string | null
          duration_days?: never
          first_collected_at?: string | null
          id?: string | null
          keywords?: string[] | null
          kind?: string | null
          landing_url?: string | null
          last_checked_at?: string | null
          last_seen_active_at?: string | null
          last_shown_on?: string | null
          market?: string | null
          media?: Database["public"]["Enums"]["ad_media"] | null
          niche_id?: string | null
          platforms?: string[] | null
          price_fcfa?: number | null
          product_type?: string | null
          relevant?: boolean | null
          sort_attempts?: number | null
          source?: string | null
          source_ref?: string | null
          source_url?: string | null
          started_on?: string | null
          stopped?: boolean | null
          title?: string | null
          variants?: number | null
        }
        Relationships: []
      }
      credit_balances: {
        Row: {
          available: number | null
          reserved: number | null
          user_id: string | null
        }
        Relationships: []
      }
      credit_history: {
        Row: {
          amount: number | null
          balance_after: number | null
          created_at: string | null
          id: number | null
          job_id: string | null
          job_kind: string | null
          kind: Database["public"]["Enums"]["credit_transaction_kind"] | null
          payment_label: string | null
          project_id: string | null
          project_name: string | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "credit_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_overview: {
        Row: {
          active_jobs: number | null
          angle: string | null
          audience: string | null
          benefits: string[] | null
          call_to_action: string | null
          cover_path: string | null
          created_at: string | null
          done_jobs_by_kind: Json | null
          guarantee: string | null
          id: string | null
          language: string | null
          name: string | null
          niche: string | null
          planned_price_fcfa: number | null
          promise: string | null
          status: Database["public"]["Enums"]["project_status"] | null
          updated_at: string | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "credit_balances"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "projects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_adjust_credits: {
        Args: {
          p_amount: number
          p_idempotency_key: string
          p_reason: string
          p_user_id: string
        }
        Returns: number
      }
      admin_list_users: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string }
        Returns: {
          available: number
          blocked_at: string
          blocked_reason: string
          created_at: string
          display_name: string
          email: string
          has_access: boolean
          id: string
          is_admin: boolean
          last_sign_in_at: string
          total: number
        }[]
      }
      admin_monitoring: { Args: never; Returns: Json }
      admin_provider_settings: { Args: never; Returns: Json }
      admin_reply_ticket: {
        Args: { p_body: string; p_ticket_id: string }
        Returns: undefined
      }
      admin_set_access: {
        Args: { p_has_access: boolean; p_reason: string; p_user_id: string }
        Returns: undefined
      }
      admin_set_blocked: {
        Args: { p_blocked: boolean; p_reason: string; p_user_id: string }
        Returns: undefined
      }
      admin_watch_keyword_stats: {
        Args: never
        Returns: {
          ads: number
          keyword: string
          kept: number
        }[]
      }
      admin_update_setting: {
        Args: { p_key: string; p_value: Json }
        Returns: Json
      }
      attach_payment_session: {
        Args: {
          p_checkout_url: string
          p_payment_id: string
          p_session: string
        }
        Returns: undefined
      }
      begin_job_asset: {
        Args: {
          p_attempt: number
          p_content?: Json
          p_job_id: string
          p_kind: Database["public"]["Enums"]["asset_kind"]
          p_storage_path: string
          p_title: string
        }
        Returns: {
          content: Json | null
          created_at: string
          id: string
          job_id: string | null
          kind: Database["public"]["Enums"]["asset_kind"]
          mime_type: string | null
          project_id: string
          size_bytes: number | null
          status: Database["public"]["Enums"]["asset_status"]
          storage_path: string | null
          title: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "assets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_emails: {
        Args: { p_limit: number }
        Returns: {
          attempts: number
          claimed_at: string | null
          created_at: string
          data: Json
          dedupe_key: string | null
          id: number
          last_error: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["email_status"]
          template: string
          to_email: string
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "email_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_jobs: {
        Args: { p_limit: number; p_worker?: string }
        Returns: {
          attempts: number
          continuation: boolean
          created_at: string
          credits_reserved: number
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          heartbeat_at: string | null
          id: string
          input: Json
          kind: string
          max_attempts: number
          output: Json | null
          progress: number
          project_id: string
          run_after: string
          started_at: string | null
          status: Database["public"]["Enums"]["job_status"]
          step: string | null
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_market_watch: { Args: { p_seconds: number }; Returns: boolean }
      close_payment: {
        Args: {
          p_payment_id: string
          p_reason: string
          p_status: Database["public"]["Enums"]["payment_status"]
        }
        Returns: undefined
      }
      close_ticket: { Args: { p_ticket_id: string }; Returns: undefined }
      complete_job: {
        Args: {
          p_assets?: Json
          p_attempt: number
          p_job_id: string
          p_output: Json
        }
        Returns: {
          attempts: number
          continuation: boolean
          created_at: string
          credits_reserved: number
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          heartbeat_at: string | null
          id: string
          input: Json
          kind: string
          max_attempts: number
          output: Json | null
          progress: number
          project_id: string
          run_after: string
          started_at: string | null
          status: Database["public"]["Enums"]["job_status"]
          step: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_payment: {
        Args: {
          p_amount_fcfa: number
          p_currency: string
          p_payment_id: string
          p_transaction: string
        }
        Returns: {
          amount_fcfa: number
          checkout_url: string | null
          created_at: string
          credits: number
          currency: string
          failure_reason: string | null
          grants_access: boolean
          id: string
          idempotency_key: string
          label: string
          offer: string
          paid_at: string | null
          provider: string
          provider_session: string | null
          provider_transaction: string | null
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_job: {
        Args: {
          p_input?: Json
          p_kind: string
          p_project_id: string
          p_user_id: string
        }
        Returns: {
          attempts: number
          continuation: boolean
          created_at: string
          credits_reserved: number
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          heartbeat_at: string | null
          id: string
          input: Json
          kind: string
          max_attempts: number
          output: Json | null
          progress: number
          project_id: string
          run_after: string
          started_at: string | null
          status: Database["public"]["Enums"]["job_status"]
          step: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_ad_source: { Args: never; Returns: string }
      fail_job: {
        Args: {
          p_attempt: number
          p_error_code: string
          p_error_message: string
          p_job_id: string
          p_retryable: boolean
        }
        Returns: {
          attempts: number
          continuation: boolean
          created_at: string
          credits_reserved: number
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          heartbeat_at: string | null
          id: string
          input: Json
          kind: string
          max_attempts: number
          output: Json | null
          progress: number
          project_id: string
          run_after: string
          started_at: string | null
          status: Database["public"]["Enums"]["job_status"]
          step: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finish_email: {
        Args: { p_error?: string; p_id: number; p_sent: boolean }
        Returns: undefined
      }
      grant_credits: {
        Args: {
          p_actor_id?: string
          p_amount: number
          p_reason: string
          p_user_id: string
        }
        Returns: number
      }
      has_access: { Args: never; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      kick_job_runner: { Args: never; Returns: undefined }
      kick_market_watch: { Args: never; Returns: undefined }
      mark_notifications_read: { Args: { p_ids?: number[] }; Returns: number }
      motion_renderer: {
        Args: never
        Returns: {
          secret: string
          url: string
        }[]
      }
      open_ticket: {
        Args: { p_body: string; p_subject: string }
        Returns: string
      }
      recover_stale_jobs: {
        Args: { p_error_code: string; p_error_message: string }
        Returns: number
      }
      release_market_watch: {
        Args: { p_all_done: boolean }
        Returns: undefined
      }
      reorder_ebook_chapters: {
        Args: { p_chapter_ids: string[]; p_ebook_id: string }
        Returns: undefined
      }
      reply_ticket: {
        Args: { p_body: string; p_ticket_id: string }
        Returns: undefined
      }
      request_market_watch: { Args: never; Returns: undefined }
      set_job_asset_content: {
        Args: { p_attempt: number; p_content: Json; p_job_id: string }
        Returns: {
          content: Json | null
          created_at: string
          id: string
          job_id: string | null
          kind: Database["public"]["Enums"]["asset_kind"]
          mime_type: string | null
          project_id: string
          size_bytes: number | null
          status: Database["public"]["Enums"]["asset_status"]
          storage_path: string | null
          title: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "assets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_job_progress: {
        Args: {
          p_attempt: number
          p_job_id: string
          p_progress: number
          p_step: string
        }
        Returns: undefined
      }
      start_payment: {
        Args: {
          p_idempotency_key: string
          p_offer: string
          p_provider: string
          p_user_id: string
        }
        Returns: {
          created: boolean
          payment: Database["public"]["Tables"]["payments"]["Row"]
        }[]
      }
      verify_job_runner_secret: { Args: { p_secret: string }; Returns: boolean }
      yield_job: {
        Args: { p_attempt: number; p_delay_seconds?: number; p_job_id: string }
        Returns: {
          attempts: number
          continuation: boolean
          created_at: string
          credits_reserved: number
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          heartbeat_at: string | null
          id: string
          input: Json
          kind: string
          max_attempts: number
          output: Json | null
          progress: number
          project_id: string
          run_after: string
          started_at: string | null
          status: Database["public"]["Enums"]["job_status"]
          step: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      ad_media: "image" | "video" | "carousel" | "text"
      asset_kind: "document" | "image" | "video" | "audio" | "text"
      asset_status: "pending" | "ready" | "failed"
      copy_angle: "emotional" | "numbers" | "testimonial" | "urgency"
      copy_type:
        | "hooks"
        | "facebook_short"
        | "facebook_long"
        | "sales_page"
        | "email_sequence"
        | "product_description"
        | "social_captions"
        | "free"
      credit_transaction_kind:
        | "grant"
        | "reservation"
        | "release"
        | "debit"
        | "purchase"
        | "adjustment"
      ebook_chapter_status: "pending" | "writing" | "written"
      ebook_length: "short" | "standard" | "complete"
      ebook_template:
        | "method_guide"
        | "step_by_step"
        | "recipes"
        | "business_money"
        | "free"
      email_status: "pending" | "sending" | "sent" | "failed"
      job_status: "queued" | "running" | "done" | "failed"
      payment_status: "pending" | "paid" | "failed" | "cancelled"
      project_status: "draft" | "in_progress" | "launched" | "archived"
      ticket_status: "open" | "answered" | "closed"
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
      ad_media: ["image", "video", "carousel", "text"],
      asset_kind: ["document", "image", "video", "audio", "text"],
      asset_status: ["pending", "ready", "failed"],
      copy_angle: ["emotional", "numbers", "testimonial", "urgency"],
      copy_type: [
        "hooks",
        "facebook_short",
        "facebook_long",
        "sales_page",
        "email_sequence",
        "product_description",
        "social_captions",
        "free",
      ],
      credit_transaction_kind: [
        "grant",
        "reservation",
        "release",
        "debit",
        "purchase",
        "adjustment",
      ],
      ebook_chapter_status: ["pending", "writing", "written"],
      ebook_length: ["short", "standard", "complete"],
      ebook_template: [
        "method_guide",
        "step_by_step",
        "recipes",
        "business_money",
        "free",
      ],
      email_status: ["pending", "sending", "sent", "failed"],
      job_status: ["queued", "running", "done", "failed"],
      payment_status: ["pending", "paid", "failed", "cancelled"],
      project_status: ["draft", "in_progress", "launched", "archived"],
      ticket_status: ["open", "answered", "closed"],
    },
  },
} as const
