'use client';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Compass, RotateCcw, Search, X } from 'lucide-react';
import ChannelAvatar from '../components/ChannelAvatar';
import { WilayahGridSkeleton } from '../components/Skeletons';
import AppLayout from '../layouts/AppLayout';
import { PROVINSI_JAWA, SCOPE_WILAYAH } from '../lib/provinsi';

interface WilayahItem { nama: string; slug: string; jumlah: number; provinsi: string | null; audio: number }
interface Props { wilayah: WilayahItem[]; totalCameras: number }

const fmt = (n: number) => n.toLocaleString('id-ID');
/** Nilai chip untuk wilayah tanpa provinsi tunggal (lintas provinsi/null). */
const LAINNYA = '__lainnya__';

type SortKey = 'terbanyak' | 'az';

export default function Wilayah({ wilayah, totalCameras }: Props) {
    const [provinsi, setProvinsi] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [sort, setSort] = useState<SortKey>('terbanyak');
    const [filterPending, startFilterTransition] = useTransition();
    const hydrated = useRef(false);

    // Provinsi diturunkan dari data, bukan daftar hardcode: provinsi baru di
    // data langsung punya chip. Urutan mengikuti daftar dikenal, sisanya
    // abjad di belakang; wilayah provinsi null dapat chip "Lainnya".
    const provinsiChips = useMemo(() => {
        const map = new Map<string, { wilayah: number; kamera: number }>();
        for (const w of wilayah) {
            const key = w.provinsi ?? LAINNYA;
            const entry = map.get(key) ?? { wilayah: 0, kamera: 0 };
            entry.wilayah += 1;
            entry.kamera += w.jumlah;
            map.set(key, entry);
        }
        const known = PROVINSI_JAWA.map((p) => p.nama).filter((nama) => map.has(nama));
        const unknown = [...map.keys()]
            .filter((nama) => nama !== LAINNYA && !known.includes(nama))
            .sort((a, b) => a.localeCompare(b, 'id'));
        return [...known, ...unknown, ...(map.has(LAINNYA) ? [LAINNYA] : [])]
            .map((nama) => ({ nama, ...map.get(nama)! }));
    }, [wilayah]);

    // Keadaan Explore di URL agar tombol Kembali dari Beranda memulihkannya.
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const prov = params.get('provinsi');
        if (prov && provinsiChips.some((p) => p.nama === prov)) setProvinsi(prov);
        const q = params.get('q');
        if (q) setQuery(q);
        if (params.get('sort') === 'az') setSort('az');
        hydrated.current = true;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => {
        if (!hydrated.current) return;
        const params = new URLSearchParams();
        if (provinsi) params.set('provinsi', provinsi);
        if (query.trim()) params.set('q', query.trim());
        if (sort !== 'terbanyak') params.set('sort', sort);
        const qs = params.toString();
        window.history.replaceState(null, '', qs ? `/wilayah?${qs}` : '/wilayah');
    }, [provinsi, query, sort]);

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        const rows = wilayah.filter((w) => {
            if (provinsi === LAINNYA && w.provinsi !== null) return false;
            if (provinsi && provinsi !== LAINNYA && w.provinsi !== provinsi) return false;
            if (q && !`${w.nama} ${w.provinsi ?? ''}`.toLowerCase().includes(q)) return false;
            return true;
        });
        return rows.sort((a, b) => (sort === 'az'
            ? a.nama.localeCompare(b.nama, 'id')
            : b.jumlah - a.jumlah || a.nama.localeCompare(b.nama, 'id')));
    }, [wilayah, provinsi, query, sort]);

    const shownKamera = shown.reduce((sum, w) => sum + w.jumlah, 0);
    const filtered = provinsi !== null || query.trim() !== '';
    const reset = () => startFilterTransition(() => { setProvinsi(null); setQuery(''); });

    const homeHref = (w: WilayahItem) => {
        const params = new URLSearchParams({ wilayah: w.nama });
        if (w.provinsi) params.set('provinsi', w.provinsi);
        return `/?${params.toString()}`;
    };

    return (
        <AppLayout totalCameras={totalCameras}>
            <div className="page-gutter explore-page">
                <h1 className="explore-title">Explore</h1>
                <p className="explore-subtitle">
                    {wilayah.length} wilayah · {fmt(totalCameras)} kamera · {SCOPE_WILAYAH}
                </p>

                <div className="explore-tools">
                    <div className="explore-search">
                        <Search size={18} color="var(--yt-muted)" style={{ flexShrink: 0 }} />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Cari wilayah atau provinsi…"
                            aria-label="Cari wilayah"
                        />
                        {query && (
                            <button type="button" aria-label="Hapus pencarian" onClick={() => setQuery('')}>
                                <X size={17} />
                            </button>
                        )}
                    </div>
                    <div className="explore-sort" role="group" aria-label="Urutan wilayah">
                        <button type="button" aria-pressed={sort === 'terbanyak'}
                            className={`yt-chip${sort === 'terbanyak' ? ' active' : ''}`}
                            onClick={() => startFilterTransition(() => setSort('terbanyak'))}>
                            Terbanyak
                        </button>
                        <button type="button" aria-pressed={sort === 'az'}
                            className={`yt-chip${sort === 'az' ? ' active' : ''}`}
                            onClick={() => startFilterTransition(() => setSort('az'))}>
                            A–Z
                        </button>
                    </div>
                </div>

                <div className="explore-chips no-scrollbar" role="group" aria-label="Filter provinsi">
                    <button
                        type="button"
                        aria-pressed={provinsi === null}
                        aria-label={`Semua provinsi, ${fmt(totalCameras)} kamera di ${wilayah.length} wilayah`}
                        className={`yt-chip${provinsi === null ? ' active' : ''}`}
                        onClick={() => startFilterTransition(() => setProvinsi(null))}
                    >
                        Semua <span className="chip-count">{fmt(totalCameras)}</span>
                    </button>
                    {provinsiChips.map((prov) => (
                        <button
                            key={prov.nama}
                            type="button"
                            aria-pressed={provinsi === prov.nama}
                            aria-label={`${prov.nama === LAINNYA ? 'Lainnya' : prov.nama}, ${fmt(prov.kamera)} kamera di ${prov.wilayah} wilayah`}
                            title={`${fmt(prov.kamera)} kamera · ${prov.wilayah} wilayah`}
                            className={`yt-chip${provinsi === prov.nama ? ' active' : ''}`}
                            onClick={() => startFilterTransition(() => setProvinsi(provinsi === prov.nama ? null : prov.nama))}
                        >
                            {prov.nama === LAINNYA ? 'Lainnya' : prov.nama}
                            <span className="chip-count">{fmt(prov.kamera)}</span>
                        </button>
                    ))}
                </div>

                <p className="explore-summary" aria-live="polite">
                    Menampilkan {shown.length} dari {wilayah.length} wilayah · {fmt(shownKamera)} kamera
                    {provinsi && ` · ${provinsi === LAINNYA ? 'Lainnya' : provinsi}`}
                    {query.trim() && ` · “${query.trim()}”`}
                </p>

                {filterPending ? (
                    <WilayahGridSkeleton />
                ) : shown.length === 0 ? (
                    <div className="empty-state">
                        <Compass size={40} color="var(--yt-muted)" />
                        <p>
                            Tidak ada wilayah yang cocok
                            {query.trim() && <> untuk “{query.trim()}”</>}
                            {provinsi && <> di {provinsi === LAINNYA ? 'Lainnya' : provinsi}</>}.
                        </p>
                        <button type="button" className="yt-pill" onClick={reset}>
                            <RotateCcw size={15} /> Reset pencarian &amp; filter
                        </button>
                    </div>
                ) : (
                    <div className="explore-grid">
                        {shown.map((channel) => (
                            <Link
                                key={channel.slug}
                                href={homeHref(channel)}
                                className="explore-card"
                                aria-label={`Lihat ${fmt(channel.jumlah)} kamera di ${channel.nama}${channel.provinsi ? `, ${channel.provinsi}` : ''}`}
                            >
                                <ChannelAvatar name={channel.nama} size={56} />
                                <span className="explore-card-name">{channel.nama}</span>
                                <span className="explore-card-meta">
                                    {channel.provinsi ?? (channel.nama.startsWith('Tol ')
                                        ? 'Ruas tol · lintas provinsi'
                                        : 'Indonesia')}
                                </span>
                                <span className="explore-card-meta">
                                    {fmt(channel.jumlah)} kamera{channel.audio > 0 ? ` · ${fmt(channel.audio)} suara` : ''}
                                </span>
                            </Link>
                        ))}
                    </div>
                )}
                {!filterPending && filtered && shown.length > 0 && (
                    <div style={{ textAlign: 'center', paddingTop: 28 }}>
                        <button type="button" className="yt-pill" onClick={reset}>
                            <RotateCcw size={15} /> Tampilkan semua wilayah
                        </button>
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
