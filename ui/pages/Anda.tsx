'use client';
import { Bookmark, CircleUserRound, History, Moon, Sun, MonitorSmartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import CameraCard from '../components/CameraCard';
import { VideoGridSkeleton } from '../components/Skeletons';
import { useStatusMap } from '../components/status';
import AppLayout from '../layouts/AppLayout';
import { applyTheme, themeChoice, type ThemeChoice } from '../lib/theme-mode';
import type { Camera } from '../lib/types';

/**
 * Halaman Anda ala YouTube, tanpa login: Tonton Nanti + Riwayat dari
 * penyimpanan lokal HP ini, dan pilihan tema. Ini pengganti menu profil
 * yang sebelumnya salah label "Media" (redundan dengan menu Media).
 */
export default function Anda({ totalCameras }: { totalCameras: number }) {
    const statusMap = useStatusMap();
    const [saved, setSaved] = useState<Camera[] | null>(null);
    const [history, setHistory] = useState<Camera[] | null>(null);
    const [theme, setTheme] = useState<ThemeChoice>('dark');

    useEffect(() => {
        setTheme(themeChoice());
        const load = async (ids: string[], set: (rows: Camera[]) => void) => {
            if (ids.length === 0) {
                set([]);
                return;
            }
            try {
                const res = await fetch(`/api/cameras?ids=${encodeURIComponent(ids.join(','))}&limit=200`);
                const data = await res.json();
                set((data.cameras as Camera[]) ?? []);
            } catch {
                set([]);
            }
        };
        try {
            const savedIds: string[] = JSON.parse(localStorage.getItem('cctvid-watch-later') || '[]');
            void load(savedIds, setSaved);
            const rawHistory = JSON.parse(localStorage.getItem('cctvid-history') || '[]') as { id: string }[];
            const historyIds = [...new Set(rawHistory.map((h) => h.id))].slice(0, 60);
            void load(historyIds, setHistory);
        } catch {
            setSaved([]);
            setHistory([]);
        }
    }, []);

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
        <section style={{ marginTop: 28 }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 18, margin: '0 0 16px' }}>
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
                <div style={{
                    display: 'grid', gap: '40px 16px',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))',
                }}>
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
            <div style={{ padding: '24px 24px 40px', maxWidth: 1754, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <CircleUserRound size={64} strokeWidth={1.2} color="var(--yt-muted)" />
                    <div>
                        <h1 style={{ fontSize: 24, margin: 0 }}>Anda</h1>
                        <p style={{ color: 'var(--yt-muted)', fontSize: 14, margin: '4px 0 0' }}>
                            Tanpa login — simpanan dan riwayat hanya tersimpan di perangkat ini.
                        </p>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 24, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 14, fontWeight: 600, marginRight: 4 }}>Tema</span>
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
