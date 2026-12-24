'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    ArrowLeft,
    BarChart3,
    CircleUserRound,
    Clapperboard,
    Compass,
    Home,
    Menu,
    Mic,
    Play,
    Plus,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { startLoadingBar } from '../components/LoadingBar';
import ChannelAvatar from '../components/ChannelAvatar';
import type { Camera } from '../lib/types';
import { useUiStore } from '../stores/ui';


const GUIDE = [
    { href: '/', label: 'Beranda', icon: Home, match: (p: string) => p === '/' },
    { href: '/wilayah', label: 'Explore', icon: Compass, match: (p: string) => p.startsWith('/wilayah') },
    { href: '/?filter=bersuara', label: 'Ada suara', icon: BarChart3, match: (_p: string) => false },
    { href: '/?filter=media', label: 'Media', icon: Clapperboard, match: (_p: string) => false },
    { href: '/anda', label: 'Anda', icon: CircleUserRound, match: (p: string) => p.startsWith('/anda') },
];

export default function AppLayout({ children, totalCameras = 0 }: { children: ReactNode; totalCameras?: number }) {
    const router = useRouter();
    const path = usePathname() || '/';
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<Camera[]>([]);
    const [open, setOpen] = useState(false);
    const [activeIdx, setActiveIdx] = useState(-1);
    const [searchLoading, setSearchLoading] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const searchOpen = useUiStore((s) => s.searchOpen);
    const setSearchOpen = useUiStore((s) => s.setSearchOpen);
    const online: number | null = null;
    const boxRef = useRef<HTMLDivElement>(null);


    useEffect(() => {
        const close = (event: MouseEvent) => {
            if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener('click', close);
        return () => document.removeEventListener('click', close);
    }, []);

    const searchTimer = useRef<number | undefined>(undefined);
    const searchAbort = useRef<AbortController | null>(null);
    const search = (value: string) => {
        setQuery(value);
        setActiveIdx(-1);
        window.clearTimeout(searchTimer.current);
        searchAbort.current?.abort();
        if (value.trim().length < 2) {
            setResults([]);
            setOpen(false);
            setSearchLoading(false);
            return;
        }
        setSearchLoading(true);
        setOpen(true);
        searchTimer.current = window.setTimeout(async () => {
            const controller = new AbortController();
            searchAbort.current = controller;
            try {
                const res = await fetch(`/api/search?q=${encodeURIComponent(value.trim())}`, {
                    signal: controller.signal,
                });
                const data = await res.json();
                setResults((data.cameras as Camera[]).slice(0, 24));
                setActiveIdx(-1);
                setOpen(true);
            } catch {
                /* dibatalkan ketikan berikutnya */
            } finally {
                if (searchAbort.current === controller) setSearchLoading(false);
            }
        }, 250);
    };

    const goResults = () => {
        if (query.trim().length < 2) return;
        setOpen(false);
        setSearchOpen(false);
        startLoadingBar();
        router.push(`/results?search_query=${encodeURIComponent(query.trim())}`);
    };

    const pickResult = (idx: number) => {
        const camera = results[idx];
        if (!camera) {
            goResults();
            return;
        }
        setOpen(false);
        setSearchOpen(false);
        startLoadingBar();
        router.push(`/watch/${camera.id}`);
    };

    // Navigasi keyboard ala YouTube: panah/Page/Home/End menggerakkan sorotan
    // di dalam dropdown (scroll hanya di dropdown), Enter memilih, Esc menutup.
    const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        const total = results.length + 1; // + baris "Lihat semua hasil"
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) {
                if (results.length > 0) setOpen(true);
                return;
            }
            const delta = e.key === 'ArrowDown' ? 1 : -1;
            setActiveIdx((prev) => {
                const next = prev + delta;
                if (next < -1) return total - 1;
                if (next >= total) return -1;
                return next;
            });
        } else if (e.key === 'PageDown' || e.key === 'PageUp') {
            e.preventDefault();
            if (!open) return;
            const delta = e.key === 'PageDown' ? 8 : -8;
            setActiveIdx((prev) => Math.min(total - 1, Math.max(0, (prev < 0 ? 0 : prev) + delta)));
        } else if (e.key === 'Home' && open) {
            e.preventDefault();
            setActiveIdx(0);
        } else if (e.key === 'End' && open) {
            e.preventDefault();
            setActiveIdx(total - 1);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (open && activeIdx >= 0 && activeIdx < results.length) pickResult(activeIdx);
            else goResults();
        } else if (e.key === 'Escape') {
            setOpen(false);
            setActiveIdx(-1);
        } else if (e.key === 'Tab') {
            setOpen(false);
        }
    };

    // Sorotan keyboard selalu terlihat: scroll hanya di dalam dropdown.
    useEffect(() => {
        if (!open || activeIdx < 0) return;
        dropdownRef.current?.querySelector(`[data-search-idx="${activeIdx}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [activeIdx, open]);

    const highlight = (text: string) => {
        const q = query.trim().toLowerCase();
        const lower = text.toLowerCase();
        const at = q ? lower.indexOf(q) : -1;
        if (at < 0) return lower;
        return (
            <>
                {lower.slice(0, at)}
                <b>{lower.slice(at, at + q.length)}</b>
                {lower.slice(at + q.length)}
            </>
        );
    };

    const voiceSearch = () => {
        const Recognition = (
            window as unknown as {
                webkitSpeechRecognition?: new () => {
                    lang: string;
                    onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void;
                    start: () => void;
                };
            }
        ).webkitSpeechRecognition;
        if (!Recognition) return;
        const recognition = new Recognition();
        recognition.lang = 'id-ID';
        recognition.onresult = (event) => search(event.results[0][0].transcript);
        recognition.start();
    };

    return (
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            <header
                className={`yt-header${searchOpen ? ' search-open' : ''}`}
                style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 50,
                    background: 'var(--yt-bg)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '0 16px',
                    height: 56,
                }}
            >
                <button className="yt-icon-btn yt-desktop-only yt-header-hide" aria-label="Menu">
                    <Menu size={20} />
                </button>
                <Link
                   
                    href="/"
                    className="yt-header-hide"
                    style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0, padding: '0 6px' }}
                >
                    <span
                        style={{
                            background: 'var(--yt-red)',
                            borderRadius: 6,
                            width: 30,
                            height: 21,
                            display: 'grid',
                            placeItems: 'center',
                        }}
                    >
                        <Play size={13} color="#fff" fill="#fff" />
                    </span>
                    <span style={{ fontWeight: 700, fontSize: 18, letterSpacing: -0.8, whiteSpace: 'nowrap' }}>
                        CCTV<span style={{ fontWeight: 400 }}>ID</span>
                    </span>
                    <sup style={{ fontSize: 10, color: 'var(--yt-muted)', marginLeft: 1 }}>ID</sup>
                </Link>

                <div ref={boxRef} className={`yt-search-wrap${searchOpen ? ' open' : ''}`}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                            className="yt-icon-btn yt-header-back"
                            aria-label="Kembali"
                            onClick={() => {
                                setSearchOpen(false);
                                setOpen(false);
                            }}
                        >
                            <ArrowLeft size={21} />
                        </button>
                        <div style={{ display: 'flex', flex: 1, minWidth: 0, position: 'relative' }}>
                            <input
                                ref={inputRef}
                                className="yt-input yt-search-input"
                                style={{
                                    borderRadius: '40px 0 0 40px',
                                    background: 'var(--yt-bg)',
                                    paddingRight: query ? 36 : undefined,
                                }}
                                placeholder="Telusuri"
                                value={query}
                                onChange={(e) => search(e.target.value)}
                                onKeyDown={onSearchKeyDown}
                                onFocus={() => {
                                    if (results.length > 0 || query.trim().length >= 2) setOpen(true);
                                }}
                                aria-label="Telusuri kamera"
                                role="combobox"
                                aria-expanded={open}
                                aria-controls="yt-search-listbox"
                                aria-activedescendant={activeIdx >= 0 ? `yt-search-option-${activeIdx}` : undefined}
                                aria-autocomplete="list"
                                autoComplete="off"
                            />
                            {query && (
                                <button
                                    aria-label="Hapus pencarian"
                                    onClick={() => {
                                        search('');
                                        inputRef.current?.focus();
                                    }}
                                    style={{
                                        position: 'absolute',
                                        right: 68,
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        background: 'transparent',
                                        border: 0,
                                        color: 'var(--yt-text)',
                                        cursor: 'pointer',
                                        display: 'grid',
                                        placeItems: 'center',
                                        width: 32,
                                        height: 32,
                                        borderRadius: '50%',
                                    }}
                                >
                                    <X size={19} />
                                </button>
                            )}
                            <button
                                aria-label="Telusuri"
                                onClick={goResults}
                                style={{
                                    background: 'var(--yt-surface-2)',
                                    border: '1px solid var(--yt-border)',
                                    borderLeft: 0,
                                    borderRadius: '0 40px 40px 0',
                                    width: 64,
                                    cursor: 'pointer',
                                    color: 'var(--yt-text)',
                                    display: 'grid',
                                    placeItems: 'center',
                                    flexShrink: 0,
                                }}
                            >
                                <Search size={20} />
                            </button>
                        </div>
                        <button
                            className="yt-icon-btn"
                            aria-label="Telusuri dengan suara"
                            onClick={voiceSearch}
                            style={{ background: 'var(--yt-surface-2)' }}
                        >
                            <Mic size={19} />
                        </button>
                    </div>
                    {open && query.trim().length >= 2 && (
                        <div
                            ref={dropdownRef}
                            id="yt-search-listbox"
                            role="listbox"
                            aria-label="Rekomendasi pencarian"
                            className="yt-search-dropdown"
                        >
                            {searchLoading && results.length === 0 && <div className="yt-search-empty">Mencari…</div>}
                            {!searchLoading && results.length === 0 && (
                                <div className="yt-search-empty">Tidak ada kamera cocok untuk “{query.trim()}”</div>
                            )}
                            {results.map((camera, idx) => (
                                <Link
                                    key={camera.id}
                                    id={`yt-search-option-${idx}`}
                                    data-search-idx={idx}
                                    role="option"
                                    aria-selected={activeIdx === idx}
                                    href={`/watch/${camera.id}`}
                                    className={`yt-search-item${activeIdx === idx ? ' active' : ''}`}
                                    onMouseEnter={() => setActiveIdx(idx)}
                                    onClick={() => {
                                        setOpen(false);
                                        setSearchOpen(false);
                                    }}
                                >
                                    <Search size={18} color="var(--yt-muted)" style={{ flexShrink: 0 }} />
                                    <span style={{ minWidth: 0 }}>
                                        <span className="yt-search-item-name">{highlight(camera.nama)}</span>
                                        <span className="yt-search-item-sub">{camera.wilayah}</span>
                                    </span>
                                </Link>
                            ))}
                            {results.length > 0 && (
                                <div
                                    id={`yt-search-option-${results.length}`}
                                    data-search-idx={results.length}
                                    role="option"
                                    aria-selected={activeIdx === results.length}
                                    className={`yt-search-footer${activeIdx === results.length ? ' active' : ''}`}
                                    onMouseEnter={() => setActiveIdx(results.length)}
                                    onClick={goResults}
                                >
                                    <Search size={18} color="var(--yt-muted)" style={{ flexShrink: 0 }} />
                                    Lihat semua hasil untuk “{query.trim()}”
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <span style={{ flex: 1 }} className="yt-mobile-only yt-header-hide" />
                <button
                    className="yt-icon-btn yt-mobile-only yt-header-hide"
                    aria-label="Telusuri"
                    onClick={() => setSearchOpen(true)}
                >
                    <Search size={21} />
                </button>
                {online !== null && (
                    <span
                        title="Pengunjung sedang online"
                        className="yt-desktop-only"
                        style={{
                            alignItems: 'center',
                            gap: 6,
                            fontSize: 13,
                            color: 'var(--yt-muted)',
                            marginRight: 4,
                        }}
                    >
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--yt-green)' }} />
                        {online} online
                    </span>
                )}
                <Link href="/?filter=bersuara" className="yt-pill yt-desktop-only"
                    onClick={() => window.setTimeout(() => window.dispatchEvent(new Event('cctvid-filter-nav')), 0)}>
                    <Plus size={20} /> Ada suara
                </Link>
            </header>

            {!path.startsWith('/watch') && (
                <nav className="yt-guide" aria-label="Navigasi utama">
                    {GUIDE.map((item) => (
                        <Link key={item.href} href={item.href} className={item.match(path) ? 'active' : ''}
                            onClick={() => window.setTimeout(() => window.dispatchEvent(new Event('cctvid-filter-nav')), 0)}>
                            <item.icon size={21} strokeWidth={item.match(path) ? 2.4 : 1.8} />
                            {item.label}
                        </Link>
                    ))}
                </nav>
            )}

            <div
                className="yt-main"
                style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    ...(path.startsWith('/watch') ? { marginLeft: 0 } : {}),
                }}
            >
                <main style={{ flex: 1 }}>{children}</main>
                <footer
                    style={{
                        padding: '24px 24px 32px',
                        color: 'var(--yt-muted)',
                        fontSize: 13,
                        borderTop: '1px solid var(--yt-border)',
                    }}
                >
                    {totalCameras} kamera publik · Dishub/ATCS, tol, media, TV, dan radio · Tanpa login
                </footer>
            </div>

            <nav className="yt-bottomnav" aria-label="Navigasi bawah">
                {GUIDE.slice(0, 2).map((item) => (
                    <Link key={item.href} href={item.href} className={item.match(path) ? 'active' : ''}
                        onClick={() => window.setTimeout(() => window.dispatchEvent(new Event('cctvid-filter-nav')), 0)}>
                        <item.icon size={21} strokeWidth={item.match(path) ? 2.4 : 1.8} />
                        {item.label}
                    </Link>
                ))}
                <Link href="/?filter=bersuara" aria-label="Ada suara"
                    onClick={() => window.setTimeout(() => window.dispatchEvent(new Event('cctvid-filter-nav')), 0)}>
                    <span
                        style={{
                            border: '2px solid var(--yt-text)',
                            borderRadius: '50%',
                            width: 26,
                            height: 26,
                            display: 'grid',
                            placeItems: 'center',
                        }}
                    >
                        <Plus size={17} />
                    </span>
                    Suara
                </Link>
                {GUIDE.slice(3).map((item) => (
                    <Link key={item.href} href={item.href} className={item.match(path) ? 'active' : ''}
                        onClick={() => window.setTimeout(() => window.dispatchEvent(new Event('cctvid-filter-nav')), 0)}>
                        <item.icon size={21} strokeWidth={item.match(path) ? 2.4 : 1.8} />
                        {item.label}
                    </Link>
                ))}
            </nav>
        </div>
    );
}
