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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      bolna_unmatched_webhooks: {
        Row: {
          agent_id: string | null
          execution_id: string
          extracted_data: Json | null
          id: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          execution_id: string
          extracted_data?: Json | null
          id?: string
          received_at?: string
        }
        Update: {
          agent_id?: string | null
          execution_id?: string
          extracted_data?: Json | null
          id?: string
          received_at?: string
        }
        Relationships: []
      }
      crop_aliases: {
        Row: {
          alias: string
          crop_id: string
        }
        ComputedFields: never
        Insert: {
          alias: string
          crop_id: string
        }
        Update: {
          alias?: string
          crop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crop_aliases_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
        ]
      }
      crops: {
        Row: {
          active: boolean
          id: string
          name_en: string
          name_kn: string
          storable: boolean
          storage_loss_pct_per_month: number
          transit_loss_pct: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id: string
          name_en: string
          name_kn: string
          storable: boolean
          storage_loss_pct_per_month?: number
          transit_loss_pct?: number
        }
        Update: {
          active?: boolean
          id?: string
          name_en?: string
          name_kn?: string
          storable?: boolean
          storage_loss_pct_per_month?: number
          transit_loss_pct?: number
        }
        Relationships: []
      }
      farmers: {
        Row: {
          created_at: string
          fpo_id: string | null
          id: string
          phone: string
          village_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fpo_id?: string | null
          id?: string
          phone: string
          village_id?: string | null
        }
        Update: {
          created_at?: string
          fpo_id?: string | null
          id?: string
          phone?: string
          village_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "farmers_fpo_id_fkey"
            columns: ["fpo_id"]
            isOneToOne: false
            referencedRelation: "fpos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farmers_village_id_fkey"
            columns: ["village_id"]
            isOneToOne: false
            referencedRelation: "villages"
            referencedColumns: ["id"]
          },
        ]
      }
      forecasts: {
        Row: {
          computed_at: string
          crop_id: string
          horizon_weeks: number
          iso_week: number
          mandi_id: string
          r10: number
          r50: number
          r90: number
          years_of_data: number
        }
        ComputedFields: never
        Insert: {
          computed_at?: string
          crop_id: string
          horizon_weeks?: number
          iso_week: number
          mandi_id: string
          r10: number
          r50: number
          r90: number
          years_of_data: number
        }
        Update: {
          computed_at?: string
          crop_id?: string
          horizon_weeks?: number
          iso_week?: number
          mandi_id?: string
          r10?: number
          r50?: number
          r90?: number
          years_of_data?: number
        }
        Relationships: [
          {
            foreignKeyName: "forecasts_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forecasts_mandi_id_fkey"
            columns: ["mandi_id"]
            isOneToOne: false
            referencedRelation: "mandis"
            referencedColumns: ["id"]
          },
        ]
      }
      fpos: {
        Row: {
          created_at: string
          district: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          district: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          district?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      loan_leads: {
        Row: {
          bank_name: string | null
          created_at: string
          details_call_id: string | null
          estimated_loan_rs: number | null
          fpo_id: string
          has_kcc: boolean | null
          id: string
          land_tenure: string | null
          notes: string | null
          overdue_loan: boolean | null
          sale_request_id: string
          status: string
          store_months: number | null
          updated_at: string
          warehouse_name: string | null
        }
        ComputedFields: never
        Insert: {
          bank_name?: string | null
          created_at?: string
          details_call_id?: string | null
          estimated_loan_rs?: number | null
          fpo_id: string
          has_kcc?: boolean | null
          id?: string
          land_tenure?: string | null
          notes?: string | null
          overdue_loan?: boolean | null
          sale_request_id: string
          status?: string
          store_months?: number | null
          updated_at?: string
          warehouse_name?: string | null
        }
        Update: {
          bank_name?: string | null
          created_at?: string
          details_call_id?: string | null
          estimated_loan_rs?: number | null
          fpo_id?: string
          has_kcc?: boolean | null
          id?: string
          land_tenure?: string | null
          notes?: string | null
          overdue_loan?: boolean | null
          sale_request_id?: string
          status?: string
          store_months?: number | null
          updated_at?: string
          warehouse_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loan_leads_fpo_id_fkey"
            columns: ["fpo_id"]
            isOneToOne: false
            referencedRelation: "fpos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_leads_sale_request_id_fkey"
            columns: ["sale_request_id"]
            isOneToOne: true
            referencedRelation: "sale_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      mandis: {
        Row: {
          commission_pct: number | null
          district: string
          id: string
          location: unknown
          name: string
        }
        ComputedFields: never
        Insert: {
          commission_pct?: number | null
          district: string
          id?: string
          location: unknown
          name: string
        }
        Update: {
          commission_pct?: number | null
          district?: string
          id?: string
          location?: unknown
          name?: string
        }
        Relationships: []
      }
      missed_calls: {
        Row: {
          call_id: string | null
          created_at: string
          id: string
          phone: string
          status: string
        }
        ComputedFields: never
        Insert: {
          call_id?: string | null
          created_at?: string
          id?: string
          phone: string
          status?: string
        }
        Update: {
          call_id?: string | null
          created_at?: string
          id?: string
          phone?: string
          status?: string
        }
        Relationships: []
      }
      operators: {
        Row: {
          fpo_id: string
          name: string | null
          read_only: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          fpo_id: string
          name?: string | null
          read_only?: boolean
          user_id: string
        }
        Update: {
          fpo_id?: string
          name?: string | null
          read_only?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operators_fpo_id_fkey"
            columns: ["fpo_id"]
            isOneToOne: false
            referencedRelation: "fpos"
            referencedColumns: ["id"]
          },
        ]
      }
      pool_members: {
        Row: {
          bolna_call_id: string | null
          call_status: string | null
          id: string
          pool_id: string
          responded_at: string | null
          response: string
          sale_request_id: string
        }
        ComputedFields: never
        Insert: {
          bolna_call_id?: string | null
          call_status?: string | null
          id?: string
          pool_id: string
          responded_at?: string | null
          response?: string
          sale_request_id: string
        }
        Update: {
          bolna_call_id?: string | null
          call_status?: string | null
          id?: string
          pool_id?: string
          responded_at?: string | null
          response?: string
          sale_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pool_members_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "pools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pool_members_sale_request_id_fkey"
            columns: ["sale_request_id"]
            isOneToOne: false
            referencedRelation: "sale_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      pools: {
        Row: {
          created_at: string
          crop_id: string
          fpo_id: string | null
          id: string
          pickup_date: string | null
          pickup_place: string | null
          sale_week: string
          status: string
          target_mandi_id: string | null
          target_warehouse_id: string | null
          total_qtl: number
          type: string
          vehicle_note: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          crop_id: string
          fpo_id?: string | null
          id?: string
          pickup_date?: string | null
          pickup_place?: string | null
          sale_week: string
          status?: string
          target_mandi_id?: string | null
          target_warehouse_id?: string | null
          total_qtl: number
          type: string
          vehicle_note?: string | null
        }
        Update: {
          created_at?: string
          crop_id?: string
          fpo_id?: string | null
          id?: string
          pickup_date?: string | null
          pickup_place?: string | null
          sale_week?: string
          status?: string
          target_mandi_id?: string | null
          target_warehouse_id?: string | null
          total_qtl?: number
          type?: string
          vehicle_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pools_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pools_fpo_id_fkey"
            columns: ["fpo_id"]
            isOneToOne: false
            referencedRelation: "fpos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pools_target_mandi_id_fkey"
            columns: ["target_mandi_id"]
            isOneToOne: false
            referencedRelation: "mandis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pools_target_warehouse_id_fkey"
            columns: ["target_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      prices: {
        Row: {
          arrivals_tonnes: number | null
          crop_id: string
          mandi_id: string
          max_price: number
          min_price: number
          modal_price: number
          price_date: string
          source: string
        }
        ComputedFields: never
        Insert: {
          arrivals_tonnes?: number | null
          crop_id: string
          mandi_id: string
          max_price: number
          min_price: number
          modal_price: number
          price_date: string
          source?: string
        }
        Update: {
          arrivals_tonnes?: number | null
          crop_id?: string
          mandi_id?: string
          max_price?: number
          min_price?: number
          modal_price?: number
          price_date?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "prices_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prices_mandi_id_fkey"
            columns: ["mandi_id"]
            isOneToOne: false
            referencedRelation: "mandis"
            referencedColumns: ["id"]
          },
        ]
      }
      retail_prices: {
        Row: {
          created_at: string
          crop_id: string
          id: string
          note: string | null
          price_date: string
          price_rs_per_kg: number
          source_url: string
          store: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          crop_id: string
          id?: string
          note?: string | null
          price_date: string
          price_rs_per_kg: number
          source_url: string
          store: string
        }
        Update: {
          created_at?: string
          crop_id?: string
          id?: string
          note?: string | null
          price_date?: string
          price_rs_per_kg?: number
          source_url?: string
          store?: string
        }
        Relationships: [
          {
            foreignKeyName: "retail_prices_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_requests: {
        Row: {
          call_duration_s: number | null
          call_id: string | null
          created_at: string
          crop_id: string
          days_since_harvest: number | null
          debt_rupees: number
          farmer_id: string
          fpo_id: string | null
          id: string
          loan_interest: string | null
          location: unknown
          options: NonNullable<Json>
          pool_interest: boolean | null
          quality: string | null
          quantity_qtl: number
          sale_week: string
          status: string
        }
        ComputedFields: never
        Insert: {
          call_duration_s?: number | null
          call_id?: string | null
          created_at?: string
          crop_id: string
          days_since_harvest?: number | null
          debt_rupees?: number
          farmer_id: string
          fpo_id?: string | null
          id?: string
          loan_interest?: string | null
          location: unknown
          options: NonNullable<Json>
          pool_interest?: boolean | null
          quality?: string | null
          quantity_qtl: number
          sale_week: string
          status?: string
        }
        Update: {
          call_duration_s?: number | null
          call_id?: string | null
          created_at?: string
          crop_id?: string
          days_since_harvest?: number | null
          debt_rupees?: number
          farmer_id?: string
          fpo_id?: string | null
          id?: string
          loan_interest?: string | null
          location?: unknown
          options?: NonNullable<Json>
          pool_interest?: boolean | null
          quality?: string | null
          quantity_qtl?: number
          sale_week?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_requests_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_requests_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_requests_fpo_id_fkey"
            columns: ["fpo_id"]
            isOneToOne: false
            referencedRelation: "fpos"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_log: {
        Row: {
          created_at: string
          delivered_at: string | null
          error: string | null
          farmer_id: string | null
          id: string
          kind: string
          last_checked_at: string | null
          provider_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivered_at?: string | null
          error?: string | null
          farmer_id?: string | null
          id?: string
          kind: string
          last_checked_at?: string | null
          provider_id?: string | null
          status: string
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          error?: string | null
          farmer_id?: string | null
          id?: string
          kind?: string
          last_checked_at?: string | null
          provider_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_log_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
        ]
      }
      villages: {
        Row: {
          district: string
          fpo_id: string | null
          id: string
          location: unknown
          name: string
          name_kn: string | null
          source_id: string
          taluk: string | null
        }
        ComputedFields: never
        Insert: {
          district: string
          fpo_id?: string | null
          id?: string
          location: unknown
          name: string
          name_kn?: string | null
          source_id: string
          taluk?: string | null
        }
        Update: {
          district?: string
          fpo_id?: string | null
          id?: string
          location?: unknown
          name?: string
          name_kn?: string | null
          source_id?: string
          taluk?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "villages_fpo_id_fkey"
            columns: ["fpo_id"]
            isOneToOne: false
            referencedRelation: "fpos"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouses: {
        Row: {
          capacity_qtl: number | null
          charge_per_qtl_month: number | null
          id: string
          location: unknown
          name: string
          wdra_registered: boolean
        }
        ComputedFields: never
        Insert: {
          capacity_qtl?: number | null
          charge_per_qtl_month?: number | null
          id?: string
          location: unknown
          name: string
          wdra_registered?: boolean
        }
        Update: {
          capacity_qtl?: number | null
          charge_per_qtl_month?: number | null
          id?: string
          location?: unknown
          name?: string
          wdra_registered?: boolean
        }
        Relationships: []
      }
      weather_alerts: {
        Row: {
          created_at: string
          created_by: string | null
          district: string
          fpo_id: string
          id: string
          recipients: number
          sent_on: string
          taluk: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          district: string
          fpo_id: string
          id?: string
          recipients?: number
          sent_on: string
          taluk?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          district?: string
          fpo_id?: string
          id?: string
          recipients?: number
          sent_on?: string
          taluk?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "weather_alerts_fpo_id_fkey"
            columns: ["fpo_id"]
            isOneToOne: false
            referencedRelation: "fpos"
            referencedColumns: ["id"]
          },
        ]
      }
      weather_daily: {
        Row: {
          date: string
          district: string
          fetched_at: string
          is_forecast: boolean
          rain_mm: number | null
          source: string
          tmax_c: number | null
          tmin_c: number | null
        }
        ComputedFields: never
        Insert: {
          date: string
          district: string
          fetched_at?: string
          is_forecast?: boolean
          rain_mm?: number | null
          source?: string
          tmax_c?: number | null
          tmin_c?: number | null
        }
        Update: {
          date?: string
          district?: string
          fetched_at?: string
          is_forecast?: boolean
          rain_mm?: number | null
          source?: string
          tmax_c?: number | null
          tmin_c?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      analytics_arrivals_monthly: {
        Row: {
          arrivals_tonnes: number | null
          avg_modal_price: number | null
          crop_id: string | null
          month: string | null
          price_rows: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "prices_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_seasonality: {
        Row: {
          avg_modal_price: number | null
          crop_id: string | null
          first_date: string | null
          iso_week: number | null
          last_date: string | null
          price_index: number | null
          price_rows: number | null
          years: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "prices_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_spread_monthly: {
        Row: {
          avg_mandis: number | null
          avg_spread_pct: number | null
          avg_spread_rs_per_qtl: number | null
          crop_id: string | null
          days: number | null
          month: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "prices_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_volatility_12m: {
        Row: {
          crop_id: string | null
          cv_pct: number | null
          first_date: string | null
          last_date: string | null
          mandi_id: string | null
          mandi_name: string | null
          mean_price: number | null
          price_days: number | null
          stddev_price: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "prices_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prices_mandi_id_fkey"
            columns: ["mandi_id"]
            isOneToOne: false
            referencedRelation: "mandis"
            referencedColumns: ["id"]
          },
        ]
      }
      latest_prices: {
        Row: {
          crop_id: string | null
          crop_name_en: string | null
          crop_name_kn: string | null
          district: string | null
          mandi_id: string | null
          mandi_name: string | null
          modal_price: number | null
          price_date: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "prices_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prices_mandi_id_fkey"
            columns: ["mandi_id"]
            isOneToOne: false
            referencedRelation: "mandis"
            referencedColumns: ["id"]
          },
        ]
      }
      price_swing_12m: {
        Row: {
          crop_id: string | null
          high_price: number | null
          low_price: number | null
          mandi_id: string | null
          median_price: number | null
          price_days: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "prices_crop_id_fkey"
            columns: ["crop_id"]
            isOneToOne: false
            referencedRelation: "crops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prices_mandi_id_fkey"
            columns: ["mandi_id"]
            isOneToOne: false
            referencedRelation: "mandis"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      claim_missed_call: {
        Args: {
          p_cooldown_minutes: number
          p_max_per_phone_per_day: number
          p_max_total_per_day: number
          p_phone: string
        }
        Returns: string
      }
      create_pool_atomic: {
        Args: {
          p_crop_id: string
          p_fpo_id: string
          p_member_ids: string[]
          p_sale_week: string
          p_target_mandi_id: string
          p_target_warehouse_id: string
          p_total_qtl: number
          p_type: string
        }
        Returns: string
      }
      current_fpo: { Args: Record<PropertyKey, never>; Returns: string }
      mandi_prices_near: {
        Args: {
          p_crop_id: string
          p_lat: number
          p_lng: number
          p_max_km?: number
          p_stale_days?: number
        }
        Returns: {
          commission_pct: number
          crop_id: string
          distance_km: number
          district: string
          mandi_id: string
          mandi_name: string
          modal_price: number
          price_age_days: number
          price_date: string
        }[]
      }
      mandi_prices_with_forecast: {
        Args: {
          p_crop_id: string
          p_horizon_weeks: number
          p_iso_week: number
          p_lat: number
          p_lng: number
          p_max_km: number
          p_stale_days: number
        }
        Returns: {
          commission_pct: number
          crop_id: string
          distance_km: number
          district: string
          mandi_id: string
          mandi_name: string
          max_price: number
          min_price: number
          modal_price: number
          price_age_days: number
          price_date: string
          r10: number
          r50: number
          r90: number
          years_of_data: number
        }[]
      }
      open_requests_near: {
        Args: {
          p_crop_id: string
          p_exclude_call_id?: string
          p_lat: number
          p_lng: number
          p_radius_km: number
          p_sale_week: string
        }
        Returns: {
          id: string
          lat: number
          lng: number
          quantity_qtl: number
          sale_week: string
        }[]
      }
      pooling_candidates: {
        Args: Record<PropertyKey, never>
        Returns: {
          crop_id: string
          fpo_id: string
          id: string
          lat: number
          lng: number
          pool_interest: boolean
          quantity_qtl: number
          sale_week: string
        }[]
      }
      pooling_mandi_prices: {
        Args: { p_crop_ids: string[]; p_stale_days?: number }
        Returns: {
          commission_pct: number
          crop_id: string
          lat: number
          lng: number
          mandi_id: string
          mandi_name: string
          modal_price: number
          price_age_days: number
          price_date: string
        }[]
      }
      pooling_warehouses: {
        Args: Record<PropertyKey, never>
        Returns: {
          charge_per_qtl_month: number
          id: string
          lat: number
          lng: number
          name: string
          wdra_registered: boolean
        }[]
      }
      resolve_village: {
        Args: { p_name: string }
        Returns: {
          district: string
          fpo_id: string
          id: string
          lat: number
          lng: number
          name: string
        }[]
      }
      village_candidates: {
        Args: {
          p_district?: string
          p_limit?: number
          p_min_score?: number
          p_name: string
          p_taluk?: string
        }
        Returns: {
          district: string
          fpo_id: string
          id: string
          lat: number
          lng: number
          name: string
          score: number
          source_id: string
          taluk: string
        }[]
      }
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
    Enums: {},
  },
} as const
