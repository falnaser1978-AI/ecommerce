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
          id: string;
          reps: number;
          set_number: number;
          updated_at: string;
          user_id: string;
          weight: number;
          workout_date: string;
          workout_id: string;
          workout_name: string;
          workout_notes: string;
        };
        Insert: {
          created_at?: string;
          done?: boolean;
          exercise: string;
          exercise_position?: number;
          id?: string;
          reps: number;
          set_number: number;
          updated_at?: string;
          user_id?: string;
          weight: number;
          workout_date?: string;
          workout_id: string;
          workout_name?: string;
          workout_notes?: string;
        };
        Update: {
          created_at?: string;
          done?: boolean;
          exercise?: string;
          exercise_position?: number;
          id?: string;
          reps?: number;
          set_number?: number;
          updated_at?: string;
          user_id?: string;
          weight?: number;
          workout_date?: string;
          workout_id?: string;
          workout_name?: string;
          workout_notes?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
