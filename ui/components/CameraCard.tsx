import { useToast } from '@astryxdesign/core/Toast';
import { Link, router, usePage } from '@inertiajs/react';
import { BadgeCheck, Bookmark, MoreVertical, Play, Radio, Share2, Video, Volume2, VolumeX } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { Camera, StatusEntry } from '../lib/types';
import { api, copyText } from '../lib/types';
import ChannelAvatar from './ChannelAvatar';
import Sheet from './Sheet';
import { statusOf } from './status';

function viewsLabel(camera: Camera): string {
    const views = camera.viewCount ?? 0;
    return views > 0 ? `${views.toLocaleString('id-ID')}× ditonton` : 'Baru disiarkan';
}

function statusLabel(status: string): string {
    return { online: 'Online', offline: 'Offline', stale: 'Data lama', unknown: 'Belum dicek' }[status] ?? status;
}

/**
 * Pratinjau langsung ala YouTube: hover (pointer halus) ±700 ms memutar
 * stream bisu di dalam kartu. Origin lambat (Jogja) dan kamera sesi
 * dilewati agar kartu tidak ikut loading terus.
 */
function HoverPreview({ camera, workerUrl }: { camera: Camera; workerUrl: string }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [playing, setPlaying] = useState(false);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        let hls: { destroy: () => void } | null = null;
        let cancelled = false;
        const directOk = camera.cors === '*' && !/bantulkab/i.test(camera.url);
        const src = directOk
            ? camera.url
            : `${workerUrl}/proxy/?url=${encodeURIComponent(camera.url)}`;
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
    }, [camera, workerUrl]);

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
    camera, status, radius = 12, preview = false, workerUrl = '',
}: {
    camera: Camera;
    status: string;
    radius?: number;
    preview?: boolean;
    workerUrl?: string;
}) {
    const [thumbOk, setThumbOk] = useState(true);
    const [src, setSrc] = useState(camera.thumbnailUrl ?? `/thumbs/${camera.id}.jpg`);
    const slowOrigin = /cctvjss\.jogjakota\.go\.id/i.test(camera.url);
    const isAudio = camera.streamType === 'audio' || camera.streamType === 'mp3';
    const canPreview = preview && status === 'online' && !camera.sesi && !slowOrigin && !isAudio;
    return (
        <div className="cam-thumb" style={{ borderRadius: radius }}>
            {thumbOk ? (
                <img
                    src={src}
                    alt=""
                    loading="lazy"
                    onError={() => {
                        // R2 belum termigrasi/gagal: jatuh ke thumbnail lokal.
                        const local = `/thumbs/${camera.id}.jpg`;
                        if (src !== local) setSrc(local);
                        else setThumbOk(false);
                    }}
                    className="cam-thumb-img"
                    style={{ opacity: status === 'offline' ? 0.5 : 1 }}
                />
            ) : (
                isAudio ? <Radio size={40} color="var(--yt-muted)" /> : <Video size={40} color="var(--yt-muted)" />
            )}
            {canPreview && <HoverPreview camera={camera} workerUrl={workerUrl} />}
            <span className="cam-live-badge">LIVE</span>
            {camera.hasAudio && (<span className="cam-audio-badge" title="Ada suara asli"><Volume2 size={12} /> Suara</span>)}
            <span className="cam-status-badge">
                <span
                    className="cam-status-dot"
                    style={{
                        background:
                            status === 'online'
                                ? 'var(--yt-green)'
                                : status === 'offline'
                                  ? '#ff6b61'
                                  : '#bdbdbd',
                    }}
                />
                {statusLabel(status)}
            </span>
        </div>
    );
}

/** Menu ⋮ kartu ala YouTube: simpan, bagikan, buka. */
function CardMenu({ camera }: { camera: Camera }) {
    const toast = useToast();
    const [open, setOpen] = useState(false);
    const [saved, setSaved] = useState<boolean | null>(null);
    const [busy, setBusy] = useState(false);

    const toggleSave = async () => {
        if (!camera.videoId || busy) return;
        setBusy(true);
        const res = await api(`/api/videos/${camera.videoId}/watch-later`, {
            method: 'POST',
            body: '{}',
        }).catch(() => null);
        setBusy(false);
        setOpen(false);
        if (res?.ok) {
            const data = (await res.json().catch(() => ({}))) as { saved?: boolean };
            setSaved(Boolean(data.saved));
            toast({
                body: data.saved ? 'Disimpan ke Tonton Nanti.' : 'Dihapus dari Tonton Nanti.',
                type: 'info',
                uniqueID: 'card-save',
            });
        } else if (res?.status === 401) {
            toast({ body: 'Masuk dulu untuk menyimpan.', type: 'error', uniqueID: 'card-save' });
            router.visit('/login');
        } else {
            toast({ body: 'Gagal menyimpan. Coba lagi.', type: 'error', uniqueID: 'card-save' });
        }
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
                            router.visit(`/watch/${camera.id}`);
                        }}
                    >
                        <Play size={20} /> Buka kamera
                    </button>
                    <button
                        type="button"
                        className="notif-sheet-item"
                        disabled={busy || !camera.videoId}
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
        </>
    );
}

function CameraCard({ camera, statusMap }: { camera: Camera; statusMap: Record<string, StatusEntry> }) {
    const status = statusOf(camera, statusMap);
    const workerUrl = (usePage().props as { workerUrl?: string }).workerUrl ?? '';
    const [hover, setHover] = useState(false);
    const timer = useRef(0);

    const enter = () => {
        // Hanya pointer halus (mouse): di HP sentuhan tidak memicu pratinjau.
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setHover(true), 700);
    };
    const leave = () => {
        window.clearTimeout(timer.current);
        setHover(false);
    };
    useEffect(() => () => window.clearTimeout(timer.current), []);

    return (
        <motion.div
            className="cam-card"
            whileTap={{ scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onMouseEnter={enter}
            onMouseLeave={leave}
        >
            <Link prefetch="hover" href={`/watch/${camera.id}`} className="cam-card-thumb" style={{ display: 'block' }}>
                <Thumb camera={camera} status={status} preview={hover} workerUrl={workerUrl} />
            </Link>
            <div className="cam-card-text" style={{ display: 'flex', gap: 12, paddingTop: 12 }}>
                <ChannelAvatar name={camera.wilayah} size={36} src={camera.channelAvatarUrl} />
                <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="cam-title-row">
                        <Link prefetch="hover" href={`/watch/${camera.id}`} className="cam-card-title">
                            {camera.nama}
                        </Link>
                        <CardMenu camera={camera} />
                    </div>
                    <div className="cam-card-meta">
                        {camera.wilayah}
                        <BadgeCheck size={14} color="var(--yt-muted)" />
                    </div>
                    <div className="cam-card-meta">
                        {viewsLabel(camera)} · {statusLabel(status)}
                    </div>
                </div>
            </div>
        </motion.div>
    );
}

export function CameraRow({ camera, statusMap }: { camera: Camera; statusMap: Record<string, StatusEntry> }) {
    const status = statusOf(camera, statusMap);
    return (
        <div className="cam-row-wrap">
            <Link prefetch="hover" href={`/watch/${camera.id}`} className="cam-row" style={{ display: 'block', minWidth: 0, flexShrink: 0 }}>
                <div className="cam-row-thumb" style={{ width: 168, flexShrink: 0 }}>
                    <Thumb camera={camera} status={status} radius={8} />
                </div>
            </Link>
            <div className="cam-row-text" style={{ minWidth: 0, flex: 1, paddingTop: 1 }}>
                <div className="cam-title-row">
                    <Link prefetch="hover" href={`/watch/${camera.id}`} className="cam-row-title">
                        {camera.nama}
                    </Link>
                    <CardMenu camera={camera} />
                </div>
                <div style={{ color: 'var(--yt-muted)', fontSize: 12, lineHeight: '18px', marginTop: 3 }}>
                    {camera.wilayah}
                </div>
                <div style={{ color: 'var(--yt-muted)', fontSize: 12, lineHeight: '18px' }}>
                    {viewsLabel(camera)}
                </div>
            </div>
        </div>
    );
}

export default memo(CameraCard);
