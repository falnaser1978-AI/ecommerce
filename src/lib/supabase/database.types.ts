// Generated from the Supabase schema (public tables). Regenerate after schema changes.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      trainers: {
        Row: {
          id: string
          created_at: string
          updated_at: string
          full_name: string
          gender: string
          specialty: string
          bio: string
          price_kwd: number
          is_active: boolean
          sort_order: number
        }
        Insert: {
          id?: string
          created_at?: string
          updated_at?: string
          full_name: string
          gender: string
          specialty: string
          bio?: string
          price_kwd: number
          is_active?: boolean
          sort_order?: number
        }
        Update: {
          id?: string
          created_at?: string
          updated_at?: string
          full_name?: string
          gender?: string
          specialty?: string
          bio?: string
          price_kwd?: number
          is_active?: boolean
          sort_order?: number
        }
        Relationships: []
      }
      services: {
        Row: {
          id: string
          created_at: string
          updated_at: string
          name: string
          description: string
          price: number
          is_active: boolean
          sort_order: number
        }
        Insert: {
          id?: string
          created_at?: string
          updated_at?: string
          name: string
          description?: string
          price: number
          is_active?: boolean
          sort_order?: number
        }
        Update: {
          id?: string
          created_at?: string
          updated_at?: string
          name?: string
          description?: string
          price?: number
          is_active?: boolean
          sort_order?: number
        }
        Relationships: []
      }
      pt_bookings: {
        Row: {
          id: string
          created_at: string
          updated_at: string
          user_id: string | null
          trainer_id: string
          service_id: string
          starts_at: string
          ends_at: string
          payment_status: string
          payment_claimed_at: string | null
          price_kwd: number
          hold_expires_at: string
          gateway_mode: string
          invoice_id: string | null
          payment_url: string | null
          payment_id: string | null
          paid_at: string | null
          refund_claimed_at: string | null
          refund_id: string | null
          refunded_at: string | null
        }
        Insert: {
          id?: string
          created_at?: string
          updated_at?: string
          user_id: string | null
          trainer_id: string
          service_id: string
          starts_at: string
          ends_at: string
          payment_status?: string
          payment_claimed_at?: string | null
          price_kwd: number
          hold_expires_at: string
          gateway_mode: string
          invoice_id?: string | null
          payment_url?: string | null
          payment_id?: string | null
          paid_at?: string | null
          refund_claimed_at?: string | null
          refund_id?: string | null
          refunded_at?: string | null
        }
        Update: {
          id?: string
          created_at?: string
          updated_at?: string
          user_id?: string | null
          trainer_id?: string
          service_id?: string
          starts_at?: string
          ends_at?: string
          payment_status?: string
          payment_claimed_at?: string | null
          price_kwd?: number
          hold_expires_at?: string
          gateway_mode?: string
          invoice_id?: string | null
          payment_url?: string | null
          payment_id?: string | null
          paid_at?: string | null
          refund_claimed_at?: string | null
          refund_id?: string | null
          refunded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pt_bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pt_bookings_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          role: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      personal_records: {
        Row: {
          achieved_on: string;
          best_reps: number;
          best_weight: number;
          created_at: string;
          exercise: string;
          id: string;
          set_id: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          achieved_on: string;
          best_reps: number;
          best_weight: number;
          created_at?: string;
          exercise: string;
          id?: string;
          set_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          achieved_on?: string;
          best_reps?: number;
          best_weight?: number;
          created_at?: string;
          exercise?: string;
          id?: string;
          set_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "personal_records_set_id_fkey";
            columns: ["set_id"];
            isOneToOne: false;
            referencedRelation: "workout_sets";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: { unit: string; updated_at: string; user_id: string };
        Insert: { unit?: string; updated_at?: string; user_id?: string };
        Update: { unit?: string; updated_at?: string; user_id?: string };
        Relationships: [];
      };
      workout_sets: {
        Row: {
          created_at: string;
          done: boolean;
          exercise: string;
          exercise_position: number;
          form_video_path: string | null;
          progress_photo_url: string | null;
          id: string;
          record_id: string;
          reps: number;
          rpe: number | null;
          set_number: number;
          updated_at: string;
          user_id: string;
          weight: number;
          workout_date: string;
          workout_id: string;
          workout_name: string;
          workout_notes: string;
          workout_category: string | null;
          workout_summary: string;
        };
        Insert: {
          created_at?: string;
          done?: boolean;
          exercise: string;
          exercise_position?: number;
          form_video_path?: string | null;
          progress_photo_url?: string | null;
          id?: string;
          record_id?: string;
          reps: number;
          rpe?: number | null;
          set_number: number;
          updated_at?: string;
          user_id?: string;
          weight: number;
          workout_date?: string;
          workout_id: string;
          workout_name?: string;
          workout_notes?: string;
          workout_category?: string | null;
          workout_summary?: string;
        };
        Update: {
          created_at?: string;
          done?: boolean;
          exercise?: string;
          exercise_position?: number;
          form_video_path?: string | null;
          progress_photo_url?: string | null;
          id?: string;
          record_id?: string;
          reps?: number;
          rpe?: number | null;
          set_number?: number;
          updated_at?: string;
          user_id?: string;
          weight?: number;
          workout_date?: string;
          workout_id?: string;
          workout_name?: string;
          workout_notes?: string;
          workout_category?: string | null;
          workout_summary?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workout_sets_record_id_fkey";
            columns: ["record_id"];
            isOneToOne: false;
            referencedRelation: "personal_records";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      refresh_personal_record: {
        Args: { p_user: string; p_exercise: string };
        Returns: undefined;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
