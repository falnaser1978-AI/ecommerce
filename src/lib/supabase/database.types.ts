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
      workouts: {
        Row: {
          created_at: string;
          date: string;
          exercises: NonNullable<Json>;
          id: string;
          name: string;
          notes: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          date?: string;
          exercises?: NonNullable<Json>;
          id: string;
          name?: string;
          notes?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          date?: string;
          exercises?: NonNullable<Json>;
          id?: string;
          name?: string;
          notes?: string;
          updated_at?: string;
          user_id?: string;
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
