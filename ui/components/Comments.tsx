'use client';
import { Github, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
    deleteComment,
    fetchComments,
    postComment,
    type CameraComment,
} from '../lib/social';
import { isSupabaseConfigured } from '../lib/supabase';
import { timeAgo } from '../lib/types';
import { useAuthStore } from '../stores/auth';
import ChannelAvatar from './ChannelAvatar';
import { CommentSkeleton } from './Skeletons';

/**
 * Komentar per kamera (Supabase). Baca publik; menulis & menghapus
 * hanya pemilik yang sudah login GitHub (dijaga juga oleh RLS).
 * Tanpa env Supabase bagian ini tidak tampil — Watch persis seperti
 * mode lokal lama.
 */
export default function Comments({ cameraId }: { cameraId: string }) {
    const status = useAuthStore((s) => s.status);
    const user = useAuthStore((s) => s.user);
    const signInWithGitHub = useAuthStore((s) => s.signInWithGitHub);
    const [comments, setComments] = useState<CameraComment[] | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [draft, setDraft] = useState('');
    const [composerOpen, setComposerOpen] = useState(false);
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState('');
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [actionError, setActionError] = useState('');

    const load = useCallback(async () => {
        setLoadError(false);
        const rows = await fetchComments(cameraId);
        if (rows === null) {
            setLoadError(true);
            setComments([]);
        } else {
            setComments(rows);
        }
    }, [cameraId]);

    useEffect(() => {
        if (!isSupabaseConfigured) return;
        setComments(null);
        void load();
    }, [load]);

    if (!isSupabaseConfigured) return null;

    const submit = async () => {
        if (!user || sending || !draft.trim()) return;
        setSending(true);
        setSendError('');
        const created = await postComment(cameraId, draft, user);
        setSending(false);
        if (!created) {
            setSendError('Komentar gagal terkirim. Periksa koneksi lalu coba lagi.');
            return;
        }
        setComments((prev) => [created, ...(prev ?? [])]);
        setDraft('');
        setComposerOpen(false);
    };

    const remove = async (commentId: string) => {
        setDeletingId(commentId);
        const ok = await deleteComment(commentId);
        setDeletingId(null);
        if (ok) {
            setConfirmDeleteId(null);
            setActionError('');
            setComments((prev) => (prev ?? []).filter((c) => c.id !== commentId));
        } else {
            // Gagal tidak boleh terlihat seperti berhasil.
            setActionError('Komentar gagal dihapus. Periksa koneksi lalu coba lagi.');
        }
    };

    const avatar = (name: string, avatarUrl: string | null, size: number) =>
        avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={avatarUrl}
                alt=""
                width={size}
                height={size}
                loading="lazy"
                style={{ borderRadius: '50%', display: 'block', flexShrink: 0 }}
            />
        ) : (
            <ChannelAvatar name={name} size={size} />
        );

    return (
        <section aria-label="Komentar" style={{ marginTop: 28 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, lineHeight: '22px', margin: '0 0 16px' }}>
                Komentar
                {comments !== null && comments.length > 0 && (
                    <span style={{ color: 'var(--yt-muted)', fontWeight: 400, marginLeft: 8 }}>
                        {comments.length}
                    </span>
                )}
            </h2>

            {status === 'signed-in' && user ? (
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 24 }}>
                    {avatar(user.displayName || user.username || 'Anda', user.avatarUrl, 36)}
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <textarea
                            value={draft}
                            maxLength={2000}
                            rows={composerOpen || draft ? 2 : 1}
                            placeholder="Tambahkan komentar…"
                            aria-label="Tambahkan komentar"
                            onFocus={() => setComposerOpen(true)}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') void submit();
                            }}
                            style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                background: 'transparent',
                                border: 0,
                                borderBottom: '1px solid var(--yt-border)',
                                color: 'var(--yt-text)',
                                font: 'inherit',
                                fontSize: 14,
                                lineHeight: '20px',
                                padding: '4px 0 8px',
                                resize: 'vertical',
                                outline: 'none',
                            }}
                        />
                        {sendError && (
                            <div style={{ color: 'var(--yt-error)', fontSize: 13, marginTop: 6 }}>{sendError}</div>
                        )}
                        {(composerOpen || draft) && (
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                                <button
                                    type="button"
                                    className="yt-pill"
                                    onClick={() => {
                                        setDraft('');
                                        setComposerOpen(false);
                                        setSendError('');
                                    }}
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    className="yt-pill"
                                    disabled={sending || !draft.trim()}
                                    onClick={() => void submit()}
                                    style={{
                                        background: draft.trim() ? 'var(--yt-blue)' : 'var(--yt-surface-2)',
                                        color: draft.trim() ? 'var(--yt-on-blue)' : 'var(--yt-muted)',
                                        opacity: sending ? 0.6 : 1,
                                    }}
                                >
                                    {sending ? 'Mengirim…' : 'Komentar'}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            ) : status === 'signed-out' ? (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                        marginBottom: 24,
                    }}
                >
                    <span style={{ color: 'var(--yt-muted)', fontSize: 14 }}>
                        Masuk untuk ikut berkomentar.
                    </span>
                    <button type="button" className="yt-pill" onClick={() => void signInWithGitHub()}>
                        <Github size={18} /> Masuk dengan GitHub
                    </button>
                </div>
            ) : status === 'loading' ? (
                <div aria-busy="true" aria-label="Memuat akun" style={{ marginBottom: 24 }}>
                    <CommentSkeleton count={1} />
                </div>
            ) : null}

            {actionError && (
                <p role="alert" style={{ color: 'var(--yt-error)', fontSize: 13, margin: '0 0 16px' }}>{actionError}</p>
            )}
            {comments === null ? (
                <CommentSkeleton count={4} />
            ) : loadError ? (
                <p style={{ color: 'var(--yt-muted)', fontSize: 14, margin: 0 }}>
                    Komentar gagal dimuat.{' '}
                    <button
                        type="button"
                        onClick={() => void load()}
                        style={{
                            background: 'transparent',
                            border: 0,
                            color: 'var(--yt-blue)',
                            cursor: 'pointer',
                            font: 'inherit',
                            padding: 0,
                        }}
                    >
                        Coba lagi
                    </button>
                </p>
            ) : comments.length === 0 ? (
                <p style={{ color: 'var(--yt-muted)', fontSize: 14, margin: 0 }}>
                    Belum ada komentar. Jadilah yang pertama berkomentar di kamera ini.
                </p>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    {comments.map((comment) => {
                        const name = comment.displayName || comment.username || 'Pengguna';
                        const mine = user !== null && comment.userId === user.id;
                        return (
                            <article key={comment.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                                {avatar(name, comment.avatarUrl, 36)}
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: 13, lineHeight: '18px' }}>
                                        <span style={{ fontWeight: 500 }}>
                                            {comment.username ? `@${comment.username}` : name}
                                        </span>{' '}
                                        <span style={{ color: 'var(--yt-muted)' }}>{timeAgo(comment.createdAt)}</span>
                                    </div>
                                    <p
                                        style={{
                                            margin: '2px 0 0',
                                            fontSize: 14,
                                            lineHeight: '20px',
                                            whiteSpace: 'pre-wrap',
                                            overflowWrap: 'anywhere',
                                        }}
                                    >
                                        {comment.body}
                                    </p>
                                    {mine && (
                                        confirmDeleteId === comment.id ? (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                                                <span style={{ fontSize: 13, color: 'var(--yt-muted)' }}>
                                                    Hapus komentar ini?
                                                </span>
                                                <button
                                                    type="button"
                                                    disabled={deletingId === comment.id}
                                                    onClick={() => void remove(comment.id)}
                                                    style={smallActionStyle}
                                                >
                                                    {deletingId === comment.id ? 'Menghapus…' : 'Hapus'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmDeleteId(null)}
                                                    style={smallActionStyle}
                                                >
                                                    Batal
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                aria-label="Hapus komentar saya"
                                                onClick={() => setConfirmDeleteId(comment.id)}
                                                style={{
                                                    ...smallActionStyle,
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 5,
                                                    marginTop: 6,
                                                    padding: '2px 0',
                                                }}
                                            >
                                                <Trash2 size={14} /> Hapus
                                            </button>
                                        )
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </section>
    );
}

const smallActionStyle: React.CSSProperties = {
    background: 'transparent',
    border: 0,
    color: 'var(--yt-muted)',
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 500,
    padding: '2px 6px',
};
