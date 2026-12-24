'use client';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { TextArea } from '@astryxdesign/core/TextArea';
import { useToast } from '@astryxdesign/core/Toast';
import Link from 'next/link';
import { Bookmark, Flag, Share2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CameraRow } from '../components/CameraCard';
import ChannelAvatar from '../components/ChannelAvatar';
import Comments from '../components/Comments';
import LoginSheet from '../components/LoginSheet';
import Player from '../components/Player';
import Sheet from '../components/Sheet';
import { CameraListSkeleton } from '../components/Skeletons';
import Weather from '../components/Weather';
import { statusOf, useStatusMap } from '../components/status';
import AppLayout from '../layouts/AppLayout';
import {
    fetchIsSaved,
    fetchReactionSummary,
    localSavedIds,
    recordLocalHistory,
    recordRemoteHistory,
} from '../lib/social';
import { isSupabaseConfigured } from '../lib/supabase';
import type { Camera } from '../lib/types';
import { copyText, labelKategori } from '../lib/types';
import { useAuthStore } from '../stores/auth';
import { useInteractionStore } from '../stores/interaction';
import { usePlayerStore } from '../stores/player';
import { useUiStore } from '../stores/ui';

interface Props { camera: Camera; related: Camera[]; totalCameras: number }

export default function Watch({ camera, related, totalCameras }: Props) {
    const reactionState = useInteractionStore((s) => s.reactions[camera.id]);
    const saved = useInteractionStore((s) => s.saved[camera.id] ?? false);
    const authStatus = useAuthStore((s) => s.status);
    const authUser = useAuthStore((s) => s.user);
    const authUserId = authUser?.id ?? null;
    const seedReaction = useInteractionStore((s) => s.seedReaction);
    const seedSaved = useInteractionStore((s) => s.seedSaved);
    const reactAction = useInteractionStore((s) => s.react);
    const toggleSaved = useInteractionStore((s) => s.toggleSaved);
    const pending = useInteractionStore((s) => s.pending);
    const theater = usePlayerStore((s) => s.theater);
    const reportOpen = useUiStore((s) => s.reportOpen);
    const setReportOpen = useUiStore((s) => s.setReportOpen);
    const saveOpen = useUiStore((s) => s.saveOpen);
    const setSaveOpen = useUiStore((s) => s.setSaveOpen);
    const [message, setMessage] = useState('');
    const [descOpen, setDescOpen] = useState(false);
    const [reportDetail, setReportDetail] = useState('');
    const [railFilter, setRailFilter] = useState<'semua' | 'wilayah' | 'suara' | 'kategori'>('semua');
    const [railPending, startRailTransition] = useTransition();
    const [loginAction, setLoginAction] = useState<string | null>(null);
    const [reportCategory, setReportCategory] = useState('');

    // Mode lokal: keadaan awal dari perangkat ini + catat riwayat lokal.
    useEffect(() => {
        seedReaction(camera.id, { reaction: null, likes: 0, dislikes: 0 });
        seedSaved(camera.id, localSavedIds().includes(camera.id));
        recordLocalHistory({ id: camera.id, wilayah: camera.wilayah, kategori: camera.kategori });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [camera.id]);

    // Mode akun: jumlah reaksi publik + reaksi/simpanan milik sendiri
    // dari Supabase menimpa keadaan lokal; riwayat ikut tersinkron.
    const historySyncedFor = useRef<string | null>(null);
    useEffect(() => {
        if (!isSupabaseConfigured || authStatus === 'loading' || authStatus === 'disabled') return;
        let cancelled = false;
        void fetchReactionSummary(camera.id, authUserId).then((summary) => {
            if (!cancelled && summary) {
                seedReaction(camera.id, {
                    reaction: summary.mine,
                    likes: summary.likes,
                    dislikes: summary.dislikes,
                }, true);
            }
        });
        if (authUserId) {
            void fetchIsSaved(camera.id, authUserId).then((isSaved) => {
                if (!cancelled && isSaved !== null) seedSaved(camera.id, isSaved);
            });
            const syncKey = `${authUserId}:${camera.id}`;
            if (historySyncedFor.current !== syncKey) {
                historySyncedFor.current = syncKey;
                if (authUser) void recordRemoteHistory(camera.id, authUser);
            }
        }
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [camera.id, authStatus, authUserId]);

    const likes = reactionState?.likes ?? camera.likeCount ?? 0;
    const dislikes = reactionState?.dislikes ?? camera.dislikeCount ?? 0;
    const reaction = reactionState?.reaction ?? null;
    const toast = useToast();
    const statusMap = useStatusMap();
    const status = statusOf(camera, statusMap);

    const share = async () => {
        const url = window.location.href;
        if (typeof navigator.share === 'function') {
            await navigator.share({ title: camera.nama, url }).catch(() => undefined);
        } else {
            const ok = await copyText(url);
            toast({
                body: ok ? 'Tautan disalin.' : url,
                type: 'info',
                uniqueID: 'share-ok',
            });
        }
    };

    const report = async () => {
        if (authStatus === 'signed-out') {
            setReportOpen(false);
            setLoginAction('melaporkan kamera ini');
            return;
        }
        if (!reportCategory) return;
        setReportOpen(false);
        setReportCategory('');
        setReportDetail('');
        toast({ body: 'Laporan diterima. Terima kasih.', type: 'info', uniqueID: 'report-ok' });
    };

    // Guard login ala YouTube untuk suka/tidak suka/simpan/lapor.
    const guard = (action: string): boolean => {
        if (authStatus === 'loading') {
            toast({ body: 'Memuat akun…', type: 'info', uniqueID: 'auth-loading' });
            return true;
        }
        if (authStatus === 'signed-out') {
            setLoginAction(action);
            return true;
        }
        return false;
    };

    const onReact = async (kind: 'like' | 'dislike') => {
        if (guard(kind === 'like' ? 'menyukai kamera ini' : 'menandai tidak suka kamera ini')) return;
        const result = await reactAction(camera.id, kind);
        if (result.needsLogin) setLoginAction('memberi reaksi pada kamera ini');
        else if (!result.ok && result.message) {
            toast({ body: result.message, type: 'error', uniqueID: 'react-error' });
        }
    };

    const reactPending = Boolean(pending[`react:${camera.id}`]);
    const savePending = Boolean(pending[`save:${camera.id}`]);
    const formatCount = (n: number) =>
        new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

    return (
        <AppLayout totalCameras={totalCameras}>
            <div className={`watch-grid${theater ? ' theater' : ''}`}>
                <div className="watch-primary" style={{ minWidth: 0 }}>
                    <div style={{ position: 'relative' }}>
                        <Player camera={camera} />
                    </div>
                    <div className="watch-body">
                        <h1 className="watch-title">{camera.nama}</h1>
                        <div className="watch-meta-mobile">
                            <span className="watch-meta-text">
                                {camera.wilayah}
                                {status === 'offline' ? ' · Offline' : ' · Live'}
                                {camera.hasAudio ? ' · Suara asli' : ''}
                            </span>
                            <button onClick={() => setDescOpen(!descOpen)}>{descOpen ? 'tutup' : '...selengkapnya'}</button>
                        </div>

                        <div className="watch-channel-row no-scrollbar">
                            <>
                                <Link href={`/?wilayah=${encodeURIComponent(camera.wilayah)}${camera.provinsi ? `&provinsi=${encodeURIComponent(camera.provinsi)}` : ''}`} style={{ display: 'flex', gap: 12, alignItems: 'center', marginRight: 4, flexShrink: 0 }}>
                                    <ChannelAvatar name={camera.wilayah} size={40} />
                                    <span className="watch-channel-name">
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 500, fontSize: 16, lineHeight: '22px' }}>
                                            {camera.wilayah}
                                        </span>
                                        <span style={{ display: 'block', fontSize: 12, color: 'var(--yt-muted)', lineHeight: '18px' }}>
                                            {camera.sumber}{camera.provinsi ? ` · ${camera.provinsi}` : ''}
                                        </span>
                                    </span>
                                </Link>
                            </>
                            <span className="watch-spacer" style={{ flex: 1 }} />
                            <span className="watch-actions">
                                <span style={{ display: 'inline-flex', background: 'var(--yt-surface-2)', borderRadius: 20, overflow: 'hidden', height: 36, flexShrink: 0 }}>
                                    <button disabled={reactPending} aria-pressed={reaction === 'like'} aria-busy={reactPending}
                                        onClick={() => void onReact('like')}
                                        style={{ ...actionBtn, opacity: reactPending ? 0.6 : 1 }} aria-label="Suka">
                                        <ThumbsUp size={19} fill={reaction === 'like' ? 'currentColor' : 'none'} />
                                        <span className="yt-count">{formatCount(likes)}</span>
                                    </button>
                                    <span style={{ width: 1, background: 'var(--yt-border)', margin: '8px 0' }} />
                                    <button disabled={reactPending} aria-pressed={reaction === 'dislike'} aria-busy={reactPending}
                                        onClick={() => void onReact('dislike')}
                                        style={{ ...actionBtn, opacity: reactPending ? 0.6 : 1 }} aria-label="Tidak suka">
                                        <ThumbsDown size={19} fill={reaction === 'dislike' ? 'currentColor' : 'none'} />
                                        <span className="yt-count">{formatCount(dislikes)}</span>
                                    </button>
                                </span>
                                <button className="yt-pill yt-pill-fixed" onClick={() => void share()}>
                                    <Share2 size={19} /> Bagikan
                                </button>
                                <button className="yt-pill yt-pill-fixed" disabled={savePending} aria-busy={savePending}
                                    onClick={() => { if (!guard('menyimpan kamera ini')) setSaveOpen(true); }}>
                                    <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Tersimpan' : 'Simpan'}
                                </button>
                                <button className="yt-pill" onClick={() => { if (!guard('melaporkan kamera ini')) setReportOpen(true); }} aria-label="Laporkan" style={{ padding: '0 10px' }}>
                                    <Flag size={18} />
                                </button>
                            </span>
                        </div>
                        {message && <div style={{ color: 'var(--yt-muted)', fontSize: 13, marginTop: 8 }}>{message}</div>}

                        <motion.div layout className={`watch-desc${descOpen ? ' open' : ''}`}
                            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                            transition={{ type: 'spring', stiffness: 320, damping: 30 }}>
                            <div style={{ fontWeight: 500 }}>
                                {status === 'offline' ? 'Sedang offline' : 'Live sekarang'}
                                {camera.hasAudio ? ' · Ada suara asli' : ''}
                                {' · '}{labelKategori(camera.kategori)}
                            </div>
                            <div style={{ marginTop: 4 }}>
                                CCTV {camera.nama} — {camera.wilayah}{camera.provinsi ? `, ${camera.provinsi}` : ''}. Sumber: {camera.sumber}.
                            </div>
                            {camera.lat != null && camera.lng != null && (
                                <div style={{ marginTop: 4, color: 'var(--yt-muted)', fontSize: 13 }}>
                                    Koordinat: {camera.lat.toFixed(5)}, {camera.lng.toFixed(5)}
                                </div>
                            )}
                            <Weather wilayah={camera.wilayah} />
                        </motion.div>

                        <Comments cameraId={camera.id} />
                    </div>
                </div>
                <aside className="watch-rail">
                    <div className="watch-rail-chips no-scrollbar">
                        {([
                            ['semua', 'Semua'],
                            ['wilayah', camera.wilayah],
                            ['suara', 'Ada suara'],
                            ['kategori', labelKategori(camera.kategori)],
                        ] as const).map(([key, label]) => (
                            <button key={key} type="button" onClick={() => startRailTransition(() => setRailFilter(key))}
                                className={`yt-chip${railFilter === key ? ' active' : ''}`}>{label}</button>
                        ))}
                    </div>
                    {railPending ? <CameraListSkeleton count={8} /> : (
                    <div className="watch-rail-list">
                        {related
                            .filter((item) => railFilter === 'semua'
                                || (railFilter === 'wilayah' && item.wilayah === camera.wilayah)
                                || (railFilter === 'suara' && item.hasAudio)
                                || (railFilter === 'kategori' && item.kategori === camera.kategori))
                            .map((item) => (
                            <CameraRow key={item.id} camera={item} statusMap={statusMap} />
                        ))}
                    </div>
                    )}
                </aside>
            </div>
            <Dialog isOpen={reportOpen} onOpenChange={setReportOpen} width={420}>
                <div className="studio-dialog studio-dialog-grid">
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 500, lineHeight: '22px' }}>Laporkan kamera</h2>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="radiogroup" aria-label="Alasan laporan">
                        {['Kamera mati', 'Gambar salah', 'Privasi', 'Konten tidak pantas', 'Lainnya'].map((cat) => (
                            <button key={cat} type="button" role="radio" aria-checked={reportCategory === cat}
                                className={`yt-chip${reportCategory === cat ? ' active' : ''}`}
                                onClick={() => setReportCategory(cat)}>{cat}</button>
                        ))}
                    </div>
                    <TextArea
                        label="Detail (opsional)"
                        value={reportDetail}
                        rows={3}
                        onChange={(value: string) => setReportDetail(value)}
                    />
                    <div className="studio-dialog-foot">
                        <Button variant="secondary" size="md" label="Batal" onClick={() => setReportOpen(false)} />
                        <Button variant="primary" size="md" label="Kirim laporan" isDisabled={!reportCategory} onClick={() => void report()} />
                    </div>
                </div>
            </Dialog>
            {/* Sheet sendiri (bukan BottomSheet Astryx): perilaku gerak sama
                dengan sheet lain — drag hanya handle/header, isi diam. */}
            <Sheet open={saveOpen} title="Simpan kamera" onClose={() => setSaveOpen(false)}>
                <div className="studio-dialog studio-dialog-grid" style={{ padding: '4px 4px 12px' }}>
                    <Button
                        variant="primary"
                        size="md"
                        label={saved ? 'Hapus dari Tonton nanti' : 'Simpan ke Tonton nanti'}
                        onClick={() => {
                            void toggleSaved(camera.id).then((r) => {
                                if (r.needsLogin) setLoginAction('menyimpan kamera ini');
                                else setMessage(r.ok ? '' : (r.message ?? ''));
                                if (r.ok) toast({ body: saved ? 'Dihapus dari Tonton Nanti.' : 'Disimpan ke Tonton Nanti.', type: 'info', uniqueID: 'watch-save' });
                            });
                            setSaveOpen(false);
                        }}
                    />
                </div>
            </Sheet>
            <LoginSheet
                open={loginAction !== null}
                action={loginAction ?? 'melanjutkan'}
                onClose={() => setLoginAction(null)}
            />
        </AppLayout>
    );
}

const actionBtn: React.CSSProperties = {
    background: 'transparent', border: 0, color: 'var(--yt-text)', cursor: 'pointer',
    display: 'inline-flex', alignItems: 'center', gap: 7, padding: '0 14px', fontSize: 14, fontWeight: 500,
};
