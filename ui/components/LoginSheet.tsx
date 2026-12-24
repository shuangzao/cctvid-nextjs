'use client';
import { Github } from 'lucide-react';
import { useState } from 'react';
import { useAuthStore } from '../stores/auth';
import Sheet from './Sheet';

/**
 * Guard login ala YouTube: aksi sosial (suka, tidak suka, simpan,
 * laporkan, komentar) saat belum masuk tidak diam-diam jadi data
 * lokal palsu — pengguna ditawari masuk dulu, persis YouTube.
 */
export default function LoginSheet({
    open,
    action,
    onClose,
}: {
    open: boolean;
    /** Frasa aksi, mis. "menyukai kamera ini". */
    action: string;
    onClose: () => void;
}) {
    const signInWithGitHub = useAuthStore((s) => s.signInWithGitHub);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const signIn = async () => {
        if (busy) return;
        setBusy(true);
        setError('');
        const ok = await signInWithGitHub();
        if (!ok) {
            setBusy(false);
            setError('Login gagal dimulai. Periksa koneksi lalu coba lagi.');
        }
        // Sukses: browser berpindah ke GitHub, sheet tidak perlu ditutup.
    };

    return (
        <Sheet open={open} title="Masuk dulu" onClose={onClose}>
            <div style={{ padding: '4px 4px 16px', display: 'grid', gap: 14 }}>
                <p style={{ margin: 0, fontSize: 14, lineHeight: '20px', color: 'var(--yt-muted)' }}>
                    Masuk dengan GitHub untuk {action}. Suka, komentar, dan
                    Tonton Nanti tersimpan di akunmu dan tersinkron antarperangkat.
                </p>
                {error && (
                    <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--yt-error)' }}>
                        {error}
                    </p>
                )}
                <button
                    type="button"
                    className="yt-pill"
                    disabled={busy}
                    onClick={() => void signIn()}
                    style={{ justifyContent: 'center', height: 40, opacity: busy ? 0.6 : 1 }}
                >
                    <Github size={18} /> {busy ? 'Membuka GitHub…' : 'Masuk dengan GitHub'}
                </button>
                <button
                    type="button"
                    className="yt-pill"
                    disabled={busy}
                    onClick={onClose}
                    style={{ justifyContent: 'center', height: 40 }}
                >
                    Nanti saja
                </button>
            </div>
        </Sheet>
    );
}
