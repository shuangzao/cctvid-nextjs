import { BottomSheet } from '@astryxdesign/core/BottomSheet';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { TextArea } from '@astryxdesign/core/TextArea';
import { useToast } from '@astryxdesign/core/Toast';
import { Head, Link, usePage } from '@inertiajs/react';
import { BadgeCheck, Bookmark, Flag, Settings2, Share2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CameraRow } from '../components/CameraCard';
import ChannelAvatar from '../components/ChannelAvatar';
import LiveComments from '../components/LiveComments';
import { AdPreroll, AdWatchBar } from '../components/AdSlot';
import Player from '../components/Player';
import Weather from '../components/Weather';
import { statusOf, useStatusMap } from '../components/status';
import AppLayout from '../layouts/AppLayout';
import type { Camera, Channel, CommentItem } from '../lib/types';
import { api, copyText, guestId } from '../lib/types';
import { useInteractionStore } from '../stores/interaction';
import { usePlayerStore } from '../stores/player';
import { useUiStore } from '../stores/ui';

interface Props {
    camera: Camera;
    channel: Channel | null;
    subscribed: boolean;
    myReaction: 'like' | 'dislike' | null;
    saved: boolean;
    related: Camera[];
    comments: CommentItem[];
    [key: string]: unknown;
}

export default function Watch() {
    const pageProps = usePage<Props & { auth?: { user: { id: number } | null } }>().props;
    const { camera, channel, related, comments, subscribed: initialSubscribed, myReaction, saved: initialSaved } = pageProps;
    const isOwnChannel = Boolean(channel && pageProps.auth?.user && pageProps.auth.user.id === channel.ownerUserId);
    const reactionState = useInteractionStore((s) => s.reactions[(camera.videoId ?? 0)]);
    const subscription = useInteractionStore((s) => (channel ? s.subscriptions[channel.id] : undefined));
    const saved = useInteractionStore((s) => s.saved[(camera.videoId ?? 0)] ?? false);
    const seedReaction = useInteractionStore((s) => s.seedReaction);
    const seedSubscription = useInteractionStore((s) => s.seedSubscription);
    const seedSaved = useInteractionStore((s) => s.seedSaved);
    const reactAction = useInteractionStore((s) => s.react);
    const toggleSubscribe = useInteractionStore((s) => s.toggleSubscribe);
    const toggleSaved = useInteractionStore((s) => s.toggleSaved);
    const pending = useInteractionStore((s) => s.pending);
    const theater = usePlayerStore((s) => s.theater);
    const [prerollDone, setPrerollDone] = useState(false);
    const reportOpen = useUiStore((s) => s.reportOpen);
    const setReportOpen = useUiStore((s) => s.setReportOpen);
    const saveOpen = useUiStore((s) => s.saveOpen);
    const setSaveOpen = useUiStore((s) => s.setSaveOpen);
    const [message, setMessage] = useState('');
    const [descOpen, setDescOpen] = useState(false);
    const [reportDetail, setReportDetail] = useState('');

    useEffect(() => {
        seedReaction((camera.videoId ?? 0), {
            reaction: myReaction ?? null,
            likes: camera.likeCount ?? 0,
            dislikes: camera.dislikeCount ?? 0,
        });
        if (channel) {
            seedSubscription(channel.id, { subscribed: initialSubscribed, count: channel.subscriberCount ?? 0 });
        }
        seedSaved((camera.videoId ?? 0), initialSaved);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [(camera.videoId ?? 0)]);

    const likes = reactionState?.likes ?? camera.likeCount ?? 0;
    const dislikes = reactionState?.dislikes ?? camera.dislikeCount ?? 0;
    const reaction = reactionState?.reaction ?? null;
    const subscribed = subscription?.subscribed ?? initialSubscribed;
    const subscriberCount = subscription?.count ?? channel?.subscriberCount ?? 0;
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
        const res = await api('/api/reports', {
            method: 'POST',
            body: JSON.stringify({
                guest_id: guestId(),
                target_type: 'video',
                target_id: (camera.videoId ?? 0),
                reason: 'Dilaporkan penonton',
                detail: reportDetail,
            }),
        });
        const data = await res.json();
        setReportOpen(false);
        toast({ body: data.message ?? 'Laporan diterima.', type: 'info', uniqueID: 'report-ok' });
    };

    return (
        <AppLayout>
            <Head title={`${camera.nama} — CCTVID`} />
            <div className={`watch-grid${theater ? ' theater' : ''}`}>
                <div className="watch-primary" style={{ minWidth: 0 }}>
                    <div style={{ position: 'relative' }}>
                        <Player camera={camera} />
                        {!prerollDone && (
                            <AdPreroll wilayah={camera.wilayah} channelId={camera.channelId ?? 0} onDone={() => setPrerollDone(true)} />
                        )}
                    </div>
                    <div style={{ padding: '0 12px' }}>
                        <AdWatchBar wilayah={camera.wilayah} channelId={camera.channelId ?? 0} />
                    </div>
                    <div className="watch-body">
                        <h1 className="watch-title">{camera.nama}</h1>
                        <div className="watch-meta-mobile">
                            {channel ? `@${channel.handle}` : camera.wilayah}
                            {` · ${likes} suka`}
                            {' · '}{(camera.viewCount ?? 0).toLocaleString('id-ID')}× ditonton
                            {' · '}{status === 'online' ? 'Online' : status === 'offline' ? 'Offline' : 'Belum dicek'}
                            {' · '}<button onClick={() => setDescOpen(!descOpen)}>{descOpen ? 'tutup' : '...selengkapnya'}</button>
                        </div>

                        <div className="watch-channel-row no-scrollbar">
                            {channel && (
                                <>
                                    <Link href={`/channel/${channel.handle}`} style={{ display: 'flex', gap: 12, alignItems: 'center', marginRight: 4, flexShrink: 0 }}>
                                        <ChannelAvatar name={channel.name} size={40} src={channel.avatarUrl} />
                                        <span className="watch-channel-name">
                                            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 500, fontSize: 16, lineHeight: '22px' }}>
                                                {channel.name}
                                                {channel.verified && <BadgeCheck size={14} color="var(--yt-muted)" />}
                                            </span>
                                            <span style={{ display: 'block', fontSize: 12, color: 'var(--yt-muted)', lineHeight: '18px' }}>
                                                {subscriberCount} subscriber
                                            </span>
                                        </span>
                                    </Link>
                                    {isOwnChannel ? (
                                        <Link href="/studio?section=channel" style={{
                                            background: 'var(--yt-surface-2)', color: 'var(--yt-text)',
                                            borderRadius: 18, height: 36, width: 116, flexShrink: 0,
                                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                                            fontWeight: 500, fontSize: 14, whiteSpace: 'nowrap',
                                        }}><Settings2 size={16} /> Kelola</Link>
                                    ) : (
                                    <button
                                        disabled={pending[`sub:${channel.id}`]}
                                        aria-pressed={subscribed}
                                        onClick={() => void toggleSubscribe(channel.id).then((r) => setMessage(r.ok ? '' : (r.message ?? 'Silakan masuk dulu.')))}
                                        style={{
                                            background: subscribed ? 'var(--yt-surface-2)' : 'var(--yt-text)',
                                            color: subscribed ? 'var(--yt-text)' : 'var(--yt-bg)',
                                            border: 0, borderRadius: 18, padding: '0 16px', height: 36,
                                            fontWeight: 500, cursor: 'pointer', fontSize: 14, flexShrink: 0, width: 116, textAlign: 'center', whiteSpace: 'nowrap',
                                            fontFamily: 'inherit', opacity: pending[`sub:${channel.id}`] ? 0.6 : 1,
                                        }}
                                    >
                                        {subscribed ? 'Subscribed' : 'Subscribe'}
                                    </button>
                                    )}
                                </>
                            )}
                            <span className="watch-spacer" style={{ flex: 1 }} />
                            <span className="watch-actions">
                                <span style={{ display: 'inline-flex', background: 'var(--yt-surface-2)', borderRadius: 20, overflow: 'hidden', height: 36, flexShrink: 0 }}>
                                    <button disabled={pending[`react:${camera.videoId ?? 0}`]} aria-pressed={reaction === 'like'}
                                        onClick={() => void reactAction((camera.videoId ?? 0), 'like')}
                                        style={{ ...actionBtn, opacity: pending[`react:${camera.videoId ?? 0}`] ? 0.6 : 1 }} aria-label="Suka">
                                        <ThumbsUp size={19} fill={reaction === 'like' ? 'currentColor' : 'none'} />
                                        <span className="yt-count">{likes}</span>
                                    </button>
                                    <span style={{ width: 1, background: 'var(--yt-border)', margin: '8px 0' }} />
                                    <button disabled={pending[`react:${camera.videoId ?? 0}`]} aria-pressed={reaction === 'dislike'}
                                        onClick={() => void reactAction((camera.videoId ?? 0), 'dislike')}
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
                                CCTV {camera.nama} — {camera.wilayah}, Pulau Jawa. Sumber: {camera.sumber}.
                                {channel && (
                                    <> Channel: <Link href={`/channel/${channel.handle}`} style={{ color: 'var(--yt-blue)' }}>{channel.name}</Link>.</>
                                )}
                            </div>
                            <div style={{ marginTop: 4, color: 'var(--yt-muted)', fontSize: 13 }}>
                                Kategori: {camera.kategori} · Status kamera: {status}
                            </div>
                            <Weather wilayah={camera.wilayah} />
                        </motion.div>

                        <div className="watch-comments">
                            <LiveComments room={camera.id} initial={comments} title="Komentar" />
                        </div>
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
                            void toggleSaved((camera.videoId ?? 0)).then((r) => setMessage(r.ok ? '' : (r.message ?? 'Silakan masuk dulu.')));
                            setSaveOpen(false);
                        }}
                    />
                    <Link href="/library" className="yt-chip" style={{ justifyContent: 'center' }}>
                        Buka Library / Playlist
                    </Link>
                </div>
            </BottomSheet>
        </AppLayout>
    );
}

const actionBtn: React.CSSProperties = {
    background: 'transparent', border: 0, color: 'var(--yt-text)', cursor: 'pointer',
    display: 'inline-flex', alignItems: 'center', gap: 7, padding: '0 14px', fontSize: 14, fontWeight: 500,
};
