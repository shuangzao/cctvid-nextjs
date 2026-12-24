import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { setLocalSaved, setRemoteReaction, setRemoteSaved, type ReactionKind } from '../lib/social';
import { useAuthStore } from './auth';

// Suka & simpan per kamera (kunci: slug kamera), guard ala YouTube:
// - Supabase aktif + belum login → TIDAK disimpan lokal palsu;
//   pemanggil membuka sheet "Masuk dulu" (needsLogin).
// - Login GitHub → Supabase (tersinkron akun), localStorage cermin
//   untuk simpan. Gagal kirim → keadaan dikembalikan + pesan.
// - Tanpa env Supabase (mode lokal) → lokal saja seperti sebelumnya.
// Anti dobel/race: satu aksi per kamera berjalan; ketukan berikutnya
// selama pending diabaikan, jadi urutan tulis ke server tidak kacau.
export interface ReactionState { reaction: ReactionKind | null; likes: number; dislikes: number }
export interface ActionResult { ok: boolean; needsLogin?: boolean; message?: string }
interface InteractionState {
    reactions: Record<string, ReactionState>;
    saved: Record<string, boolean>;
    pending: Record<string, boolean>;
    /** Isi keadaan awal. Tanpa force, keadaan lokal yang sudah ada dipertahankan. */
    seedReaction: (cameraId: string, state: ReactionState, force?: boolean) => void;
    seedSaved: (cameraId: string, saved: boolean) => void;
    react: (cameraId: string, kind: ReactionKind) => Promise<ActionResult>;
    toggleSaved: (cameraId: string) => Promise<ActionResult>;
    /** Keluar akun: reaksi "milik saya" tidak boleh bocor ke tamu/akun lain. */
    clearReactions: () => void;
}

function nextReaction(prev: ReactionState, kind: ReactionKind): ReactionState {
    const next: ReactionState = { ...prev };
    if (prev.reaction === kind) {
        next.reaction = null;
        if (kind === 'like') next.likes = Math.max(0, prev.likes - 1);
        else next.dislikes = Math.max(0, prev.dislikes - 1);
    } else {
        if (prev.reaction === 'like') next.likes = Math.max(0, prev.likes - 1);
        if (prev.reaction === 'dislike') next.dislikes = Math.max(0, prev.dislikes - 1);
        next.reaction = kind;
        if (kind === 'like') next.likes += 1;
        else next.dislikes += 1;
    }
    return next;
}

export const useInteractionStore = create<InteractionState>()(
    persist((set, get) => ({
        reactions: {}, saved: {}, pending: {},
        seedReaction: (cameraId, state, force = false) => set((s) => {
            if (!force && s.reactions[cameraId]) return s;
            // Ringkasan server yang datang terlambat tidak boleh
            // menimpa ketukan yang sedang dikirim.
            if (s.pending[`react:${cameraId}`]) return s;
            return { reactions: { ...s.reactions, [cameraId]: state } };
        }),
        seedSaved: (cameraId, saved) => set((s) => (
            s.pending[`save:${cameraId}`] ? s : { saved: { ...s.saved, [cameraId]: saved } }
        )),
        clearReactions: () => set((s) => ({
            reactions: Object.fromEntries(
                Object.entries(s.reactions).map(([id, r]) => [id, { ...r, reaction: null }]),
            ),
        })),
        react: async (cameraId, kind) => {
            const key = `react:${cameraId}`;
            if (get().pending[key]) return { ok: false };
            const auth = useAuthStore.getState();
            if (auth.status === 'loading') return { ok: false, message: 'Memuat akun…' };
            if (auth.status === 'signed-out' || (auth.status === 'signed-in' && !auth.user)) {
                return { ok: false, needsLogin: true };
            }
            const prev = get().reactions[cameraId] ?? { reaction: null, likes: 0, dislikes: 0 };
            const next = nextReaction(prev, kind);
            set((s) => ({
                reactions: { ...s.reactions, [cameraId]: next },
                pending: { ...s.pending, [key]: true },
            }));
            try {
                if (!auth.user) return { ok: true }; // mode lokal tanpa env
                const ok = await setRemoteReaction(cameraId, auth.user, next.reaction);
                if (!ok) {
                    set((s) => (s.reactions[cameraId] === next
                        ? { reactions: { ...s.reactions, [cameraId]: prev } }
                        : s));
                    return { ok: false, message: 'Reaksi gagal tersimpan. Periksa koneksi lalu coba lagi.' };
                }
                return { ok: true };
            } finally {
                set((s) => ({ pending: { ...s.pending, [key]: false } }));
            }
        },
        toggleSaved: async (cameraId) => {
            const key = `save:${cameraId}`;
            if (get().pending[key]) return { ok: false };
            const auth = useAuthStore.getState();
            if (auth.status === 'loading') return { ok: false, message: 'Memuat akun…' };
            if (auth.status === 'signed-out' || (auth.status === 'signed-in' && !auth.user)) {
                return { ok: false, needsLogin: true };
            }
            const prev = get().saved[cameraId] ?? false;
            const next = !prev;
            set((s) => ({
                saved: { ...s.saved, [cameraId]: next },
                pending: { ...s.pending, [key]: true },
            }));
            setLocalSaved(cameraId, next);
            try {
                if (!auth.user) return { ok: true }; // mode lokal tanpa env
                const ok = await setRemoteSaved(cameraId, auth.user, next);
                if (!ok) {
                    set((s) => ({ saved: { ...s.saved, [cameraId]: prev } }));
                    setLocalSaved(cameraId, prev);
                    return { ok: false, message: 'Gagal menyimpan ke akun. Periksa koneksi lalu coba lagi.' };
                }
                return { ok: true };
            } finally {
                set((s) => ({ pending: { ...s.pending, [key]: false } }));
            }
        },
    }), { name: 'cctv-interactions', partialize: (s) => ({ reactions: s.reactions, saved: s.saved }) }),
);
