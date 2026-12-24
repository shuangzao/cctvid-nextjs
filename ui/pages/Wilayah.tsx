'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck } from 'lucide-react';
import ChannelAvatar from '../components/ChannelAvatar';
import AppLayout from '../layouts/AppLayout';
import { PROVINSI_JAWA, SCOPE_WILAYAH } from '../lib/provinsi';

interface WilayahItem { nama: string; slug: string; jumlah: number; provinsi: string | null; audio: number }
interface Props { wilayah: WilayahItem[]; totalCameras: number }

const fmt = (n: number) => n.toLocaleString('id-ID');

export default function Wilayah({ wilayah, totalCameras }: Props) {
    const [provinsi, setProvinsi] = useState<string | null>(null);

    const counts = useMemo(() => {
        const map = new Map<string, number>();
        for (const w of wilayah) {
            if (w.provinsi) map.set(w.provinsi, (map.get(w.provinsi) ?? 0) + 1);
        }
        return map;
    }, [wilayah]);

    const shown = useMemo(
        () => (provinsi ? wilayah.filter((w) => w.provinsi === provinsi) : wilayah),
        [wilayah, provinsi],
    );

    return (
        <AppLayout totalCameras={totalCameras}>
            <div className="page-gutter" style={{ padding: '16px 24px 40px', maxWidth: 1400, margin: '0 auto' }}>
                <h1 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 2px' }}>Explore</h1>
                <p style={{ color: 'var(--yt-muted)', margin: '0 0 14px', fontSize: 13 }}>
                    {wilayah.length} wilayah · {fmt(totalCameras)} kamera · {SCOPE_WILAYAH}
                </p>

                <div className="explore-chips" role="tablist" aria-label="Filter provinsi">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={provinsi === null}
                        className={`yt-chip${provinsi === null ? ' active' : ''}`}
                        onClick={() => setProvinsi(null)}
                    >
                        Semua
                    </button>
                    {PROVINSI_JAWA.filter((p) => counts.has(p.nama)).map((prov) => (
                        <button
                            key={prov.slug}
                            type="button"
                            role="tab"
                            aria-selected={provinsi === prov.nama}
                            className={`yt-chip${provinsi === prov.nama ? ' active' : ''}`}
                            onClick={() => setProvinsi(provinsi === prov.nama ? null : prov.nama)}
                        >
                            {prov.nama}
                            <span style={{ fontSize: 12, opacity: 0.65 }}>{counts.get(prov.nama)}</span>
                        </button>
                    ))}
                </div>

                <div className="explore-grid">
                    {shown.map((channel) => (
                        <Link
                            key={channel.slug}
                            href={`/?wilayah=${encodeURIComponent(channel.nama)}`}
                            className="explore-card"
                        >
                            <ChannelAvatar name={channel.nama} size={56} />
                            <span className="explore-card-name">
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {channel.nama}
                                </span>
                                {channel.audio > 0 && <BadgeCheck size={13} color="var(--yt-muted)" style={{ flexShrink: 0 }} />}
                            </span>
                            <span className="explore-card-meta">{channel.provinsi ?? 'Indonesia'}</span>
                            <span className="explore-card-meta">
                                {fmt(channel.jumlah)} kamera{channel.audio > 0 ? ` · ${channel.audio} suara` : ''}
                            </span>
                        </Link>
                    ))}
                </div>
                {shown.length === 0 && (
                    <p style={{ color: 'var(--yt-muted)', fontSize: 14, textAlign: 'center', padding: '32px 0' }}>
                        Tidak ada wilayah di provinsi ini.
                    </p>
                )}
            </div>
        </AppLayout>
    );
}
