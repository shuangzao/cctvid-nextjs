import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';
import { ensureProfile, syncLocalToAccount, type ProfileInfo } from '../lib/social';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';

/**
 * Sesi login GitHub (Supabase Auth, PKCE, client-side saja).
 *
 * status:
 * - 'disabled'   env Supabase belum diisi → mode lokal, UI login disembunyikan
 * - 'loading'    sesi awal sedang dibaca
 * - 'signed-in'  user terisi
 * - 'signed-out' Supabase aktif tapi belum login
 */
export type AuthStatus = 'disabled' | 'loading' | 'signed-in' | 'signed-out';

interface AuthState {
    status: AuthStatus;
    user: ProfileInfo | null;
    init: () => void;
    signInWithGitHub: () => Promise<boolean>;
    signOut: () => Promise<void>;
}

function profileFromSession(session: Session | null): ProfileInfo | null {
    const user = session?.user;
    if (!user) return null;
    const meta = user.user_metadata ?? {};
    const username = (meta.user_name ?? meta.preferred_username ?? null) as string | null;
    return {
        id: user.id,
        username,
        displayName: (meta.full_name ?? meta.name ?? username ?? null) as string | null,
        avatarUrl: (meta.avatar_url ?? null) as string | null,
    };
}

let initStarted = false;
let syncedUserId: string | null = null;

export const useAuthStore = create<AuthState>()((set, get) => {
    const applySession = (session: Session | null) => {
        const user = profileFromSession(session);
        set({ user, status: user ? 'signed-in' : 'signed-out' });
        if (user && syncedUserId !== user.id) {
            syncedUserId = user.id;
            // Profil dulu (foreign key), baru unggah data lokal lama.
            void ensureProfile(user).then(() => syncLocalToAccount(user.id));
        }
        if (!user) syncedUserId = null;
    };

    return {
        status: isSupabaseConfigured ? 'loading' : 'disabled',
        user: null,

        init: () => {
            const supabase = getSupabase();
            if (!supabase) {
                set({ status: 'disabled', user: null });
                return;
            }
            if (initStarted) return;
            initStarted = true;
            // detectSessionInUrl menukar ?code= callback OAuth di sini.
            void supabase.auth.getSession().then(({ data }) => applySession(data.session));
            supabase.auth.onAuthStateChange((_event, session) => applySession(session));
        },

        signInWithGitHub: async () => {
            const supabase = getSupabase();
            if (!supabase) return false;
            // Kembali ke halaman yang sama setelah OAuth, query ikut
            // (filter Beranda tidak hilang). Redirect URL ini harus
            // terdaftar di Supabase → Authentication → URL Configuration.
            const redirectTo = `${window.location.origin}${window.location.pathname}${window.location.search}`;
            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'github',
                options: { redirectTo },
            });
            if (error) console.warn('[cctvid] gagal memulai login GitHub:', error.message);
            return !error;
        },

        signOut: async () => {
            const supabase = getSupabase();
            if (!supabase) return;
            await supabase.auth.signOut();
            if (get().status !== 'disabled') set({ user: null, status: 'signed-out' });
        },
    };
});
