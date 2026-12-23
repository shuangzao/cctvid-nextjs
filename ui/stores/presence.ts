import { create } from 'zustand';

interface PresenceState {
    online: number | null;
    setOnline: (online: number | null) => void;
}

export const usePresenceStore = create<PresenceState>((set) => ({
    online: null,
    setOnline: (online) => set({ online }),
}));
