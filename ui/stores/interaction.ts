import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Tanpa login/channel: suka & simpan tersimpan lokal di HP pengguna,
// antarmuka store sama seperti versi existing agar UI tidak berubah.
export interface ReactionState { reaction: 'like' | 'dislike' | null; likes: number; dislikes: number }
interface InteractionState {
    reactions: Record<number, ReactionState>;
    saved: Record<number, boolean>;
    pending: Record<string, boolean>;
    seedReaction: (videoId: number, state: ReactionState) => void;
    seedSaved: (videoId: number, saved: boolean) => void;
    react: (videoId: number, kind: 'like' | 'dislike') => Promise<void>;
    toggleSaved: (videoId: number) => Promise<{ ok: boolean; message?: string }>;
}
export const useInteractionStore = create<InteractionState>()(
    persist((set, get) => ({
        reactions: {}, saved: {}, pending: {},
        seedReaction: (videoId, state) => set((s) => ({
            reactions: { ...s.reactions, [videoId]: { ...state, reaction: state.reaction ?? s.reactions[videoId]?.reaction ?? null } },
        })),
        seedSaved: (videoId, saved) => set((s) => ({ saved: { ...s.saved, [videoId]: saved } })),
        react: async (videoId, kind) => {
            const prev = get().reactions[videoId] ?? { reaction: null, likes: 0, dislikes: 0 };
            const next: ReactionState = { ...prev };
            if (prev.reaction === kind) { next.reaction = null; if (kind === 'like') next.likes = Math.max(0, prev.likes - 1); else next.dislikes = Math.max(0, prev.dislikes - 1); }
            else {
                if (prev.reaction === 'like') next.likes = Math.max(0, prev.likes - 1);
                if (prev.reaction === 'dislike') next.dislikes = Math.max(0, prev.dislikes - 1);
                next.reaction = kind; if (kind === 'like') next.likes += 1; else next.dislikes += 1;
            }
            set((s) => ({ reactions: { ...s.reactions, [videoId]: next } }));
        },
        toggleSaved: async (videoId) => {
            const prev = get().saved[videoId] ?? false;
            set((s) => ({ saved: { ...s.saved, [videoId]: !prev } }));
            return { ok: true };
        },
    }), { name: 'cctv-interactions', partialize: (s) => ({ reactions: s.reactions, saved: s.saved }) }),
);
