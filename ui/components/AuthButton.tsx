'use client';
import { Github, LogOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';
import { useAuthStore } from '../stores/auth';
import { useInteractionStore } from '../stores/interaction';
import ChannelAvatar from './ChannelAvatar';
import { AuthSkeleton } from './Skeletons';

/**
 * Tombol akun di header: "Masuk" (GitHub) saat belum login,
 * avatar + menu Keluar saat sudah login. Tanpa env Supabase tombol
 * tidak dirender sama sekali — header persis seperti mode lokal lama.
 */
export default function AuthButton() {
    const status = useAuthStore((s) => s.status);
    const user = useAuthStore((s) => s.user);
    const init = useAuthStore((s) => s.init);
    const signInWithGitHub = useAuthStore((s) => s.signInWithGitHub);
    const signOut = useAuthStore((s) => s.signOut);
    const clearReactions = useInteractionStore((s) => s.clearReactions);
    const [menuOpen, setMenuOpen] = useState(false);
    const boxRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        init();
    }, [init]);

    useEffect(() => {
        if (!menuOpen) return;
        const close = (event: MouseEvent) => {
            if (!boxRef.current?.contains(event.target as Node)) setMenuOpen(false);
        };
        document.addEventListener('click', close);
        return () => document.removeEventListener('click', close);
    }, [menuOpen]);

    if (!isSupabaseConfigured || status === 'disabled') return null;

    if (status === 'loading') {
        return <AuthSkeleton />;
    }

    if (status === 'signed-out' || !user) {
        return (
            <button
                type="button"
                className="yt-pill"
                onClick={() => void signInWithGitHub()}
                aria-label="Masuk dengan GitHub"
                style={{ flexShrink: 0 }}
            >
                <Github size={18} />
                <span className="yt-desktop-only">Masuk</span>
            </button>
        );
    }

    const name = user.displayName || user.username || 'Pengguna';
    return (
        <div ref={boxRef} style={{ position: 'relative', flexShrink: 0 }}>
            <button
                type="button"
                aria-label={`Akun ${name}`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
                style={{
                    background: 'transparent',
                    border: 0,
                    padding: 0,
                    cursor: 'pointer',
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: '50%',
                }}
            >
                {user.avatarUrl ? (
                    // Avatar GitHub dari CDN eksternal; <img> biasa agar
                    // tidak perlu konfigurasi remotePatterns.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={user.avatarUrl}
                        alt=""
                        width={32}
                        height={32}
                        style={{ borderRadius: '50%', display: 'block' }}
                    />
                ) : (
                    <ChannelAvatar name={name} size={32} />
                )}
            </button>
            {menuOpen && (
                <div
                    role="menu"
                    style={{
                        position: 'absolute',
                        right: 0,
                        top: 'calc(100% + 8px)',
                        minWidth: 220,
                        background: 'var(--yt-surface)',
                        border: '1px solid var(--yt-border)',
                        borderRadius: 12,
                        boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
                        padding: 8,
                        zIndex: 60,
                    }}
                >
                    <div style={{ padding: '6px 10px 10px', borderBottom: '1px solid var(--yt-border)' }}>
                        <div style={{ fontWeight: 500, fontSize: 16, lineHeight: '22px' }}>{name}</div>
                        {user.username && (
                            <div style={{ color: 'var(--yt-muted)', fontSize: 13 }}>@{user.username}</div>
                        )}
                        <div style={{ color: 'var(--yt-muted)', fontSize: 12, marginTop: 4 }}>
                            Komentar, suka, Tonton Nanti &amp; riwayat tersinkron akun ini.
                        </div>
                    </div>
                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                            setMenuOpen(false);
                            clearReactions();
                            void signOut();
                        }}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            width: '100%',
                            background: 'transparent',
                            border: 0,
                            color: 'var(--yt-text)',
                            cursor: 'pointer',
                            fontSize: 14,
                            padding: '10px',
                            borderRadius: 8,
                            textAlign: 'left',
                        }}
                    >
                        <LogOut size={18} /> Keluar
                    </button>
                </div>
            )}
        </div>
    );
}
