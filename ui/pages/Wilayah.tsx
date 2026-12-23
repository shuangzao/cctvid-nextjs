import { Head, Link, usePage } from '@inertiajs/react';
import { BadgeCheck } from 'lucide-react';
import ChannelAvatar from '../components/ChannelAvatar';
import AppLayout from '../layouts/AppLayout';
import type { Channel } from '../lib/types';
import { PROVINSI_JAWA, SCOPE_WILAYAH } from '../lib/provinsi';

interface Props {
    [key: string]: unknown;
    channels: Channel[];
    stats: { onlineNow: number; totalCameras: number };
}

export default function Wilayah() {
    const { channels, stats } = usePage<Props>().props;
    return (
        <AppLayout>
            <Head title="Explore — CCTVID" />
            <div className="page-gutter" style={{ padding: '24px 24px 40px', maxWidth: 1400, margin: '0 auto' }}>
                <h1 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 4px' }}>Explore</h1>
                <p style={{ color: 'var(--yt-muted)', margin: '0 0 28px', fontSize: 14 }}>
                    {channels.length} channel · {stats.totalCameras} kamera · Scope {SCOPE_WILAYAH}
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '0 0 28px' }}>
                    {PROVINSI_JAWA.map((prov) => (
                        <span key={prov.slug} className="yt-chip" style={{ cursor: 'default' }}>
                            {prov.nama}
                        </span>
                    ))}
                </div>
                <div
                    style={{
                        display: 'grid',
                        gap: '36px 16px',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                    }}
                >
                    {channels.map((channel) => (
                        <Link
                            key={channel.id}
                            href={`/channel/${channel.handle}`}
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                textAlign: 'center',
                                minWidth: 0,
                            }}
                        >
                            <ChannelAvatar name={channel.name} size={88} src={channel.avatarUrl} />
                            <span
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    marginTop: 14,
                                    fontSize: 15,
                                    fontWeight: 500,
                                    lineHeight: '20px',
                                    maxWidth: '100%',
                                }}
                            >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {channel.name}
                                </span>
                                {channel.verified && <BadgeCheck size={14} color="var(--yt-muted)" />}
                            </span>
                            <span style={{ fontSize: 13, color: 'var(--yt-muted)', lineHeight: '19px' }}>
                                @{channel.handle}
                            </span>
                            <span style={{ fontSize: 13, color: 'var(--yt-muted)', lineHeight: '19px' }}>
                                {channel.videoCount} kamera · {channel.subscriberCount} subscriber
                            </span>
                        </Link>
                    ))}
                </div>
            </div>
        </AppLayout>
    );
}
