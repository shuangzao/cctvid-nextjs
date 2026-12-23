export type ThemeChoice = 'dark' | 'light' | 'system';
export type ThemeMode = 'dark' | 'light';

const KEY = 'cctv-theme';

export function themeChoice(): ThemeChoice {
    try {
        const saved = localStorage.getItem(KEY);
        if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch { /* abaikan */ }
    return 'dark';
}

export function resolveTheme(choice: ThemeChoice): ThemeMode {
    if (choice === 'system') {
        return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    return choice;
}

export function applyTheme(choice: ThemeChoice): ThemeMode {
    const mode = resolveTheme(choice);
    document.documentElement.dataset.theme = mode;
    try { localStorage.setItem(KEY, choice); } catch { /* abaikan */ }
    window.dispatchEvent(new CustomEvent('cctv-theme', { detail: mode }));
    return mode;
}

export function initTheme(): ThemeMode {
    const choice = themeChoice();
    const mode = applyTheme(choice);
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
        if (themeChoice() === 'system') applyTheme('system');
    });
    return mode;
}
