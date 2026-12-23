import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface PlayerState {
    muted: boolean;
    volume: number;
    brightness: number;
    theater: boolean;
    speed: number;
    ambient: boolean;
    fit: 'contain' | 'cover';
    setMuted: (muted: boolean) => void;
    setVolume: (volume: number) => void;
    setBrightness: (brightness: number) => void;
    toggleTheater: () => void;
    setSpeed: (speed: number) => void;
    setAmbient: (ambient: boolean) => void;
    setFit: (fit: 'contain' | 'cover') => void;
}

export const usePlayerStore = create<PlayerState>()(
    persist(
        (set) => ({
            // Volume player 100% secara bawaan: tombol volume fisik HP yang
            // jadi master. Browser tidak memberi akses membaca volume sistem,
            // jadi volume elemen di bawah 100% hanya meredam tombol fisik.
            muted: false,
            volume: 1,
            brightness: 1,
            theater: false,
            speed: 1,
            ambient: true,
            fit: 'contain',
            setMuted: (muted) => set({ muted }),
            setVolume: (volume) => set({ volume, muted: volume === 0 }),
            setBrightness: (brightness) => set({ brightness }),
            toggleTheater: () => set((s) => ({ theater: !s.theater })),
            setSpeed: (speed) => set({ speed }),
            setAmbient: (ambient) => set({ ambient }),
            setFit: (fit) => set({ fit }),
        }),
        {
            name: 'cctv-player',
            // v1: volume lama (bawaan 80%) direset ke 100% agar sinkron
            // dengan tombol volume fisik; pilihan bisu pengguna diingat.
            version: 1,
            migrate: (persisted, version) => {
                const state = persisted as Partial<PlayerState>;
                if (version < 1) state.volume = 1;
                return state as PlayerState;
            },
            partialize: (s) => ({
                muted: s.muted,
                volume: s.volume,
                brightness: s.brightness,
                theater: s.theater,
                speed: s.speed,
                ambient: s.ambient,
                fit: s.fit,
            }),
        },
    ),
);
