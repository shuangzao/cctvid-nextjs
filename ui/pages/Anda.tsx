'use client';
import { Bookmark, CircleUserRound, Github, History, Moon, Sun, MonitorSmartphone } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import CameraCard from '../components/CameraCard';
import ChannelAvatar from '../components/ChannelAvatar';
import { Skel, VideoGridSkeleton } from '../components/Skeletons';
import { useStatusMap } from '../components/status';
import AppLayout from '../layouts/AppLayout';
import {
    fetchHistoryIds,
    fetchSavedIds,
    localHistory,
    localSavedIds,
    mirrorSavedIds,
} from '../lib/social';
import { isSupabaseConfigured } from '../lib/supabase';
import { applyTheme, themeChoice, type ThemeChoice } from '../lib/theme-mode';
import type { Camera } from '../lib/types';
import { useAuthStore } from '../stores/auth';

/**
 * Halaman Anda ala YouTube: Tonton Nanti + Riwayat + pilihan tema.
 * Login GitHub → data dari akun Supabase (tersinkron antarperangkat).
 * Tanpa login / tanpa env Supabase → penyimpanan lokal HP ini, seperti
 * sebelumnya.
 */
export default function Anda({ totalCameras }: { totalCameras: number }) {
    const statusMap = useStatusMap();
    const authStatus = useAuthStore((s) => s.status);
    const user = useAuthStore((s) => s.user);
    const signInWithGitHub = useAuthStore((s) => s.signInWithGitHub);
    const [saved, setSaved] = useState<Camera[] | null>(null);
    const [history, setHistory] = useState<Camera[] | null>(null);
    const [theme, setTheme] = useState<ThemeChoice>('dark');

    const load = useCallback(async (ids: string[], set: (rows: Camera[]) => void) => {
        if (ids.length === 0) {
            set([]);
            return;
        }
        try {
            const res = await fetch(`/api/cameras?ids=${encodeURIComponent(ids.join(','))}&limit=200`);
            const data = await res.json();
            const rows = (data.cameras as Camera[]) ?? [];
            // Urutan mengikuti ids (terbaru dulu), bukan urutan API.
            const order = new Map(ids.map((id, i) => [id, i]));
            rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
            set(rows);
        } catch {
            set([]);
        }
    }, []);

    // Tampilkan data lokal dulu (instan), lalu timpa dengan data akun
    // begitu sesi login terbaca.
    useEffect(() => {
        setTheme(themeChoice());
        void load(localSavedIds(), setSaved);
        const historyIds = [...new Set(localHistory().map((h) => h.id))].slice(0, 60);
        void load(historyIds, setHistory);
    }, [load]);

    useEffect(() => {
        if (!user) return;
        let cancelled = false;
        void fetchSavedIds(user.id).then((ids) => {
            if (cancelled || ids === null) return;
            mirrorSavedIds(ids);
            void load(ids, setSaved);
        });
        void fetchHistoryIds(user.id).then((ids) => {
            if (cancelled || ids === null) return;
            void load(ids, setHistory);
        });
        return () => { cancelled = true; };
    }, [user, load]);

    const pickTheme = (choice: ThemeChoice) => {
        setTheme(choice);
        applyTheme(choice);
    };

    const section = (
        title: string,
        icon: React.ReactNode,
        rows: Camera[] | null,
        empty: string,
    ) => (
        <section style={{ marginTop: 32 }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16, fontWeight: 700, lineHeight: '22px', margin: '0 0 16px' }}>
                {icon} {title}
                {rows && rows.length > 0 && (
                    <span style={{ color: 'var(--yt-muted)', fontSize: 13, fontWeight: 400 }}>{rows.length} kamera</span>
                )}
            </h2>
            {rows === null ? (
                <VideoGridSkeleton count={4} />
            ) : rows.length === 0 ? (
                <p style={{ color: 'var(--yt-muted)', fontSize: 14, margin: 0 }}>{empty}</p>
            ) : (
                <div className="video-grid">
                    {rows.map((camera) => (
                        <CameraCard key={camera.id} camera={camera} statusMap={statusMap} />
                    ))}
                </div>
            )}
        </section>
    );

    const themeOptions: { key: ThemeChoice; label: string; icon: React.ReactNode }[] = [
        { key: 'dark', label: 'Gelap', icon: <Moon size={16} /> },
        { key: 'light', label: 'Terang', icon: <Sun size={16} /> },
        { key: 'system', label: 'Sistem', icon: <MonitorSmartphone size={16} /> },
    ];

    return (
        <AppLayout totalCameras={totalCameras}>
            <div className="page-wrap">
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                    {user?.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={user.avatarUrl}
                            alt=""
                            width={64}
                            height={64}
                            style={{ borderRadius: '50%', display: 'block' }}
                        />
                    ) : user ? (
                        <ChannelAvatar name={user.displayName || user.username || 'Anda'} size={64} />
                    ) : authStatus === 'loading' ? (
                        <Skel h={64} w="64px" radius={32} />
                    ) : (
                        <CircleUserRound size={64} strokeWidth={1.2} color="var(--yt-muted)" />
                    )}
                    <div style={{ minWidth: 0 }}>
                        <h1 style={{ fontSize: 20, fontWeight: 700, lineHeight: '28px', margin: 0 }}>
                            {user ? (user.displayName || user.username || 'Anda') : 'Anda'}
                        </h1>
                        {authStatus === 'loading' && !user ? (
                            <div aria-busy="true" aria-label="Memuat akun" style={{ display: 'grid', gap: 7, marginTop: 8 }}>
                                <Skel h={14} w="min(360px, 72vw)" radius={4} />
                                <Skel h={14} w="min(260px, 54vw)" radius={4} />
                            </div>
                        ) : (
                        <p style={{ color: 'var(--yt-muted)', fontSize: 14, margin: '4px 0 0' }}>
                            {user
                                ? `${user.username ? `@${user.username} · ` : ''}Tonton Nanti dan riwayat tersinkron akun GitHub ini.`
                                : isSupabaseConfigured
                                    ? 'Masuk dengan GitHub agar simpanan dan riwayat tersinkron antarperangkat.'
                                    : 'Tanpa login — simpanan dan riwayat hanya tersimpan di perangkat ini.'}
                        </p>
                        )}
                    </div>
                    {isSupabaseConfigured && authStatus === 'signed-out' && (
                        <button type="button" className="yt-pill" onClick={() => void signInWithGitHub()}>
                            <Github size={18} /> Masuk dengan GitHub
                        </button>
                    )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 24, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 14, fontWeight: 500, marginRight: 4 }}>Tema</span>
                    {themeOptions.map((option) => (
                        <button
                            key={option.key}
                            className={`yt-chip${theme === option.key ? ' active' : ''}`}
                            aria-pressed={theme === option.key}
                            onClick={() => pickTheme(option.key)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        >
                            {option.icon} {option.label}
                        </button>
                    ))}
                </div>

                {section('Tonton Nanti', <Bookmark size={20} />, saved,
                    'Belum ada kamera tersimpan. Ketuk menu ⋮ pada kartu lalu pilih Simpan ke Tonton Nanti.')}
                {section('Riwayat', <History size={20} />, history,
                    'Belum ada riwayat. Kamera yang kamu buka akan muncul di sini.')}
            </div>
        </AppLayout>
    );
}
