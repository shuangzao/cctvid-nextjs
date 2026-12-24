import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Client Supabase sisi browser saja (anon key + RLS, PKCE untuk OAuth).
 *
 * Tanpa NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY aplikasi
 * jalan persis seperti sebelumnya: mode lokal (localStorage), tanpa login,
 * tanpa komentar. Isi kedua env itu (Vercel → Settings → Environment
 * Variables, lihat README) untuk mengaktifkan login GitHub + sinkron akun.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
    if (!url || !anonKey) return null;
    if (!client) {
        client = createClient(url, anonKey, {
            auth: {
                flowType: 'pkce',
                // Tukar ?code= dari callback OAuth jadi sesi otomatis.
                detectSessionInUrl: true,
                persistSession: true,
                autoRefreshToken: true,
            },
        });
    }
    return client;
}
