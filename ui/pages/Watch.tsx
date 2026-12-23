'use client';
import { BottomSheet } from '@astryxdesign/core/BottomSheet';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { TextArea } from '@astryxdesign/core/TextArea';
import { useToast } from '@astryxdesign/core/Toast';
import Link from 'next/link';
import { BadgeCheck, Bookmark, Flag, Share2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CameraRow } from '../components/CameraCard';
import ChannelAvatar from '../components/ChannelAvatar';
import Player from '../components/Player';
import Weather from '../components/Weather';
import { statusOf, useStatusMap } from '../components/status';
import AppLayout from '../layouts/AppLayout';
import type { Camera } from '../lib/types';
import { copyText } from '../lib/types';
import { useInteractionStore } from '../stores/interaction';
import { usePlayerStore } from '../stores/player';
import { useUiStore } from '../stores/ui';

interface Props { camera: Camera; related: Camera[]; totalCameras: number }

export default function Watch({ camera, related, totalCameras }: Props) {
    const videoKey = useMemo(() => [...camera.id].reduce((a, ch) => a + ch.charCodeAt(0), 0), [camera.id]);
    const reactionState = useInteractionStore((s) => s.reactions[videoKey]);
    const saved = useInteractionStore((s) => s.saved[videoKey] ?? false);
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

    useEffect(() => {
        seedReaction(videoKey, { reaction: null, likes: 0, dislikes: 0 });
        try {
            const list: string[] = JSON.parse(localStorage.getItem('cctvid-watch-later') || '[]');
            seedSaved(videoKey, list.includes(camera.id));
            const h = JSON.parse(localStorage.getItem('cctvid-history') || '[]');
            h.unshift({ id: camera.id, wilayah: camera.wilayah, kategori: camera.kategori, at: Date.now() });
            localStorage.setItem('cctvid-history', JSON.stringify(h.slice(0, 100)));
        } catch { seedSaved(videoKey, false); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [videoKey]);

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
        setReportOpen(false);
        toast({ body: 'Laporan diterima. Terima kasih.', type: 'info', uniqueID: 'report-ok' });
    };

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
                            {camera.wilayah}
                            {` · ${likes} suka`}
                            {' · '}{(camera.viewCount ?? 0).toLocaleString('id-ID')}× ditonton
                            {' · '}{status === 'online' ? 'Online' : status === 'offline' ? 'Offline' : 'Belum dicek'}
                            {' · '}<button onClick={() => setDescOpen(!descOpen)}>{descOpen ? 'tutup' : '...selengkapnya'}</button>
                        </div>

                        <div className="watch-channel-row no-scrollbar">
                            <>
                                <Link href={`/?wilayah=${encodeURIComponent(camera.wilayah)}`} style={{ display: 'flex', gap: 12, alignItems: 'center', marginRight: 4, flexShrink: 0 }}>
                                    <ChannelAvatar name={camera.wilayah} size={40} />
                                    <span className="watch-channel-name">
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 500, fontSize: 16, lineHeight: '22px' }}>
                                            {camera.wilayah}
                                            {camera.hasAudio && <BadgeCheck size={14} color="var(--yt-muted)" />}
                                        </span>
                                        <span style={{ display: 'block', fontSize: 12, color: 'var(--yt-muted)', lineHeight: '18px' }}>
                                            {camera.sumber}{camera.provinsi ? ` · ${camera.provinsi}` : ''}
                                        </span>
                                    </span>
                                </Link>
                                <Link href="/?filter=bersuara" style={{
                                    background: 'var(--yt-text)', color: 'var(--yt-bg)',
                                    borderRadius: 18, padding: '0 16px', height: 36,
                                    fontWeight: 500, fontSize: 14, flexShrink: 0, width: 116, textAlign: 'center', whiteSpace: 'nowrap',
                                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                }}>Ada suara</Link>
                            </>
                            <span className="watch-spacer" style={{ flex: 1 }} />
                            <span className="watch-actions">
                                <span style={{ display: 'inline-flex', background: 'var(--yt-surface-2)', borderRadius: 20, overflow: 'hidden', height: 36, flexShrink: 0 }}>
                                    <button disabled={pending[`react:${camera.videoId ?? 0}`]} aria-pressed={reaction === 'like'}
                                        onClick={() => void reactAction(videoKey, 'like')}
                                        style={{ ...actionBtn, opacity: pending[`react:${camera.videoId ?? 0}`] ? 0.6 : 1 }} aria-label="Suka">
                                        <ThumbsUp size={19} fill={reaction === 'like' ? 'currentColor' : 'none'} />
                                        <span className="yt-count">{likes}</span>
                                    </button>
                                    <span style={{ width: 1, background: 'var(--yt-border)', margin: '8px 0' }} />
                                    <button disabled={pending[`react:${camera.videoId ?? 0}`]} aria-pressed={reaction === 'dislike'}
                                        onClick={() => void reactAction(videoKey, 'dislike')}
                                        style={{ ...actionBtn, opacity: pending[`react:${camera.videoId ?? 0}`] ? 0.6 : 1 }} aria-label="Tidak suka">
                                        <ThumbsDown size={19} fill={reaction === 'dislike' ? 'currentColor' : 'none'} />
                                        <span className="yt-count">{dislikes}</span>
                                    </button>
                                </span>
                                <button className="yt-pill yt-pill-fixed" onClick={() => void share()}>
                                    <Share2 size={19} /> Bagikan
                                </button>
                                <button className="yt-pill yt-pill-fixed" onClick={() => setSaveOpen(true)}>
                                    <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Tersimpan' : 'Simpan'}
                                </button>
                                <button className="yt-pill" onClick={() => setReportOpen(true)} aria-label="Laporkan" style={{ padding: '0 10px' }}>
                                    <Flag size={18} />
                                </button>
                            </span>
                        </div>
                        {message && <div style={{ color: 'var(--yt-muted)', fontSize: 13, marginTop: 8 }}>{message}</div>}

                        <motion.div layout className={`watch-desc${descOpen ? ' open' : ''}`}
                            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                            transition={{ type: 'spring', stiffness: 320, damping: 30 }}>
                            <div style={{ fontWeight: 500 }}>
                                {(camera.viewCount ?? 0).toLocaleString('id-ID')}× ditonton
                                {' · '}{camera.commentCount ?? 0} komentar
                                {' · '}{status === 'online' ? 'Online' : status === 'offline' ? 'Offline' : 'Status belum dicek'}
                            </div>
                            <div style={{ marginTop: 4 }}>
                                CCTV {camera.nama} — {camera.wilayah}{camera.provinsi ? `, ${camera.provinsi}` : ''}. Sumber: {camera.sumber}.
                            </div>
                            <div style={{ marginTop: 4, color: 'var(--yt-muted)', fontSize: 13 }}>
                                Kategori: {camera.kategori} · Status kamera: {status}
                            </div>
                            <Weather wilayah={camera.wilayah} />
                        </motion.div>

                    </div>
                </div>
                <aside className="watch-rail">
                    <div className="watch-rail-chips no-scrollbar">
                        <span className="yt-chip active">Semua</span>
                        <span className="yt-chip">{camera.wilayah}</span>
                        <span className="yt-chip">Live</span>
                        <span className="yt-chip">Tol</span>
                    </div>
                    <div className="watch-rail-list">
                        {related.map((item) => (
                            <CameraRow key={item.id} camera={item} statusMap={statusMap} />
                        ))}
                    </div>
                </aside>
            </div>
            <Dialog isOpen={reportOpen} onOpenChange={setReportOpen} width={420}>
                <div className="studio-dialog studio-dialog-grid">
                    <h2 style={{ margin: 0, fontSize: 18 }}>Laporkan video</h2>
                    <TextArea
                        label="Alasan / detail"
                        value={reportDetail}
                        rows={3}
                        onChange={(value: string) => setReportDetail(value)}
                    />
                    <div className="studio-dialog-foot">
                        <Button variant="secondary" size="md" label="Batal" onClick={() => setReportOpen(false)} />
                        <Button variant="primary" size="md" label="Kirim laporan" onClick={() => void report()} />
                    </div>
                </div>
            </Dialog>
            {/* height hug = pas konten; default Astryx capped memaksa 62dvh
                sehingga isi pendek menyisakan ruang kosong besar di bawah. */}
            <BottomSheet isOpen={saveOpen} onOpenChange={setSaveOpen} label="Simpan video" height="hug">
                <div className="studio-dialog studio-dialog-grid">
                    <h2 style={{ margin: 0, fontSize: 18 }}>Simpan video</h2>
                    <Button
                        variant="primary"
                        size="md"
                        label={saved ? 'Hapus dari Tonton nanti' : 'Simpan ke Tonton nanti'}
                        onClick={() => {
                            void toggleSaved(videoKey).then((r) => setMessage(r.ok ? '' : (r.message ?? '')));
                            setSaveOpen(false);
                        }}
                    />
                </div>
            </BottomSheet>
        </AppLayout>
    );
}

const actionBtn: React.CSSProperties = {
    background: 'transparent', border: 0, color: 'var(--yt-text)', cursor: 'pointer',
    display: 'inline-flex', alignItems: 'center', gap: 7, padding: '0 14px', fontSize: 14, fontWeight: 500,
};
