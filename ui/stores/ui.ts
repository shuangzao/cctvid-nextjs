import { create } from 'zustand';

interface UiState {
    searchOpen: boolean;
    saveOpen: boolean;
    reportOpen: boolean;
    setSearchOpen: (open: boolean) => void;
    setSaveOpen: (open: boolean) => void;
    setReportOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
    searchOpen: false,
    saveOpen: false,
    reportOpen: false,
    setSearchOpen: (searchOpen) => set({ searchOpen }),
    setSaveOpen: (saveOpen) => set({ saveOpen }),
    setReportOpen: (reportOpen) => set({ reportOpen }),
}));
