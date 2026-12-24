'use client';
import { useToast } from '@astryxdesign/core/Toast';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bookmark, MoreVertical, Play, Radio, Share2, Video, Volume2, VolumeX } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { fetchIsSaved, localSavedIds, setLocalSaved, setRemoteSaved } from '../lib/social';
import type { Camera, StatusEntry } from '../lib/types';
import { api, copyText, labelKategori } from '../lib/types';
import { useAuthStore } from '../stores/auth';
import ChannelAvatar from './ChannelAvatar';
import LoginSheet from './LoginSheet';
import Sheet from './Sheet';
import { Skel } from './Skeletons';
import { statusOf } from './status';

function metaLabel(camera: Camera, status: string): string {
    const parts = [labelKategori(camera.kategori), camera.provinsi].filter(Boolean);
    if (status === 'offline') parts.push('Offline');
    return parts.join(' · ');
}

/**
 * Pratinjau langsung ala YouTube: hover (pointer halus) ±700 ms memutar
 * stream bisu di dalam kartu. Origin lambat (Jogja) dan kamera sesi
 * dilewati agar kartu tidak ikut loading terus.
 */
function HoverPreview({ camera }: { camera: Camera }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [playing, setPlaying] = useState(false);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        let hls: { destroy: () => void } | null = null;
        let cancelled = false;
        const directOk = camera.cors === '*' && !camera.sesi && !/bantulkab/i.test(camera.url);
        const sesi = camera.sesi ? `sesi=${encodeURIComponent(camera.id)}&` : '';
        const src = directOk
            ? camera.url
            : `/api/proxy?${sesi}url=${encodeURIComponent(camera.url)}`;
        const isMp4 = camera.streamType === 'mp4' || /\.mp4($|\?)/i.test(camera.url);
        if (isMp4) {
            video.src = src;
            void video.play().catch(() => undefined);
        } else {
            void import('hls.js').then(({ default: Hls }) => {
                if (cancelled) return;
                if (Hls.isSupported()) {
                    const instance = new Hls({
                        manifestLoadingTimeOut: 8000,
                        levelLoadingTimeOut: 8000,
                        fragLoadingTimeOut: 15000,
                        maxBufferLength: 12,
                    });
                    hls = instance;
                    instance.loadSource(src);
                    instance.attachMedia(video);
                    instance.on(Hls.Events.MANIFEST_PARSED, () => {
                        void video.play().catch(() => undefined);
                    });
                } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                    video.src = src;
                    void video.play().catch(() => undefined);
                }
            });
        }
        return () => {
            cancelled = true;
            hls?.destroy();
            video.pause();
            video.removeAttribute('src');
            video.load();
        };
    }, [camera]);

    return (
        <>
            <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                onPlaying={() => setPlaying(true)}
                className="cam-preview-video"
                style={{ opacity: playing ? 1 : 0 }}
            />
            {playing && (
                <span className="cam-preview-label">
                    <VolumeX size={13} /> Pratinjau langsung
                </span>
            )}
        </>
    );
}

function Thumb({
    camera, status, radius = 12, preview = false,
}: {
    camera: Camera;
    status: string;
    radius?: number;
    preview?: boolean;
}) {
    const [src, setSrc] = useState(`https://media.invitnesia.com/thumbs/${camera.id}.jpg`);
    const [loaded, setLoaded] = useState(false);
    const imgRef = useRef<HTMLImageElement>(null);
    useEffect(() => {
        // Error 404 bisa terjadi sebelum hydration: cek manual.
        const img = imgRef.current;
        if (img && img.complete && img.naturalWidth > 0) setLoaded(true);
        if (img && img.complete && img.naturalWidth === 0 && !src.startsWith('/api/thumb')) {
            setLoaded(false);
            setSrc(`/api/thumb?id=${encodeURIComponent(camera.id)}`);
        }
    }, [camera.id, src]);
    const isAudio = camera.streamType === 'audio' || camera.streamType === 'mp3' || camera.radio;
    const canPreview = preview && status !== 'offline' && !isAudio;
    return (
        <div className="cam-thumb" style={{ borderRadius: radius }} aria-busy={!loaded}>
            {!loaded && (
                <span aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
                    <Skel h={999} radius={0} />
                </span>
            )}
            <img
                ref={imgRef}
                src={src}
                alt=""
                loading="lazy"
                draggable={false}
                onLoad={() => setLoaded(true)}
                onError={() => {
                    setLoaded(false);
                    // Thumbnail di storage Cloudflare (media.invitnesia.com) belum ada:
                    // jatuh ke placeholder bermerek dari Vercel Function,
                    // tidak pernah kotak kosong.
                    const fallback = `/api/thumb?id=${encodeURIComponent(camera.id)}`;
                    if (src !== fallback) setSrc(fallback);
                }}
                className="cam-thumb-img"
                style={{ opacity: loaded ? (status === 'offline' ? 0.5 : 1) : 0 }}
            />
            {canPreview && <HoverPreview camera={camera} />}
            {status !== 'offline' && <span className="cam-live-badge">LIVE</span>}
            {camera.hasAudio && (<span className="cam-audio-badge" title="Ada suara asli"><Volume2 size={12} /> Suara</span>)}
            {status === 'offline' && (
                <span className="cam-status-badge">
                    <span className="cam-status-dot" style={{ background: '#ff6b61' }} />
                    Offline
                </span>
            )}
        </div>
    );
}


/** Satu pratinjau saja dalam satu waktu (ala YouTube): kartu lain berhenti. */
let activePreviewId: string | null = null;
const previewListeners = new Set<() => void>();
function claimPreview(id: string | null) {
    activePreviewId = id;
    previewListeners.forEach((fn) => fn());
}

/**
 * Pratinjau langsung ala YouTube:
 * - desktop: hover pointer halus ±700 ms;
 * - HP: tahan thumbnail ±450 ms (getar halus), lepas = berhenti,
 *   geser/scroll membatalkan, klik sesudah tahan tidak membuka Watch;
 * - keyboard: fokus ±700 ms.
 */
function useLivePreview(camera: Camera) {
    const [preview, setPreview] = useState(false);
    const timer = useRef(0);
    const startPos = useRef<{ x: number; y: number } | null>(null);
    const heldRef = useRef(false);
    const suppressClick = useRef(false);

    const stop = () => {
        window.clearTimeout(timer.current);
        heldRef.current = false;
        setPreview(false);
        if (activePreviewId === camera.id) claimPreview(null);
    };
    const start = (delay: number, vibrate = false) => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
            heldRef.current = true;
            suppressClick.current = true;
            claimPreview(camera.id);
            setPreview(true);
            if (vibrate) navigator.vibrate?.(10);
        }, delay);
    };
    useEffect(() => {
        const onClaim = () => { if (activePreviewId !== camera.id) setPreview(false); };
        previewListeners.add(onClaim);
        return () => {
            previewListeners.delete(onClaim);
            window.clearTimeout(timer.current);
            if (activePreviewId === camera.id) activePreviewId = null;
        };
    }, [camera.id]);

    const thumbProps = {
        onMouseEnter: () => {
            if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) start(700);
        },
        onMouseLeave: stop,
        onFocus: () => start(700),
        onBlur: stop,
        onPointerDown: (e: React.PointerEvent) => {
            if (e.pointerType === 'mouse') return;
            startPos.current = { x: e.clientX, y: e.clientY };
            start(450, true);
        },
        onPointerMove: (e: React.PointerEvent) => {
            const p = startPos.current;
            if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) stop();
        },
        onPointerUp: () => { if (heldRef.current) stop(); else window.clearTimeout(timer.current); },
        onPointerCancel: stop,
        onContextMenu: (e: React.MouseEvent) => { if (heldRef.current || suppressClick.current) e.preventDefault(); },
        onClickCapture: (e: React.MouseEvent) => {
            if (suppressClick.current) {
                e.preventDefault();
                e.stopPropagation();
                suppressClick.current = false;
            }
        },
    };
    return { preview, thumbProps };
}

/** Menu ⋮ kartu ala YouTube: simpan, bagikan, buka. */
function CardMenu({ camera }: { camera: Camera }) {
    const router = useRouter();
    const toast = useToast();
    const [open, setOpen] = useState(false);
    const [saved, setSaved] = useState<boolean | null>(null);
    const [busy, setBusy] = useState(false);
    const authStatus = useAuthStore((s) => s.status);
    const authUser = useAuthStore((s) => s.user);
    const authUserId = authUser?.id ?? null;
    const [loginOpen, setLoginOpen] = useState(false);

    // Saat menu dibuka: keadaan dari lokal, lalu dikoreksi akun bila login.
    useEffect(() => {
        if (!open) return;
        setSaved(localSavedIds().includes(camera.id));
        if (!authUserId) return;
        let cancelled = false;
        void fetchIsSaved(camera.id, authUserId).then((isSaved) => {
            if (!cancelled && isSaved !== null) setSaved(isSaved);
        });
        return () => { cancelled = true; };
    }, [open, camera.id, authUserId]);

    const toggleSave = async () => {
        // Guard login ala YouTube: belum masuk → sheet masuk dulu,
        // bukan simpan lokal palsu. Mode lokal hanya tanpa env.
        if (authStatus === 'loading') {
            toast({ body: 'Memuat akun…', type: 'info', uniqueID: 'card-auth' });
            return;
        }
        if (authStatus === 'signed-out') {
            setOpen(false);
            setLoginOpen(true);
            return;
        }
        const has = saved ?? localSavedIds().includes(camera.id);
        const next = !has;
        setBusy(true);
        setLocalSaved(camera.id, next);
        setSaved(next);
        let ok = true;
        if (authUser) ok = await setRemoteSaved(camera.id, authUser, next);
        if (!ok) {
            setLocalSaved(camera.id, has);
            setSaved(has);
            toast({ body: 'Gagal menyimpan ke akun. Coba lagi.', type: 'error', uniqueID: 'card-save' });
        } else {
            toast({ body: has ? 'Dihapus dari Tonton Nanti.' : 'Disimpan ke Tonton Nanti.', type: 'info', uniqueID: 'card-save' });
        }
        setBusy(false); setOpen(false);
    };

    const share = async () => {
        setOpen(false);
        const url = `${window.location.origin}/watch/${camera.id}`;
        if (navigator.share) {
            await navigator.share({ title: camera.nama, url }).catch(() => undefined);
            return;
        }
        const ok = await copyText(url);
        toast({
            body: ok ? 'Tautan disalin.' : 'Gagal menyalin tautan.',
            type: ok ? 'info' : 'error',
            uniqueID: 'card-share',
        });
    };

    return (
        <>
            <button
                type="button"
                className="yt-icon-btn cam-menu-btn"
                aria-label={`Opsi ${camera.nama}`}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setOpen(true);
                }}
            >
                <MoreVertical size={20} />
            </button>
            <Sheet open={open} title={camera.nama} onClose={() => setOpen(false)}>
                <div className="notif-sheet">
                    <button
                        type="button"
                        className="notif-sheet-item"
                        onClick={() => {
                            setOpen(false);
                            router.push(`/watch/${camera.id}`);
                        }}
                    >
                        <Play size={20} /> Buka kamera
                    </button>
                    <button
                        type="button"
                        className="notif-sheet-item"
                        disabled={busy}
                        onClick={() => void toggleSave()}
                    >
                        <Bookmark size={20} fill={saved ? 'currentColor' : 'none'} />
                        {saved ? 'Hapus dari Tonton Nanti' : 'Simpan ke Tonton Nanti'}
                    </button>
                    <button type="button" className="notif-sheet-item" onClick={() => void share()}>
                        <Share2 size={20} /> Bagikan
                    </button>
                </div>
            </Sheet>
            <LoginSheet open={loginOpen} action="menyimpan kamera ini ke Tonton Nanti" onClose={() => setLoginOpen(false)} />
        </>
    );
}

function CameraCard({ camera, statusMap }: { camera: Camera; statusMap: Record<string, StatusEntry> }) {
    const status = statusOf(camera, statusMap);
    const { preview, thumbProps } = useLivePreview(camera);

    return (
        <motion.div
            className="cam-card"
            whileTap={{ scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        >
            <Link href={`/watch/${camera.id}`} className="cam-card-thumb" style={{ display: 'block' }}
                aria-label={`Tonton ${camera.nama} (tahan untuk pratinjau)`} {...thumbProps}>
                <Thumb camera={camera} status={status} preview={preview} />
            </Link>
            <div className="cam-card-text" style={{ display: 'flex', gap: 12, paddingTop: 12 }}>
                <ChannelAvatar name={camera.wilayah} size={36} src={camera.channelAvatarUrl} />
                <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="cam-title-row">
                        <Link href={`/watch/${camera.id}`} className="cam-card-title">
                            {camera.nama}
                        </Link>
                        <CardMenu camera={camera} />
                    </div>
                    <div className="cam-card-meta">{camera.wilayah}</div>
                    <div className="cam-card-meta">{metaLabel(camera, status)}</div>
                </div>
            </div>
        </motion.div>
    );
}

export function CameraRow({ camera, statusMap }: { camera: Camera; statusMap: Record<string, StatusEntry> }) {
    const status = statusOf(camera, statusMap);
    const { preview, thumbProps } = useLivePreview(camera);
    return (
        <div className="cam-row-wrap">
            <Link href={`/watch/${camera.id}`} className="cam-row" style={{ display: 'block', minWidth: 0, flexShrink: 0 }}
                aria-label={`Tonton ${camera.nama} (tahan untuk pratinjau)`} {...thumbProps}>
                <div className="cam-row-thumb" style={{ width: 168, flexShrink: 0 }}>
                    <Thumb camera={camera} status={status} radius={8} preview={preview} />
                </div>
            </Link>
            <div className="cam-row-text" style={{ minWidth: 0, flex: 1, paddingTop: 1 }}>
                <div className="cam-title-row">
                    <Link href={`/watch/${camera.id}`} className="cam-row-title">
                        {camera.nama}
                    </Link>
                    <CardMenu camera={camera} />
                </div>
                <div style={{ color: 'var(--yt-muted)', fontSize: 12, lineHeight: '18px', marginTop: 3 }}>
                    {camera.wilayah}
                </div>
                <div style={{ color: 'var(--yt-muted)', fontSize: 12, lineHeight: '18px' }}>
                    {metaLabel(camera, status)}
                </div>
            </div>
        </div>
    );
}

export default memo(CameraCard);
