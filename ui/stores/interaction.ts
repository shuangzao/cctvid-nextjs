import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { setLocalSaved, setRemoteReaction, setRemoteSaved, type ReactionKind } from '../lib/social';
import { useAuthStore } from './auth';

// Suka & simpan per kamera (kunci: slug kamera).
// - Login GitHub: tersimpan di Supabase (tersinkron akun), localStorage
//   jadi cermin. Gagal kirim → keadaan dikembalikan seperti semula.
// - Tanpa login / tanpa env Supabase: lokal saja, seperti sebelumnya.
export interface ReactionState { reaction: ReactionKind | null; likes: number; dislikes: number }
interface InteractionState {
    reactions: Record<string, ReactionState>;
    saved: Record<string, boolean>;
    pending: Record<string, boolean>;
    /** Isi keadaan awal. Tanpa force, keadaan lokal yang sudah ada dipertahankan. */
    seedReaction: (cameraId: string, state: ReactionState, force?: boolean) => void;
    seedSaved: (cameraId: string, saved: boolean) => void;
    react: (cameraId: string, kind: ReactionKind) => Promise<void>;
    toggleSaved: (cameraId: string) => Promise<{ ok: boolean; message?: string }>;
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
            return { reactions: { ...s.reactions, [cameraId]: state } };
        }),
        seedSaved: (cameraId, saved) => set((s) => ({ saved: { ...s.saved, [cameraId]: saved } })),
        react: async (cameraId, kind) => {
            const prev = get().reactions[cameraId] ?? { reaction: null, likes: 0, dislikes: 0 };
            const next = nextReaction(prev, kind);
            set((s) => ({ reactions: { ...s.reactions, [cameraId]: next } }));
            const user = useAuthStore.getState().user;
            if (!user) return; // mode lokal: cukup di perangkat ini
            const ok = await setRemoteReaction(cameraId, user.id, next.reaction);
            if (!ok) {
                // Kembalikan hanya bila pengguna belum menekan lagi.
                set((s) => (s.reactions[cameraId] === next
                    ? { reactions: { ...s.reactions, [cameraId]: prev } }
                    : s));
            }
        },
        toggleSaved: async (cameraId) => {
            const prev = get().saved[cameraId] ?? false;
            const next = !prev;
            set((s) => ({ saved: { ...s.saved, [cameraId]: next } }));
            setLocalSaved(cameraId, next);
            const user = useAuthStore.getState().user;
            if (!user) return { ok: true };
            const ok = await setRemoteSaved(cameraId, user.id, next);
            if (!ok) {
                set((s) => ({ saved: { ...s.saved, [cameraId]: prev } }));
                setLocalSaved(cameraId, prev);
                return { ok: false, message: 'Gagal menyimpan ke akun. Periksa koneksi lalu coba lagi.' };
            }
            return { ok: true };
        },
    }), { name: 'cctv-interactions', partialize: (s) => ({ reactions: s.reactions, saved: s.saved }) }),
);
