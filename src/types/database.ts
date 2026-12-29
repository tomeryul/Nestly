export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_summaries: {
        Row: { created_at: string; created_by: string | null; day: string; home_id: string; text: string }
        Insert: { created_at?: string; created_by?: string | null; day: string; home_id: string; text: string }
        Update: { created_at?: string; created_by?: string | null; day?: string; home_id?: string; text?: string }
        Relationships: []
      }
      ai_usage: {
        Row: { action: string; cost_usd: number; created_at: string; home_id: string; id: number; input_tokens: number; model: string; output_tokens: number; user_id: string | null }
        Insert: { action: string; cost_usd?: number; created_at?: string; home_id: string; id?: never; input_tokens?: number; model: string; output_tokens?: number; user_id?: string | null }
        Update: { action?: string; cost_usd?: number; created_at?: string; home_id?: string; id?: never; input_tokens?: number; model?: string; output_tokens?: number; user_id?: string | null }
        Relationships: []
      }
      dish_ingredients: {
        Row: {
          category: string | null
          created_at: string
          dish_id: string
          home_id: string
          id: string
          is_spice: boolean
          name: string
          quantity: number
          unit: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          dish_id: string
          home_id: string
          id?: string
          is_spice?: boolean
          name: string
          quantity?: number
          unit?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          dish_id?: string
          home_id?: string
          id?: string
          is_spice?: boolean
          name?: string
          quantity?: number
          unit?: string | null
        }
        Relationships: []
      }
      recurring_meals: {
        Row: {
          active: boolean
          all_week: boolean
          created_at: string
          created_by: string | null
          day_of_week: number | null
          dish_id: string
          for_members: string[]
          home_id: string
          id: string
          interval_weeks: number
          last_generated_on: string | null
          meal_type: string | null
        }
        Insert: {
          active?: boolean
          all_week?: boolean
          created_at?: string
          created_by?: string | null
          day_of_week?: number | null
          dish_id: string
          for_members?: string[]
          home_id: string
          id?: string
          interval_weeks?: number
          last_generated_on?: string | null
          meal_type?: string | null
        }
        Update: {
          active?: boolean
          all_week?: boolean
          created_at?: string
          created_by?: string | null
          day_of_week?: number | null
          dish_id?: string
          for_members?: string[]
          home_id?: string
          id?: string
          interval_weeks?: number
          last_generated_on?: string | null
          meal_type?: string | null
        }
        Relationships: []
      }
      laundry_types: {
        Row: { created_at: string; home_id: string; id: string; name: string; position: number }
        Insert: { created_at?: string; home_id: string; id?: string; name: string; position?: number }
        Update: { created_at?: string; home_id?: string; id?: string; name?: string; position?: number }
        Relationships: []
      }
      laundry_tasks: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string | null
          home_id: string
          id: string
          name: string
          position: number
          stage: number
          week_start: string
        }
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          home_id: string
          id?: string
          name: string
          position?: number
          stage?: number
          week_start: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          home_id?: string
          id?: string
          name?: string
          position?: number
          stage?: number
          week_start?: string
        }
        Relationships: []
      }
      personal_tasks: {
        Row: {
          created_at: string
          created_by: string | null
          due_date: string | null
          home_id: string
          id: string
          is_done: boolean
          list_id: string | null
          owner_id: string | null
          position: number
          scope: string
          title: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          home_id: string
          id?: string
          is_done?: boolean
          list_id?: string | null
          owner_id?: string | null
          position?: number
          scope?: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          home_id?: string
          id?: string
          is_done?: boolean
          list_id?: string | null
          owner_id?: string | null
          position?: number
          scope?: string
          title?: string
        }
        Relationships: []
      }
      cleaning_rooms: {
        Row: { created_at: string; frequency: string; home_id: string; id: string; name: string; position: number }
        Insert: { created_at?: string; frequency?: string; home_id: string; id?: string; name: string; position?: number }
        Update: { created_at?: string; frequency?: string; home_id?: string; id?: string; name?: string; position?: number }
        Relationships: []
      }
      cleaning_tasks: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string | null
          frequency: string
          home_id: string
          id: string
          position: number
          room: string | null
          room_id: string | null
          title: string
        }
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          frequency?: string
          home_id: string
          id?: string
          position?: number
          room?: string | null
          room_id?: string | null
          title: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          frequency?: string
          home_id?: string
          id?: string
          position?: number
          room?: string | null
          room_id?: string | null
          title?: string
        }
        Relationships: []
      }
      cleaning_plans: {
        Row: { cleaning_task_id: string; created_at: string; home_id: string; id: string; period_key: string; planned_date: string | null; user_id: string | null }
        Insert: { cleaning_task_id: string; created_at?: string; home_id: string; id?: string; period_key: string; planned_date?: string | null; user_id?: string | null }
        Update: { cleaning_task_id?: string; created_at?: string; home_id?: string; id?: string; period_key?: string; planned_date?: string | null; user_id?: string | null }
        Relationships: []
      }
      cleaning_completions: {
        Row: {
          cleaning_task_id: string
          done_at: string
          done_by: string | null
          home_id: string
          id: string
          period_key: string
        }
        Insert: {
          cleaning_task_id: string
          done_at?: string
          done_by?: string | null
          home_id: string
          id?: string
          period_key: string
        }
        Update: {
          cleaning_task_id?: string
          done_at?: string
          done_by?: string | null
          home_id?: string
          id?: string
          period_key?: string
        }
        Relationships: []
      }
      dishes: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          home_id: string
          id: string
          meal_type: string | null
          name: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          home_id: string
          id?: string
          meal_type?: string | null
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          home_id?: string
          id?: string
          meal_type?: string | null
          name?: string
        }
        Relationships: []
      }
      home_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          code: string
          created_at: string
          email: string | null
          expires_at: string
          home_id: string
          id: string
          invited_by: string
          responsibilities: string[]
          role: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          code?: string
          created_at?: string
          email?: string | null
          expires_at?: string
          home_id: string
          id?: string
          invited_by: string
          responsibilities?: string[]
          role?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          code?: string
          created_at?: string
          email?: string | null
          expires_at?: string
          home_id?: string
          id?: string
          invited_by?: string
          responsibilities?: string[]
          role?: string
        }
        Relationships: []
      }
      home_members: {
        Row: {
          created_at: string
          home_id: string
          id: string
          responsibilities: string[]
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          home_id: string
          id?: string
          responsibilities?: string[]
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          home_id?: string
          id?: string
          responsibilities?: string[]
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      homes: {
        Row: { ai_balance_at: string | null; ai_balance_usd: number | null; created_at: string; created_by: string; id: string; name: string }
        Insert: { ai_balance_at?: string | null; ai_balance_usd?: number | null; created_at?: string; created_by: string; id?: string; name: string }
        Update: { ai_balance_at?: string | null; ai_balance_usd?: number | null; created_at?: string; created_by?: string; id?: string; name?: string }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          home_id: string
          id: string
          is_read: boolean
          link: string | null
          push_sent: boolean
          related_id: string | null
          related_table: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          home_id: string
          id?: string
          is_read?: boolean
          link?: string | null
          push_sent?: boolean
          related_id?: string | null
          related_table?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          home_id?: string
          id?: string
          is_read?: boolean
          link?: string | null
          push_sent?: boolean
          related_id?: string | null
          related_table?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: { avatar_url: string | null; created_at: string; display_name: string | null; id: string }
        Insert: { avatar_url?: string | null; created_at?: string; display_name?: string | null; id: string }
        Update: { avatar_url?: string | null; created_at?: string; display_name?: string | null; id?: string }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      recurring_shopping_items: {
        Row: {
          active: boolean
          category: string | null
          created_at: string
          created_by: string | null
          day_of_week: number
          home_id: string
          id: string
          last_added_on: string | null
          name: string
          quantity: number
          target_list_id: string | null
          unit: string | null
        }
        Insert: {
          active?: boolean
          category?: string | null
          created_at?: string
          created_by?: string | null
          day_of_week: number
          home_id: string
          id?: string
          last_added_on?: string | null
          name: string
          quantity?: number
          target_list_id?: string | null
          unit?: string | null
        }
        Update: {
          active?: boolean
          category?: string | null
          created_at?: string
          created_by?: string | null
          day_of_week?: number
          home_id?: string
          id?: string
          last_added_on?: string | null
          name?: string
          quantity?: number
          target_list_id?: string | null
          unit?: string | null
        }
        Relationships: []
      }
      recurring_tasks: {
        Row: {
          active: boolean
          assigned_to: string | null
          category: string
          color: string | null
          created_at: string
          created_by: string | null
          day_of_week: number
          description: string | null
          end_time: string | null
          home_id: string
          id: string
          interval_weeks: number
          last_generated_on: string | null
          start_time: string | null
          title: string
        }
        Insert: {
          active?: boolean
          assigned_to?: string | null
          category?: string
          color?: string | null
          created_at?: string
          created_by?: string | null
          day_of_week: number
          description?: string | null
          end_time?: string | null
          home_id: string
          id?: string
          interval_weeks?: number
          last_generated_on?: string | null
          start_time?: string | null
          title: string
        }
        Update: {
          active?: boolean
          assigned_to?: string | null
          category?: string
          color?: string | null
          created_at?: string
          created_by?: string | null
          day_of_week?: number
          description?: string | null
          end_time?: string | null
          home_id?: string
          id?: string
          interval_weeks?: number
          last_generated_on?: string | null
          start_time?: string | null
          title?: string
        }
        Relationships: []
      }
      schedule_tasks: {
        Row: {
          assigned_to: string | null
          carried_from: string | null
          category: string
          color: string | null
          created_at: string
          created_by: string | null
          description: string | null
          end_time: string | null
          home_id: string
          id: string
          is_done: boolean
          personal_task_id: string | null
          position: number
          recurring_id: string | null
          reminded: boolean
          scheduled_date: string
          start_time: string | null
          title: string
        }
        Insert: {
          assigned_to?: string | null
          carried_from?: string | null
          category?: string
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          home_id: string
          id?: string
          is_done?: boolean
          personal_task_id?: string | null
          position?: number
          recurring_id?: string | null
          reminded?: boolean
          scheduled_date: string
          start_time?: string | null
          title: string
        }
        Update: {
          assigned_to?: string | null
          carried_from?: string | null
          category?: string
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          home_id?: string
          id?: string
          is_done?: boolean
          personal_task_id?: string | null
          position?: number
          recurring_id?: string | null
          reminded?: boolean
          scheduled_date?: string
          start_time?: string | null
          title?: string
        }
        Relationships: []
      }
      shopping_items: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          dish_id: string | null
          home_id: string
          id: string
          is_checked: boolean
          is_ordered: boolean
          list_id: string
          name: string
          note: string | null
          position: number
          quantity: number
          source: string
          unit: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          dish_id?: string | null
          home_id: string
          id?: string
          is_checked?: boolean
          is_ordered?: boolean
          list_id: string
          name: string
          note?: string | null
          position?: number
          quantity?: number
          source?: string
          unit?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          dish_id?: string | null
          home_id?: string
          id?: string
          is_checked?: boolean
          is_ordered?: boolean
          list_id?: string
          name?: string
          note?: string | null
          position?: number
          quantity?: number
          source?: string
          unit?: string | null
        }
        Relationships: []
      }
      task_templates: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          end_time: string | null
          home_id: string
          id: string
          position: number
          start_time: string | null
          title: string
        }
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          home_id: string
          id?: string
          position?: number
          start_time?: string | null
          title: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          home_id?: string
          id?: string
          position?: number
          start_time?: string | null
          title?: string
        }
        Relationships: []
      }
      pickup_points: {
        Row: {
          closing_time: string | null
          created_at: string
          hold_days: number
          home_id: string
          id: string
          location: string | null
          name: string
          notes: string | null
          position: number
        }
        Insert: {
          closing_time?: string | null
          created_at?: string
          hold_days?: number
          home_id: string
          id?: string
          location?: string | null
          name: string
          notes?: string | null
          position?: number
        }
        Update: {
          closing_time?: string | null
          created_at?: string
          hold_days?: number
          home_id?: string
          id?: string
          location?: string | null
          name?: string
          notes?: string | null
          position?: number
        }
        Relationships: []
      }
      deliveries: {
        Row: {
          arrived_on: string
          created_at: string
          created_by: string | null
          home_id: string
          id: string
          name: string
          picked_up: boolean
          pickup_code: string | null
          pickup_point_id: string | null
          position: number
          stage: number
          return_by: string | null
        }
        Insert: {
          arrived_on?: string
          created_at?: string
          created_by?: string | null
          home_id: string
          id?: string
          name: string
          picked_up?: boolean
          pickup_code?: string | null
          pickup_point_id?: string | null
          position?: number
          stage?: number
          return_by?: string | null
        }
        Update: {
          arrived_on?: string
          created_at?: string
          created_by?: string | null
          home_id?: string
          id?: string
          name?: string
          picked_up?: boolean
          pickup_code?: string | null
          pickup_point_id?: string | null
          position?: number
          stage?: number
          return_by?: string | null
        }
        Relationships: []
      }
      share_inbox: {
        Row: { created_at: string; home_id: string; id: string; image: string | null; media_type: string | null; text: string | null; user_id: string }
        Insert: { created_at?: string; home_id: string; id?: string; image?: string | null; media_type?: string | null; text?: string | null; user_id: string }
        Update: { created_at?: string; home_id?: string; id?: string; image?: string | null; media_type?: string | null; text?: string | null; user_id?: string }
        Relationships: []
      }
      share_tokens: {
        Row: { created_at: string; home_id: string; id: string; token_hash: string; user_id: string }
        Insert: { created_at?: string; home_id: string; id?: string; token_hash: string; user_id: string }
        Update: { created_at?: string; home_id?: string; id?: string; token_hash?: string; user_id?: string }
        Relationships: []
      }
      shopping_categories: {
        Row: { created_at: string; home_id: string; id: string; name: string; position: number }
        Insert: { created_at?: string; home_id: string; id?: string; name: string; position?: number }
        Update: { created_at?: string; home_id?: string; id?: string; name?: string; position?: number }
        Relationships: []
      }
      shopping_lists: {
        Row: {
          created_at: string
          created_by: string | null
          home_id: string
          id: string
          is_default: boolean
          name: string
          week_start: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          home_id: string
          id?: string
          is_default?: boolean
          name: string
          week_start?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          home_id?: string
          id?: string
          is_default?: boolean
          name?: string
          week_start?: string | null
        }
        Relationships: []
      }
      task_lists: {
        Row: { created_at: string; created_by: string | null; home_id: string; id: string; name: string; position: number }
        Insert: { created_at?: string; created_by?: string | null; home_id: string; id?: string; name: string; position?: number }
        Update: { created_at?: string; created_by?: string | null; home_id?: string; id?: string; name?: string; position?: number }
        Relationships: []
      }
      task_list_members: {
        Row: { created_at: string; list_id: string; user_id: string }
        Insert: { created_at?: string; list_id: string; user_id: string }
        Update: { created_at?: string; list_id?: string; user_id?: string }
        Relationships: [
          { foreignKeyName: "task_list_members_list_id_fkey"; columns: ["list_id"]; isOneToOne: false; referencedRelation: "task_lists"; referencedColumns: ["id"] },
        ]
      }
      task_subtasks: {
        Row: {
          created_at: string
          home_id: string
          id: string
          is_done: boolean
          position: number
          task_id: string
          title: string
        }
        Insert: {
          created_at?: string
          home_id: string
          id?: string
          is_done?: boolean
          position?: number
          task_id: string
          title: string
        }
        Update: {
          created_at?: string
          home_id?: string
          id?: string
          is_done?: boolean
          position?: number
          task_id?: string
          title?: string
        }
        Relationships: []
      }
      weekly_meals: {
        Row: {
          added_to_list: boolean
          all_week: boolean
          created_at: string
          created_by: string | null
          day_of_week: number | null
          dish_id: string
          for_members: string[]
          home_id: string
          id: string
          meal_type: string | null
          target_list_id: string | null
          week_start: string
        }
        Insert: {
          added_to_list?: boolean
          all_week?: boolean
          created_at?: string
          created_by?: string | null
          day_of_week?: number | null
          dish_id: string
          for_members?: string[]
          home_id: string
          id?: string
          meal_type?: string | null
          target_list_id?: string | null
          week_start: string
        }
        Update: {
          added_to_list?: boolean
          all_week?: boolean
          created_at?: string
          created_by?: string | null
          day_of_week?: number | null
          dish_id?: string
          for_members?: string[]
          home_id?: string
          id?: string
          meal_type?: string | null
          target_list_id?: string | null
          week_start?: string
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      accept_invite: { Args: { invite_code: string }; Returns: string }
      add_meal_to_list: { Args: { list_id: string; meal_id: string }; Returns: undefined }
      ai_usage_totals: {
        Args: { p_home: string; p_since: string }
        Returns: { action: string; requests: number; input_tokens: number; output_tokens: number; cost_usd: number }[]
      }
      create_home: { Args: { home_name: string }; Returns: string }
      invite_preview: {
        Args: { invite_code: string }
        Returns: { home_id: string; home_name: string; valid: boolean }[]
      }
      is_task_list_member: { Args: { p_list: string }; Returns: boolean }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
