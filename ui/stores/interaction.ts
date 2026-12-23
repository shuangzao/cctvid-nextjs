import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api, guestId } from '../lib/types';
import { useAuthStore } from './auth';

export interface ReactionState {
    reaction: 'like' | 'dislike' | null;
    likes: number;
    dislikes: number;
}

export interface SubscriptionState {
    subscribed: boolean;
    count: number;
}

interface InteractionState {
    reactions: Record<number, ReactionState>;
    subscriptions: Record<number, SubscriptionState>;
    saved: Record<number, boolean>;
    /** Kunci request berjalan (react:1/sub:2/save:3) — dedup klik cepat. */
    pending: Record<string, boolean>;
    seedReaction: (videoId: number, state: ReactionState) => void;
    seedSubscription: (channel_id: number, state: SubscriptionState) => void;
    seedSaved: (videoId: number, saved: boolean) => void;
    react: (videoId: number, kind: 'like' | 'dislike') => Promise<void>;
    toggleSubscribe: (channel_id: number) => Promise<{ ok: boolean; message?: string }>;
    toggleSaved: (videoId: number) => Promise<{ ok: boolean; message?: string }>;
}

function actorId(): string {
    const user = useAuthStore.getState().user;
    return user ? `user:${user.id}` : guestId();
}

export const useInteractionStore = create<InteractionState>()(
    persist(
        (set, get) => ({
            reactions: {},
            subscriptions: {},
            saved: {},
            pending: {},

            seedReaction: (videoId, state) =>
                set((s) => {
                    const existing = s.reactions[videoId];
                    // Reaksi tamu tersimpan lokal menang bila server tidak tahu (reaction null dari server).
                    const merged: ReactionState = {
                        likes: state.likes,
                        dislikes: state.dislikes,
                        reaction: state.reaction ?? existing?.reaction ?? null,
                    };
                    return { reactions: { ...s.reactions, [videoId]: merged } };
                }),

            seedSubscription: (channelId, state) =>
                set((s) => ({ subscriptions: { ...s.subscriptions, [channelId]: state } })),

            seedSaved: (videoId, saved) =>
                set((s) => ({ saved: { ...s.saved, [videoId]: saved } })),

            react: async (videoId, kind) => {
                const key = `react:${videoId}`;
                if (get().pending[key]) return;
                set((s) => ({ pending: { ...s.pending, [key]: true } }));
                const prev: ReactionState = get().reactions[videoId] ?? { reaction: null, likes: 0, dislikes: 0 };
                const optimistic: ReactionState = { ...prev };
                if (prev.reaction === kind) {
                    optimistic.reaction = null;
                    if (kind === 'like') optimistic.likes = Math.max(0, prev.likes - 1);
                    else optimistic.dislikes = Math.max(0, prev.dislikes - 1);
                } else {
                    if (prev.reaction === 'like') optimistic.likes = Math.max(0, prev.likes - 1);
                    if (prev.reaction === 'dislike') optimistic.dislikes = Math.max(0, prev.dislikes - 1);
                    optimistic.reaction = kind;
                    if (kind === 'like') optimistic.likes += 1;
                    else optimistic.dislikes += 1;
                }
                set((s) => ({ reactions: { ...s.reactions, [videoId]: optimistic } }));
                try {
                    const res = await api(`/api/videos/${videoId}/react`, {
                        method: 'POST',
                        body: JSON.stringify({ guest_id: actorId(), reaction: optimistic.reaction ?? 'none' }),
                    });
                    const data = await res.json();
                    if (!data.ok) throw new Error(data.message ?? 'gagal');
                    set((s) => ({
                        reactions: {
                            ...s.reactions,
                            [videoId]: { reaction: data.reaction, likes: data.likeCount, dislikes: data.dislikeCount },
                        },
                    }));
                } catch {
                    // Rollback ke keadaan sebelum klik.
                    set((s) => ({ reactions: { ...s.reactions, [videoId]: prev } }));
                } finally {
                    set((s) => ({ pending: { ...s.pending, [key]: false } }));
                }
            },

            toggleSubscribe: async (channelId) => {
                const key = `sub:${channelId}`;
                if (get().pending[key]) return { ok: true };
                set((s) => ({ pending: { ...s.pending, [key]: true } }));
                const prev: SubscriptionState = get().subscriptions[channelId] ?? { subscribed: false, count: 0 };
                const optimistic: SubscriptionState = {
                    subscribed: !prev.subscribed,
                    count: Math.max(0, prev.count + (prev.subscribed ? -1 : 1)),
                };
                set((s) => ({ subscriptions: { ...s.subscriptions, [channelId]: optimistic } }));
                try {
                    const res = await api(`/api/channels/${channelId}/subscribe`, { method: 'POST', body: JSON.stringify({ subscribed: optimistic.subscribed }) });
                    const data = await res.json();
                    if (!data.ok) throw new Error(data.message ?? 'Silakan masuk dulu.');
                    set((s) => ({
                        subscriptions: {
                            ...s.subscriptions,
                            [channelId]: { subscribed: data.subscribed, count: data.subscriberCount ?? optimistic.count },
                        },
                    }));
                    return { ok: true };
                } catch (e) {
                    set((s) => ({ subscriptions: { ...s.subscriptions, [channelId]: prev } }));
                    return { ok: false, message: e instanceof Error ? e.message : 'Silakan masuk dulu.' };
                } finally {
                    set((s) => ({ pending: { ...s.pending, [key]: false } }));
                }
            },

            toggleSaved: async (videoId) => {
                const key = `save:${videoId}`;
                if (get().pending[key]) return { ok: true };
                set((s) => ({ pending: { ...s.pending, [key]: true } }));
                const prev = get().saved[videoId] ?? false;
                set((s) => ({ saved: { ...s.saved, [videoId]: !prev } }));
                try {
                    const res = await api(`/api/videos/${videoId}/watch-later`, { method: 'POST', body: JSON.stringify({ saved: !prev }) });
                    const data = await res.json();
                    if (!data.ok) throw new Error(data.message ?? 'Silakan masuk dulu.');
                    set((s) => ({ saved: { ...s.saved, [videoId]: data.saved } }));
                    return { ok: true };
                } catch (e) {
                    set((s) => ({ saved: { ...s.saved, [videoId]: prev } }));
                    return { ok: false, message: e instanceof Error ? e.message : 'Silakan masuk dulu.' };
                } finally {
                    set((s) => ({ pending: { ...s.pending, [key]: false } }));
                }
            },
        }),
        {
            name: 'cctv-interactions',
            partialize: (s) => ({ reactions: s.reactions }),
        },
    ),
);
