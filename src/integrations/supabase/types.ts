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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      brew_data_snapshots: {
        Row: {
          actual_temp: number | null
          auto_target_temp: number | null
          brew_id: string
          controller_temp: number | null
          cooling_enabled: boolean | null
          created_at: string
          duty_pct: number | null
          id: string
          pill_temp: number | null
          profile_target_temp: number | null
          recorded_at: string
          sg: number | null
          sg_k: number | null
          sg_raw: number | null
        }
        ComputedFields: never
        Insert: {
          actual_temp?: number | null
          auto_target_temp?: number | null
          brew_id: string
          controller_temp?: number | null
          cooling_enabled?: boolean | null
          created_at?: string
          duty_pct?: number | null
          id?: string
          pill_temp?: number | null
          profile_target_temp?: number | null
          recorded_at: string
          sg?: number | null
          sg_k?: number | null
          sg_raw?: number | null
        }
        Update: {
          actual_temp?: number | null
          auto_target_temp?: number | null
          brew_id?: string
          controller_temp?: number | null
          cooling_enabled?: boolean | null
          created_at?: string
          duty_pct?: number | null
          id?: string
          pill_temp?: number | null
          profile_target_temp?: number | null
          recorded_at?: string
          sg?: number | null
          sg_k?: number | null
          sg_raw?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "brew_data_snapshots_brew_id_fkey"
            columns: ["brew_id"]
            isOneToOne: false
            referencedRelation: "brew_readings"
            referencedColumns: ["id"]
          },
        ]
      }
      brew_day_session: {
        Row: {
          active: boolean
          id: number
          items: NonNullable<Json>
          label_background_url: string | null
          label_url: string | null
          next_step_items: number | null
          next_step_minutes: number | null
          next_step_title: string | null
          recipe_name: string | null
          step_count: number | null
          step_id: string | null
          step_index: number | null
          step_kind: string | null
          step_started_at: string | null
          step_title: string | null
          target_temp_c: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id?: number
          items?: NonNullable<Json>
          label_background_url?: string | null
          label_url?: string | null
          next_step_items?: number | null
          next_step_minutes?: number | null
          next_step_title?: string | null
          recipe_name?: string | null
          step_count?: number | null
          step_id?: string | null
          step_index?: number | null
          step_kind?: string | null
          step_started_at?: string | null
          step_title?: string | null
          target_temp_c?: number | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          id?: number
          items?: NonNullable<Json>
          label_background_url?: string | null
          label_url?: string | null
          next_step_items?: number | null
          next_step_minutes?: number | null
          next_step_title?: string | null
          recipe_name?: string | null
          step_count?: number | null
          step_id?: string | null
          step_index?: number | null
          step_kind?: string | null
          step_started_at?: string | null
          step_title?: string | null
          target_temp_c?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      brew_events: {
        Row: {
          brew_id: string
          created_at: string
          event_date: string
          event_type: string
          id: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brew_id: string
          created_at?: string
          event_date: string
          event_type: string
          id?: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          brew_id?: string
          created_at?: string
          event_date?: string
          event_type?: string
          id?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brew_events_brew_id_fkey"
            columns: ["brew_id"]
            isOneToOne: false
            referencedRelation: "brew_readings"
            referencedColumns: ["id"]
          },
        ]
      }
      brew_fermentation_metrics: {
        Row: {
          activity_score: number | null
          brew_id: string
          created_at: string
          eta_to_fg_hours: number | null
          fermentation_phase: string
          id: string
          peak_delta: number
          peak_sg_rate_per_hour: number
          predicted_sg_curve: Json | null
          ready_to_crash: boolean
          ready_to_crash_at: string | null
          sg_rate_per_hour: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_score?: number | null
          brew_id: string
          created_at?: string
          eta_to_fg_hours?: number | null
          fermentation_phase?: string
          id?: string
          peak_delta?: number
          peak_sg_rate_per_hour?: number
          predicted_sg_curve?: Json | null
          ready_to_crash?: boolean
          ready_to_crash_at?: string | null
          sg_rate_per_hour?: number
          updated_at?: string
        }
        Update: {
          activity_score?: number | null
          brew_id?: string
          created_at?: string
          eta_to_fg_hours?: number | null
          fermentation_phase?: string
          id?: string
          peak_delta?: number
          peak_sg_rate_per_hour?: number
          predicted_sg_curve?: Json | null
          ready_to_crash?: boolean
          ready_to_crash_at?: string | null
          sg_rate_per_hour?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brew_fermentation_metrics_brew_id_fkey"
            columns: ["brew_id"]
            isOneToOne: false
            referencedRelation: "brew_readings"
            referencedColumns: ["id"]
          },
        ]
      }
      brew_readings: {
        Row: {
          abv: number
          attenuation: number
          batch_id: string
          batch_number: string
          battery: number | null
          coldcrash_acknowledged: boolean
          created_at: string
          current_sg: number
          current_temp: number
          description: string | null
          fermentation_end: string | null
          fermentation_start: string | null
          final_gravity: number
          id: string
          label_image_url: string | null
          last_update: string | null
          linked_controller_id: string | null
          linked_pill_id: string | null
          name: string
          original_gravity: number
          pi_pending_at: string | null
          pill_compensation: boolean
          profile_ask_at: string | null
          recipe: Json | null
          sg_history_at: string | null
          share_id: string | null
          status: string
          style: string
          updated_at: string
          volume_l: number | null
        }
        ComputedFields: never
        Insert: {
          abv: number
          attenuation: number
          batch_id: string
          batch_number: string
          battery?: number | null
          coldcrash_acknowledged?: boolean
          created_at?: string
          current_sg: number
          current_temp: number
          description?: string | null
          fermentation_end?: string | null
          fermentation_start?: string | null
          final_gravity: number
          id?: string
          label_image_url?: string | null
          last_update?: string | null
          linked_controller_id?: string | null
          linked_pill_id?: string | null
          name: string
          original_gravity: number
          pi_pending_at?: string | null
          pill_compensation?: boolean
          profile_ask_at?: string | null
          recipe?: Json | null
          sg_history_at?: string | null
          share_id?: string | null
          status: string
          style: string
          updated_at?: string
          volume_l?: number | null
        }
        Update: {
          abv?: number
          attenuation?: number
          batch_id?: string
          batch_number?: string
          battery?: number | null
          coldcrash_acknowledged?: boolean
          created_at?: string
          current_sg?: number
          current_temp?: number
          description?: string | null
          fermentation_end?: string | null
          fermentation_start?: string | null
          final_gravity?: number
          id?: string
          label_image_url?: string | null
          last_update?: string | null
          linked_controller_id?: string | null
          linked_pill_id?: string | null
          name?: string
          original_gravity?: number
          pi_pending_at?: string | null
          pill_compensation?: boolean
          profile_ask_at?: string | null
          recipe?: Json | null
          sg_history_at?: string | null
          share_id?: string | null
          status?: string
          style?: string
          updated_at?: string
          volume_l?: number | null
        }
        Relationships: []
      }
      brew_status: {
        Row: {
          abv_actual: number | null
          attenuation_final_pct: number | null
          attenuation_pct: number | null
          control_sensor: string | null
          created_at: string
          fermentation_days: number | null
          fermentation_start: string | null
          fermentation_start_source: string | null
          fermenting_done_at: string | null
          fermenting_done_basis: string | null
          fg_estimated_at: string | null
          fg_expected: number | null
          fg_measured: number | null
          final_report_at: string | null
          og: number | null
          og_measured: number | null
          og_measured_at: string | null
          og_source: string | null
          outcome: string | null
          phase: string | null
          pi_brew_id: string | null
          pitch: Json | null
          racked_at: string | null
          sessions: Json | null
          sg_current: number | null
          sg_current_raw: number | null
          sg_curve: Json | null
          sg_k: number | null
          source_id: string
          step_count: number | null
          step_ends_at: string | null
          step_index: number | null
          step_label: string | null
          step_name: string | null
          step_phases: Json | null
          step_started_at: string | null
          steps_executed: Json | null
          temp_current_c: number | null
          temp_max_c: number | null
          temp_max_deviation_c: number | null
          temp_max_deviation_fermenting_c: number | null
          temp_min_c: number | null
          temp_pill_c: number | null
          temp_pt100_c: number | null
          temp_target_c: number | null
          time_in_band_pct: number | null
          time_in_band_pct_per_step: Json | null
          updated_at: string
          volume_l: number | null
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          abv_actual?: number | null
          attenuation_final_pct?: number | null
          attenuation_pct?: number | null
          control_sensor?: string | null
          created_at?: string
          fermentation_days?: number | null
          fermentation_start?: string | null
          fermentation_start_source?: string | null
          fermenting_done_at?: string | null
          fermenting_done_basis?: string | null
          fg_estimated_at?: string | null
          fg_expected?: number | null
          fg_measured?: number | null
          final_report_at?: string | null
          og?: number | null
          og_measured?: number | null
          og_measured_at?: string | null
          og_source?: string | null
          outcome?: string | null
          phase?: string | null
          pi_brew_id?: string | null
          pitch?: Json | null
          racked_at?: string | null
          sessions?: Json | null
          sg_current?: number | null
          sg_current_raw?: number | null
          sg_curve?: Json | null
          sg_k?: number | null
          source_id: string
          step_count?: number | null
          step_ends_at?: string | null
          step_index?: number | null
          step_label?: string | null
          step_name?: string | null
          step_phases?: Json | null
          step_started_at?: string | null
          steps_executed?: Json | null
          temp_current_c?: number | null
          temp_max_c?: number | null
          temp_max_deviation_c?: number | null
          temp_max_deviation_fermenting_c?: number | null
          temp_min_c?: number | null
          temp_pill_c?: number | null
          temp_pt100_c?: number | null
          temp_target_c?: number | null
          time_in_band_pct?: number | null
          time_in_band_pct_per_step?: Json | null
          updated_at?: string
          volume_l?: number | null
          warnings?: NonNullable<Json>
        }
        Update: {
          abv_actual?: number | null
          attenuation_final_pct?: number | null
          attenuation_pct?: number | null
          control_sensor?: string | null
          created_at?: string
          fermentation_days?: number | null
          fermentation_start?: string | null
          fermentation_start_source?: string | null
          fermenting_done_at?: string | null
          fermenting_done_basis?: string | null
          fg_estimated_at?: string | null
          fg_expected?: number | null
          fg_measured?: number | null
          final_report_at?: string | null
          og?: number | null
          og_measured?: number | null
          og_measured_at?: string | null
          og_source?: string | null
          outcome?: string | null
          phase?: string | null
          pi_brew_id?: string | null
          pitch?: Json | null
          racked_at?: string | null
          sessions?: Json | null
          sg_current?: number | null
          sg_current_raw?: number | null
          sg_curve?: Json | null
          sg_k?: number | null
          source_id?: string
          step_count?: number | null
          step_ends_at?: string | null
          step_index?: number | null
          step_label?: string | null
          step_name?: string | null
          step_phases?: Json | null
          step_started_at?: string | null
          steps_executed?: Json | null
          temp_current_c?: number | null
          temp_max_c?: number | null
          temp_max_deviation_c?: number | null
          temp_max_deviation_fermenting_c?: number | null
          temp_min_c?: number | null
          temp_pill_c?: number | null
          temp_pt100_c?: number | null
          temp_target_c?: number | null
          time_in_band_pct?: number | null
          time_in_band_pct_per_step?: Json | null
          updated_at?: string
          volume_l?: number | null
          warnings?: NonNullable<Json>
        }
        Relationships: []
      }
      cached_external_timer: {
        Row: {
          beer_style: string | null
          created_at: string
          external_user_id: string
          id: string
          is_active: boolean
          is_paused: boolean
          label: string | null
          last_push_at: string | null
          last_synced_at: string
          milestones: NonNullable<Json>
          next_config: Json | null
          next_milestone: Json | null
          paused_at: string | null
          paused_by_milestone: boolean
          progress: number
          recipe_name: string | null
          remaining_seconds: number
          time_to_next_milestone: number | null
          timer_action: string | null
          timer_target_temperature: number | null
          total_seconds: number
          updated_at: string
          wizard_started_at: string | null
          wizard_step: string | null
          zero_since: string | null
        }
        ComputedFields: never
        Insert: {
          beer_style?: string | null
          created_at?: string
          external_user_id: string
          id?: string
          is_active?: boolean
          is_paused?: boolean
          label?: string | null
          last_push_at?: string | null
          last_synced_at?: string
          milestones?: NonNullable<Json>
          next_config?: Json | null
          next_milestone?: Json | null
          paused_at?: string | null
          paused_by_milestone?: boolean
          progress?: number
          recipe_name?: string | null
          remaining_seconds?: number
          time_to_next_milestone?: number | null
          timer_action?: string | null
          timer_target_temperature?: number | null
          total_seconds?: number
          updated_at?: string
          wizard_started_at?: string | null
          wizard_step?: string | null
          zero_since?: string | null
        }
        Update: {
          beer_style?: string | null
          created_at?: string
          external_user_id?: string
          id?: string
          is_active?: boolean
          is_paused?: boolean
          label?: string | null
          last_push_at?: string | null
          last_synced_at?: string
          milestones?: NonNullable<Json>
          next_config?: Json | null
          next_milestone?: Json | null
          paused_at?: string | null
          paused_by_milestone?: boolean
          progress?: number
          recipe_name?: string | null
          remaining_seconds?: number
          time_to_next_milestone?: number | null
          timer_action?: string | null
          timer_target_temperature?: number | null
          total_seconds?: number
          updated_at?: string
          wizard_started_at?: string | null
          wizard_step?: string | null
          zero_since?: string | null
        }
        Relationships: []
      }
      chiller_session: {
        Row: {
          active: boolean
          advice: string | null
          after_runs_done: number | null
          bath_c: number | null
          bath_from_c: number | null
          chart: Json | null
          chiller_locked: boolean
          compressor_on: boolean
          ended_at: string | null
          ends_by: string | null
          eta_at: string | null
          id: string
          kind: string | null
          level: string | null
          lift_pct: number | null
          notices: NonNullable<Json>
          rate_c_min: number | null
          result: string | null
          sent_at: string | null
          started_at: string | null
          stop_c: number | null
          updated_at: string
          warnings: NonNullable<Json>
          watch_at: string | null
          watch_pct: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          advice?: string | null
          after_runs_done?: number | null
          bath_c?: number | null
          bath_from_c?: number | null
          chart?: Json | null
          chiller_locked?: boolean
          compressor_on?: boolean
          ended_at?: string | null
          ends_by?: string | null
          eta_at?: string | null
          id?: string
          kind?: string | null
          level?: string | null
          lift_pct?: number | null
          notices?: NonNullable<Json>
          rate_c_min?: number | null
          result?: string | null
          sent_at?: string | null
          started_at?: string | null
          stop_c?: number | null
          updated_at?: string
          warnings?: NonNullable<Json>
          watch_at?: string | null
          watch_pct?: number | null
        }
        Update: {
          active?: boolean
          advice?: string | null
          after_runs_done?: number | null
          bath_c?: number | null
          bath_from_c?: number | null
          chart?: Json | null
          chiller_locked?: boolean
          compressor_on?: boolean
          ended_at?: string | null
          ends_by?: string | null
          eta_at?: string | null
          id?: string
          kind?: string | null
          level?: string | null
          lift_pct?: number | null
          notices?: NonNullable<Json>
          rate_c_min?: number | null
          result?: string | null
          sent_at?: string | null
          started_at?: string | null
          stop_c?: number | null
          updated_at?: string
          warnings?: NonNullable<Json>
          watch_at?: string | null
          watch_pct?: number | null
        }
        Relationships: []
      }
      controller_outage_log: {
        Row: {
          controller_id: string
          controller_name: string
          created_at: string
          duration_seconds: number | null
          id: string
          outage_end: string | null
          outage_start: string
          resolved: boolean
        }
        ComputedFields: never
        Insert: {
          controller_id: string
          controller_name: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          outage_end?: string | null
          outage_start: string
          resolved?: boolean
        }
        Update: {
          controller_id?: string
          controller_name?: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          outage_end?: string | null
          outage_start?: string
          resolved?: boolean
        }
        Relationships: []
      }
      external_auth_session: {
        Row: {
          access_token: string
          expires_at: string | null
          id: string
          refresh_token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          expires_at?: string | null
          id?: string
          refresh_token: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          expires_at?: string | null
          id?: string
          refresh_token?: string
          updated_at?: string
        }
        Relationships: []
      }
      external_user_settings: {
        Row: {
          created_at: string
          external_user_id: string
          id: string
          timer_tv_mode_only: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_user_id: string
          id?: string
          timer_tv_mode_only?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          external_user_id?: string
          id?: string
          timer_tv_mode_only?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      fermentation_learnings: {
        Row: {
          controller_id: string
          created_at: string
          id: string
          last_updated_at: string
          learned_value: number
          parameter_name: string
          sample_count: number
        }
        ComputedFields: never
        Insert: {
          controller_id: string
          created_at?: string
          id?: string
          last_updated_at?: string
          learned_value?: number
          parameter_name: string
          sample_count?: number
        }
        Update: {
          controller_id?: string
          created_at?: string
          id?: string
          last_updated_at?: string
          learned_value?: number
          parameter_name?: string
          sample_count?: number
        }
        Relationships: []
      }
      fermentation_profile_steps: {
        Row: {
          activity_trigger: number | null
          attenuation_trigger: number | null
          created_at: string
          duration_hours: number | null
          gravity_stable_days: number | null
          gravity_threshold: number | null
          id: string
          min_ramp_hours: number | null
          notes: string | null
          profile_id: string
          ramp_curve: string | null
          ramp_type: string | null
          sg_comparison: string | null
          stability_max_deviation: number | null
          stability_window_minutes: number | null
          step_order: number
          step_type: string
          target_sg: number | null
          target_temp: number | null
          temp_increase: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_trigger?: number | null
          attenuation_trigger?: number | null
          created_at?: string
          duration_hours?: number | null
          gravity_stable_days?: number | null
          gravity_threshold?: number | null
          id?: string
          min_ramp_hours?: number | null
          notes?: string | null
          profile_id: string
          ramp_curve?: string | null
          ramp_type?: string | null
          sg_comparison?: string | null
          stability_max_deviation?: number | null
          stability_window_minutes?: number | null
          step_order: number
          step_type: string
          target_sg?: number | null
          target_temp?: number | null
          temp_increase?: number | null
          updated_at?: string
        }
        Update: {
          activity_trigger?: number | null
          attenuation_trigger?: number | null
          created_at?: string
          duration_hours?: number | null
          gravity_stable_days?: number | null
          gravity_threshold?: number | null
          id?: string
          min_ramp_hours?: number | null
          notes?: string | null
          profile_id?: string
          ramp_curve?: string | null
          ramp_type?: string | null
          sg_comparison?: string | null
          stability_max_deviation?: number | null
          stability_window_minutes?: number | null
          step_order?: number
          step_type?: string
          target_sg?: number | null
          target_temp?: number | null
          temp_increase?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fermentation_profile_steps_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "fermentation_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fermentation_profiles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          steps_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          steps_hash?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          steps_hash?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      fermentation_sessions: {
        Row: {
          brew_id: string | null
          completed_at: string | null
          controller_id: string
          created_at: string
          current_step_index: number
          id: string
          profile_id: string
          ramp_start_sg: number | null
          ramp_triggered_at: string | null
          started_at: string
          status: string
          step_label: string | null
          step_progress: number | null
          step_start_temp: number | null
          step_started_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brew_id?: string | null
          completed_at?: string | null
          controller_id: string
          created_at?: string
          current_step_index?: number
          id?: string
          profile_id: string
          ramp_start_sg?: number | null
          ramp_triggered_at?: string | null
          started_at?: string
          status?: string
          step_label?: string | null
          step_progress?: number | null
          step_start_temp?: number | null
          step_started_at?: string
          updated_at?: string
        }
        Update: {
          brew_id?: string | null
          completed_at?: string | null
          controller_id?: string
          created_at?: string
          current_step_index?: number
          id?: string
          profile_id?: string
          ramp_start_sg?: number | null
          ramp_triggered_at?: string | null
          started_at?: string
          status?: string
          step_label?: string | null
          step_progress?: number | null
          step_start_temp?: number | null
          step_started_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fermentation_sessions_brew_id_fkey"
            columns: ["brew_id"]
            isOneToOne: false
            referencedRelation: "brew_readings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fermentation_sessions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "fermentation_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fermentation_step_log: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: string
          session_id: string
          step_index: number
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          session_id: string
          step_index: number
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          session_id?: string
          step_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "fermentation_step_log_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "fermentation_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_notifications: {
        Row: {
          body: string
          brew_id: string | null
          controller_id: string | null
          created_at: string
          id: string
          read_at: string | null
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          body: string
          brew_id?: string | null
          controller_id?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          title: string
          type: string
        }
        Update: {
          body?: string
          brew_id?: string | null
          controller_id?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "pending_notifications_brew_id_fkey"
            columns: ["brew_id"]
            isOneToOne: false
            referencedRelation: "brew_readings"
            referencedColumns: ["id"]
          },
        ]
      }
      pi_commands: {
        Row: {
          applied_at: string | null
          brew_id: string | null
          command: string
          controller_id: string | null
          id: string
          issued_at: string
          kind: string | null
          payload: Json | null
          racked_at: string | null
          result: string | null
          source_id: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          brew_id?: string | null
          command: string
          controller_id?: string | null
          id?: string
          issued_at?: string
          kind?: string | null
          payload?: Json | null
          racked_at?: string | null
          result?: string | null
          source_id: string
        }
        Update: {
          applied_at?: string | null
          brew_id?: string | null
          command?: string
          controller_id?: string | null
          id?: string
          issued_at?: string
          kind?: string | null
          payload?: Json | null
          racked_at?: string | null
          result?: string | null
          source_id?: string
        }
        Relationships: []
      }
      pi_learned_params: {
        Row: {
          controller_id: string
          created_at: string
          id: string
          mode: string
          param_updated_at: number
          parameter_name: string
          received_at: string
          samples: number
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          controller_id: string
          created_at?: string
          id?: string
          mode: string
          param_updated_at: number
          parameter_name: string
          received_at?: string
          samples?: number
          updated_at?: string
          value: number
        }
        Update: {
          controller_id?: string
          created_at?: string
          id?: string
          mode?: string
          param_updated_at?: number
          parameter_name?: string
          received_at?: string
          samples?: number
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      pi_learned_params_history: {
        Row: {
          controller_id: string
          created_at: string
          id: string
          mode: string
          param_updated_at: number
          parameter_name: string
          samples: number
          value: number
        }
        ComputedFields: never
        Insert: {
          controller_id: string
          created_at?: string
          id?: string
          mode: string
          param_updated_at: number
          parameter_name: string
          samples?: number
          value: number
        }
        Update: {
          controller_id?: string
          created_at?: string
          id?: string
          mode?: string
          param_updated_at?: number
          parameter_name?: string
          samples?: number
          value?: number
        }
        Relationships: []
      }
      pi_live_state: {
        Row: {
          actual_temp: number | null
          blocked_by: string | null
          constraints_hit: string[] | null
          controller_id: string
          cooling_relay_on: boolean
          created_at: string
          duty_pct: number
          effective_target: number | null
          enabled: boolean | null
          glycol_temp: number | null
          heating_relay_on: boolean
          id: string
          last_heartbeat: string
          mode: string | null
          mode_allowed: string | null
          paused_at: string | null
          pid_terms: Json | null
          profile_status: string | null
          pump_started_at: string | null
          pump_stopped_at: string | null
          sensor_source: string | null
          target_max_c: number | null
          target_min_c: number | null
          target_source: string | null
          target_temp: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_temp?: number | null
          blocked_by?: string | null
          constraints_hit?: string[] | null
          controller_id: string
          cooling_relay_on?: boolean
          created_at?: string
          duty_pct?: number
          effective_target?: number | null
          enabled?: boolean | null
          glycol_temp?: number | null
          heating_relay_on?: boolean
          id?: string
          last_heartbeat?: string
          mode?: string | null
          mode_allowed?: string | null
          paused_at?: string | null
          pid_terms?: Json | null
          profile_status?: string | null
          pump_started_at?: string | null
          pump_stopped_at?: string | null
          sensor_source?: string | null
          target_max_c?: number | null
          target_min_c?: number | null
          target_source?: string | null
          target_temp?: number | null
          updated_at?: string
        }
        Update: {
          actual_temp?: number | null
          blocked_by?: string | null
          constraints_hit?: string[] | null
          controller_id?: string
          cooling_relay_on?: boolean
          created_at?: string
          duty_pct?: number
          effective_target?: number | null
          enabled?: boolean | null
          glycol_temp?: number | null
          heating_relay_on?: boolean
          id?: string
          last_heartbeat?: string
          mode?: string | null
          mode_allowed?: string | null
          paused_at?: string | null
          pid_terms?: Json | null
          profile_status?: string | null
          pump_started_at?: string | null
          pump_stopped_at?: string | null
          sensor_source?: string | null
          target_max_c?: number | null
          target_min_c?: number | null
          target_source?: string | null
          target_temp?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      pi_profile_library: {
        Row: {
          id: number
          payload: NonNullable<Json>
          published_at: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          payload: NonNullable<Json>
          published_at: string
          received_at?: string
        }
        Update: {
          id?: number
          payload?: NonNullable<Json>
          published_at?: string
          received_at?: string
        }
        Relationships: []
      }
      pi_setpoint: {
        Row: {
          commanded_at: string | null
          controller_id: string
          created_at: string
          enabled: boolean
          enabled_commanded_at: string | null
          expires_at: string | null
          id: string
          max_duty_pct: number
          min_off_s: number
          min_on_s: number
          mode_allowed: string
          params: NonNullable<Json>
          params_version: number
          pwm_period_s: number
          set_at: string
          set_by: string
          target_temp: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commanded_at?: string | null
          controller_id: string
          created_at?: string
          enabled?: boolean
          enabled_commanded_at?: string | null
          expires_at?: string | null
          id?: string
          max_duty_pct?: number
          min_off_s?: number
          min_on_s?: number
          mode_allowed?: string
          params?: NonNullable<Json>
          params_version?: number
          pwm_period_s?: number
          set_at?: string
          set_by?: string
          target_temp?: number | null
          updated_at?: string
        }
        Update: {
          commanded_at?: string | null
          controller_id?: string
          created_at?: string
          enabled?: boolean
          enabled_commanded_at?: string | null
          expires_at?: string | null
          id?: string
          max_duty_pct?: number
          min_off_s?: number
          min_on_s?: number
          mode_allowed?: string
          params?: NonNullable<Json>
          params_version?: number
          pwm_period_s?: number
          set_at?: string
          set_by?: string
          target_temp?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      pi_telemetry_seen: {
        Row: {
          controller_id: string
          kind: string
          received_at: string
          seq: number
        }
        ComputedFields: never
        Insert: {
          controller_id: string
          kind: string
          received_at?: string
          seq: number
        }
        Update: {
          controller_id?: string
          kind?: string
          received_at?: string
          seq?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_sent_log: {
        Row: {
          sent_at: string
          tag: string
        }
        ComputedFields: never
        Insert: {
          sent_at?: string
          tag: string
        }
        Update: {
          sent_at?: string
          tag?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          created_at: string
          device_info: string | null
          endpoint: string
          id: string
          last_used_at: string
          subscription: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_info?: string | null
          endpoint: string
          id?: string
          last_used_at?: string
          subscription: NonNullable<Json>
        }
        Update: {
          created_at?: string
          device_info?: string | null
          endpoint?: string
          id?: string
          last_used_at?: string
          subscription?: NonNullable<Json>
        }
        Relationships: []
      }
      rapt_pills: {
        Row: {
          battery_level: number
          bluetooth_mac: string | null
          color: string
          created_at: string
          gravity: number | null
          id: string
          last_update: string | null
          name: string
          paired_device_id: string | null
          pill_id: string
          temperature: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          battery_level: number
          bluetooth_mac?: string | null
          color?: string
          created_at?: string
          gravity?: number | null
          id?: string
          last_update?: string | null
          name: string
          paired_device_id?: string | null
          pill_id: string
          temperature?: number | null
          updated_at?: string
        }
        Update: {
          battery_level?: number
          bluetooth_mac?: string | null
          color?: string
          created_at?: string
          gravity?: number | null
          id?: string
          last_update?: string | null
          name?: string
          paired_device_id?: string | null
          pill_id?: string
          temperature?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      rapt_temp_controllers: {
        Row: {
          actual_temp: number | null
          actuation: string
          controller_id: string
          cooling_enabled: boolean | null
          cooling_hysteresis: number | null
          cooling_run_time: number | null
          cooling_starts: number | null
          created_at: string
          current_temp: number | null
          current_temp_updated_at: string | null
          heating_enabled: boolean | null
          heating_hysteresis: number | null
          heating_run_time: number | null
          heating_starts: number | null
          heating_utilisation: number | null
          hysteresis_kick_active: boolean
          id: string
          is_glycol_cooler: boolean
          last_hw_push_at: string | null
          last_update: string | null
          linked_pill_id: string | null
          max_target_temp: number | null
          min_target_temp: number | null
          name: string
          pid_version: string
          pill_probe_drift_streak: number
          pill_probe_offset: number | null
          pill_probe_offset_baseline: number | null
          pill_probe_offset_updated_at: string | null
          pill_temp: number | null
          profile_target_temp: number | null
          pt100_temp: number | null
          pwm_off_expected_target: number | null
          pwm_off_sent_at: string | null
          target_temp: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_temp?: number | null
          actuation?: string
          controller_id: string
          cooling_enabled?: boolean | null
          cooling_hysteresis?: number | null
          cooling_run_time?: number | null
          cooling_starts?: number | null
          created_at?: string
          current_temp?: number | null
          current_temp_updated_at?: string | null
          heating_enabled?: boolean | null
          heating_hysteresis?: number | null
          heating_run_time?: number | null
          heating_starts?: number | null
          heating_utilisation?: number | null
          hysteresis_kick_active?: boolean
          id?: string
          is_glycol_cooler?: boolean
          last_hw_push_at?: string | null
          last_update?: string | null
          linked_pill_id?: string | null
          max_target_temp?: number | null
          min_target_temp?: number | null
          name: string
          pid_version?: string
          pill_probe_drift_streak?: number
          pill_probe_offset?: number | null
          pill_probe_offset_baseline?: number | null
          pill_probe_offset_updated_at?: string | null
          pill_temp?: number | null
          profile_target_temp?: number | null
          pt100_temp?: number | null
          pwm_off_expected_target?: number | null
          pwm_off_sent_at?: string | null
          target_temp?: number | null
          updated_at?: string
        }
        Update: {
          actual_temp?: number | null
          actuation?: string
          controller_id?: string
          cooling_enabled?: boolean | null
          cooling_hysteresis?: number | null
          cooling_run_time?: number | null
          cooling_starts?: number | null
          created_at?: string
          current_temp?: number | null
          current_temp_updated_at?: string | null
          heating_enabled?: boolean | null
          heating_hysteresis?: number | null
          heating_run_time?: number | null
          heating_starts?: number | null
          heating_utilisation?: number | null
          hysteresis_kick_active?: boolean
          id?: string
          is_glycol_cooler?: boolean
          last_hw_push_at?: string | null
          last_update?: string | null
          linked_pill_id?: string | null
          max_target_temp?: number | null
          min_target_temp?: number | null
          name?: string
          pid_version?: string
          pill_probe_drift_streak?: number
          pill_probe_offset?: number | null
          pill_probe_offset_baseline?: number | null
          pill_probe_offset_updated_at?: string | null
          pill_temp?: number | null
          profile_target_temp?: number | null
          pt100_temp?: number | null
          pwm_off_expected_target?: number | null
          pwm_off_sent_at?: string | null
          target_temp?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      say_ack: {
        Row: {
          acked_at: string
          acked_by: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          acked_at?: string
          acked_by?: string | null
          id: string
        }
        Update: {
          acked_at?: string
          acked_by?: string | null
          id?: string
        }
        Relationships: []
      }
      say_clip: {
        Row: {
          created_at: string | null
          error: string | null
          fil: string
          label: string
          status: string
          text: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          error?: string | null
          fil: string
          label: string
          status: string
          text: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          error?: string | null
          fil?: string
          label?: string
          status?: string
          text?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      say_state: {
        Row: {
          id: string
          pending: NonNullable<Json>
          sent_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id: string
          pending?: NonNullable<Json>
          sent_at?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          pending?: NonNullable<Json>
          sent_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      selected_rapt_pills: {
        Row: {
          created_at: string
          display_order: number
          id: string
          is_visible: boolean
          pill_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          is_visible?: boolean
          pill_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          is_visible?: boolean
          pill_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      selected_rapt_temp_controllers: {
        Row: {
          controller_id: string
          created_at: string
          display_order: number
          id: string
          is_visible: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          controller_id: string
          created_at?: string
          display_order?: number
          id?: string
          is_visible?: boolean
          updated_at?: string
        }
        Update: {
          controller_id?: string
          created_at?: string
          display_order?: number
          id?: string
          is_visible?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      shared_timer: {
        Row: {
          alert_duration_sec: number | null
          alert_text: string | null
          created_at: string
          ends_at: string | null
          fired: boolean
          id: string
          is_active: boolean
          label: string | null
          started_at: string | null
          total_ms: number | null
          type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_duration_sec?: number | null
          alert_text?: string | null
          created_at?: string
          ends_at?: string | null
          fired?: boolean
          id?: string
          is_active?: boolean
          label?: string | null
          started_at?: string | null
          total_ms?: number | null
          type?: string | null
          updated_at?: string
        }
        Update: {
          alert_duration_sec?: number | null
          alert_text?: string | null
          created_at?: string
          ends_at?: string | null
          fired?: boolean
          id?: string
          is_active?: boolean
          label?: string | null
          started_at?: string | null
          total_ms?: number | null
          type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sonos_now_playing: {
        Row: {
          accent_color: string | null
          album_art_url: string | null
          album_art_url_small: string | null
          album_name: string | null
          artist_name: string | null
          bass: number | null
          bg_cached: boolean | null
          bg_generation_ms: number | null
          bg_image_url: string | null
          crossfade: boolean | null
          current_uri: string | null
          duration_ms: number | null
          group_id: string
          id: string
          loudness: boolean | null
          media_type: string | null
          mute: boolean | null
          next_accent_color: string | null
          next_album_art_url: string | null
          next_artist_name: string | null
          next_av_transport_uri: string | null
          next_bg_cached: boolean | null
          next_bg_generation_ms: number | null
          next_bg_image_url: string | null
          next_track_name: string | null
          next_widget_art_url: string | null
          nr_tracks: number | null
          original_track_number: number | null
          play_medium: string | null
          playback_state: string
          position_ms: number | null
          position_stale_count: number
          protocol_info: string | null
          radio_show_md: string | null
          stream_content: string | null
          track_name: string | null
          track_number: number | null
          track_seq: number
          track_uri: string | null
          treble: number | null
          updated_at: string
          volume: number | null
          widget_art_url: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          album_art_url?: string | null
          album_art_url_small?: string | null
          album_name?: string | null
          artist_name?: string | null
          bass?: number | null
          bg_cached?: boolean | null
          bg_generation_ms?: number | null
          bg_image_url?: string | null
          crossfade?: boolean | null
          current_uri?: string | null
          duration_ms?: number | null
          group_id: string
          id?: string
          loudness?: boolean | null
          media_type?: string | null
          mute?: boolean | null
          next_accent_color?: string | null
          next_album_art_url?: string | null
          next_artist_name?: string | null
          next_av_transport_uri?: string | null
          next_bg_cached?: boolean | null
          next_bg_generation_ms?: number | null
          next_bg_image_url?: string | null
          next_track_name?: string | null
          next_widget_art_url?: string | null
          nr_tracks?: number | null
          original_track_number?: number | null
          play_medium?: string | null
          playback_state?: string
          position_ms?: number | null
          position_stale_count?: number
          protocol_info?: string | null
          radio_show_md?: string | null
          stream_content?: string | null
          track_name?: string | null
          track_number?: number | null
          track_seq?: number
          track_uri?: string | null
          treble?: number | null
          updated_at?: string
          volume?: number | null
          widget_art_url?: string | null
        }
        Update: {
          accent_color?: string | null
          album_art_url?: string | null
          album_art_url_small?: string | null
          album_name?: string | null
          artist_name?: string | null
          bass?: number | null
          bg_cached?: boolean | null
          bg_generation_ms?: number | null
          bg_image_url?: string | null
          crossfade?: boolean | null
          current_uri?: string | null
          duration_ms?: number | null
          group_id?: string
          id?: string
          loudness?: boolean | null
          media_type?: string | null
          mute?: boolean | null
          next_accent_color?: string | null
          next_album_art_url?: string | null
          next_artist_name?: string | null
          next_av_transport_uri?: string | null
          next_bg_cached?: boolean | null
          next_bg_generation_ms?: number | null
          next_bg_image_url?: string | null
          next_track_name?: string | null
          next_widget_art_url?: string | null
          nr_tracks?: number | null
          original_track_number?: number | null
          play_medium?: string | null
          playback_state?: string
          position_ms?: number | null
          position_stale_count?: number
          protocol_info?: string | null
          radio_show_md?: string | null
          stream_content?: string | null
          track_name?: string | null
          track_number?: number | null
          track_seq?: number
          track_uri?: string | null
          treble?: number | null
          updated_at?: string
          volume?: number | null
          widget_art_url?: string | null
        }
        Relationships: []
      }
      sonos_settings: {
        Row: {
          bg_blur: number
          bg_brightness: number
          bg_contrast: number
          bg_saturation: number
          bg_top_gradient_height: number
          bg_top_gradient_opacity: number
          bg_vignette: number
          created_at: string
          id: string
          selected_group_id: string | null
          selected_group_name: string | null
          show_on_dashboard: boolean
          track_change_offset_seconds: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bg_blur?: number
          bg_brightness?: number
          bg_contrast?: number
          bg_saturation?: number
          bg_top_gradient_height?: number
          bg_top_gradient_opacity?: number
          bg_vignette?: number
          created_at?: string
          id?: string
          selected_group_id?: string | null
          selected_group_name?: string | null
          show_on_dashboard?: boolean
          track_change_offset_seconds?: number
          updated_at?: string
        }
        Update: {
          bg_blur?: number
          bg_brightness?: number
          bg_contrast?: number
          bg_saturation?: number
          bg_top_gradient_height?: number
          bg_top_gradient_opacity?: number
          bg_vignette?: number
          created_at?: string
          id?: string
          selected_group_id?: string | null
          selected_group_name?: string | null
          show_on_dashboard?: boolean
          track_change_offset_seconds?: number
          updated_at?: string
        }
        Relationships: []
      }
      sync_settings: {
        Row: {
          auto_activate_fermenting: boolean | null
          auto_hide_archived: boolean | null
          auto_hide_completed: boolean | null
          auto_hide_conditioning: boolean | null
          chart_smooth_lines: boolean
          chart_time_range: string
          cleaning_checklist: string | null
          created_at: string
          force_tv_refresh_at: string | null
          full_sync_interval: number | null
          id: string
          last_full_sync_at: string | null
          last_rapt_quick_sync_at: string | null
          last_successful_rapt_sync_at: string | null
          pill_stale_threshold_min: number
          probe_stale_threshold_min: number
          rapt_sync_interval: number
          show_fps_counter: boolean
          splash_delay_ms: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_activate_fermenting?: boolean | null
          auto_hide_archived?: boolean | null
          auto_hide_completed?: boolean | null
          auto_hide_conditioning?: boolean | null
          chart_smooth_lines?: boolean
          chart_time_range?: string
          cleaning_checklist?: string | null
          created_at?: string
          force_tv_refresh_at?: string | null
          full_sync_interval?: number | null
          id?: string
          last_full_sync_at?: string | null
          last_rapt_quick_sync_at?: string | null
          last_successful_rapt_sync_at?: string | null
          pill_stale_threshold_min?: number
          probe_stale_threshold_min?: number
          rapt_sync_interval?: number
          show_fps_counter?: boolean
          splash_delay_ms?: number
          updated_at?: string
        }
        Update: {
          auto_activate_fermenting?: boolean | null
          auto_hide_archived?: boolean | null
          auto_hide_completed?: boolean | null
          auto_hide_conditioning?: boolean | null
          chart_smooth_lines?: boolean
          chart_time_range?: string
          cleaning_checklist?: string | null
          created_at?: string
          force_tv_refresh_at?: string | null
          full_sync_interval?: number | null
          id?: string
          last_full_sync_at?: string | null
          last_rapt_quick_sync_at?: string | null
          last_successful_rapt_sync_at?: string | null
          pill_stale_threshold_min?: number
          probe_stale_threshold_min?: number
          rapt_sync_interval?: number
          show_fps_counter?: boolean
          splash_delay_ms?: number
          updated_at?: string
        }
        Relationships: []
      }
      temp_controller_history: {
        Row: {
          actual_temp: number | null
          controller_id: string
          cooling_enabled: boolean
          created_at: string
          current_temp: number
          duty_pct: number | null
          id: string
          pid_mode: string | null
          profile_target_temp: number | null
          recorded_at: string
          target_temp: number
        }
        ComputedFields: never
        Insert: {
          actual_temp?: number | null
          controller_id: string
          cooling_enabled: boolean
          created_at?: string
          current_temp: number
          duty_pct?: number | null
          id?: string
          pid_mode?: string | null
          profile_target_temp?: number | null
          recorded_at?: string
          target_temp: number
        }
        Update: {
          actual_temp?: number | null
          controller_id?: string
          cooling_enabled?: boolean
          created_at?: string
          current_temp?: number
          duty_pct?: number | null
          id?: string
          pid_mode?: string | null
          profile_target_temp?: number | null
          recorded_at?: string
          target_temp?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vapid_keys: {
        Row: {
          created_at: string
          id: string
          private_key_jwk: NonNullable<Json>
          public_key_base64: string
          public_key_jwk: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          private_key_jwk: NonNullable<Json>
          public_key_base64: string
          public_key_jwk: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          private_key_jwk?: NonNullable<Json>
          public_key_base64?: string
          public_key_jwk?: NonNullable<Json>
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_pi_sg_history: {
        Args: { p_brew_id: string; p_rows: Json }
        Returns: number
      }
      archive_empty_brew_drafts: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      claim_push_tag: { Args: { p_tag: string }; Returns: boolean }
      generate_share_id: { Args: { length?: number }; Returns: string }
      get_temp_history_sampled: {
        Args: {
          p_controller_id: string
          p_end_time: string
          p_sample_interval_minutes?: number
          p_start_time: string
        }
        Returns: {
          actual_temp: number
          cooling_enabled: boolean
          cooling_ratio: number
          current_temp: number
          heating_ratio: number
          profile_target_temp: number
          recorded_at: string
          target_temp: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      prune_temp_controller_history: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      replace_profile_steps: {
        Args: { p_profile_id: string; p_steps: Json }
        Returns: undefined
      }
      trigger_external_timer_sync: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      trigger_rapt_quick_sync: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      trigger_sonos_now_playing_sync: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
