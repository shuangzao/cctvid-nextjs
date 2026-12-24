'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, MapPin, Navigation, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import Sheet from '../components/Sheet';
import CameraCard from '../components/CameraCard';
import { FilterSummarySkeleton, Skel, VideoGridSkeleton } from '../components/Skeletons';
import { useStatusMap } from '../components/status';
import AppLayout from '../layouts/AppLayout';
import {
    DEFAULT_FILTERS, KATEGORI_OPTIONS, SORT_OPTIONS, STATUS_OPTIONS,
    activeFilterCount, filtersEqual, kategoriLabel, parseFilters, sortLabel, writeFilters,
    type HomeFilters,
} from '../lib/filter';
import type { Camera } from '../lib/types';

type FilterCounts = Record<string, number>;

interface WilayahItem { nama: string; slug: string; jumlah: number; provinsi: string | null; audio: number }
interface ProvinsiItem { nama: string; slug: string; jumlah: number; wilayah: number }

interface Props {
    cameras: Camera[];
    totalCamerasHome: number;
    initialTotal: number;
    initialFilters: HomeFilters;
    filterCounts?: FilterCounts;
    wilayah: WilayahItem[];
    provinsiList: ProvinsiItem[];
}

const PAGE_SIZE = 144;
const fmt = (n: number) => n.toLocaleString('id-ID');

interface UserLocation {
    lat?: number;
    lng?: number;
    wilayah: string;
    source: 'gps' | 'manual';
}

const LOCATION_KEY = 'cctvid-lokasi';

function loadLocation(): UserLocation | null {
    try {
        const raw = localStorage.getItem(LOCATION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as UserLocation;
        return parsed && parsed.wilayah ? parsed : null;
    } catch {
        return null;
    }
}

export default function Home({
    cameras: initialCameras, totalCamerasHome, initialTotal, initialFilters,
    filterCounts, wilayah, provinsiList,
}: Props) {
    const statusMap = useStatusMap();
    const [filters, setFilters] = useState<HomeFilters>(initialFilters);
    const filtersRef = useRef(filters);
    filtersRef.current = filters;
    const [cameras, setCameras] = useState<Camera[]>(initialCameras);
    const [total, setTotal] = useState(initialTotal);
    const [counts, setCounts] = useState<FilterCounts>(filterCounts ?? {});
    const [nextOffset, setNextOffset] = useState(initialCameras.length);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');
    const [filterSheet, setFilterSheet] = useState(false);
    const abortRef = useRef<AbortController | null>(null);
    const firstRun = useRef(true);
    const [location, setLocation] = useState<UserLocation | null>(() => loadLocation());
    const locationRef = useRef(location);
    locationRef.current = location;
    const [locationSheet, setLocationSheet] = useState(false);
    const [locationBusy, setLocationBusy] = useState(false);
    const [locationError, setLocationError] = useState('');

    const patch = useCallback((part: Partial<HomeFilters>) => {
        setFilters((prev) => {
            const next = { ...prev, ...part };
            return filtersEqual(prev, next) ? prev : next;
        });
    }, []);

    const fetchPage = useCallback(async (active: HomeFilters, offset: number, append: boolean) => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        if (append) setLoadingMore(true);
        else setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams({ offset: String(offset), limit: String(PAGE_SIZE) });
            writeFilters(params, active);
            // Dekatmu hanya memengaruhi urutan Rekomendasi; pada urutan
            // Nama/Wilayah jangan kirim agar urutannya murni abjad.
            const loc = locationRef.current;
            if (active.sort === 'rekomendasi' && loc) {
                if (loc.lat !== undefined && loc.lng !== undefined) {
                    params.set('lat', String(loc.lat));
                    params.set('lng', String(loc.lng));
                }
                if (loc.wilayah) params.set('dekat', loc.wilayah);
            }
            const response = await fetch(`/api/cameras?${params.toString()}`, { signal: controller.signal });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!data.ok) throw new Error('Respons tidak valid');
            const rows: Camera[] = data.cameras ?? [];
            setTotal(typeof data.total === 'number' ? data.total : rows.length);
            if (data.counts) setCounts(data.counts);
            setNextOffset(offset + rows.length);
            setCameras((previous) => {
                if (!append) return rows;
                const seen = new Set(previous.map((camera) => camera.id));
                return [...previous, ...rows.filter((camera) => !seen.has(camera.id))];
            });
        } catch (caught) {
            if ((caught as Error)?.name !== 'AbortError') {
                setError('Filter gagal dimuat. Periksa koneksi lalu coba lagi.');
                if (!append) setCameras([]);
            }
        } finally {
            if (abortRef.current === controller) {
                setLoading(false);
                setLoadingMore(false);
            }
        }
    }, []);

    // Filter disaring di server atas seluruh kamera, bukan hanya halaman
    // pertama yang sudah termuat, jadi kombinasi filter tidak kosong palsu.
    // URL selalu mencerminkan filter aktif (param lama filter= dinormalkan).
    useEffect(() => {
        const params = writeFilters(new URLSearchParams(window.location.search), filters);
        const query = params.toString();
        window.history.replaceState(null, '', query ? `/?${query}` : '/');

        if (firstRun.current) {
            firstRun.current = false;
            // Render server sudah sesuai URL; hanya lokasi tersimpan yang
            // perlu mengurutkan ulang rekomendasi.
            if (!locationRef.current || filters.sort !== 'rekomendasi') return;
        }
        void fetchPage(filters, 0, false);
    }, [filters, fetchPage]);

    // Nav Media/Ada suara mengubah query tanpa remount: ikuti lewat event
    // dari AppLayout + popstate, kalau tidak klik menu terasa tidak
    // bereaksi saat sudah di Beranda.
    useEffect(() => {
        const applyFromUrl = () => {
            const next = parseFilters((name) => new URLSearchParams(window.location.search).get(name));
            setFilters((prev) => (filtersEqual(prev, next) ? prev : next));
        };
        window.addEventListener('cctvid-filter-nav', applyFromUrl);
        window.addEventListener('popstate', applyFromUrl);
        return () => {
            window.removeEventListener('cctvid-filter-nav', applyFromUrl);
            window.removeEventListener('popstate', applyFromUrl);
        };
    }, []);

    const hasMore = nextOffset < total;
    const activeCount = activeFilterCount(filters);

    const applyLocation = useCallback((next: UserLocation | null) => {
        setLocation(next);
        locationRef.current = next;
        try {
            if (next) localStorage.setItem(LOCATION_KEY, JSON.stringify(next));
            else localStorage.removeItem(LOCATION_KEY);
        } catch { /* abaikan */ }
        setLocationSheet(false);
        setLocationError('');
        void fetchPage(filtersRef.current, 0, false);
    }, [fetchPage]);

    const useGps = useCallback(() => {
        setLocationError('');
        if (!window.isSecureContext || !navigator.geolocation) {
            setLocationError('Lokasi GPS butuh HTTPS. Di alamat HTTP ini pilih wilayah manual di bawah, atau buka lewat domain HTTPS.');
            return;
        }
        setLocationBusy(true);
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const { latitude, longitude } = position.coords;
                try {
                    const response = await fetch(`/api/cameras?limit=1&lat=${latitude}&lng=${longitude}`);
                    const data = await response.json();
                    const nearest: string = data.nearestWilayah ?? 'Wilayahmu';
                    applyLocation({ lat: latitude, lng: longitude, wilayah: nearest, source: 'gps' });
                } catch {
                    applyLocation({ lat: latitude, lng: longitude, wilayah: 'Wilayahmu', source: 'gps' });
                } finally {
                    setLocationBusy(false);
                }
            },
            () => {
                setLocationBusy(false);
                setLocationError('Izin lokasi ditolak atau GPS gagal. Pilih wilayah manual di bawah.');
            },
            { timeout: 10000, maximumAge: 300000 },
        );
    }, [applyLocation]);

    const pickProvinsi = (provinsi: string) => {
        // Wilayah terpilih yang bukan di provinsi baru ikut dibersihkan,
        // kalau tidak hasil selalu kosong tanpa sebab yang terlihat.
        const keepWilayah = filters.wilayah
            && wilayah.some((w) => w.nama === filters.wilayah && (!provinsi || w.provinsi === provinsi));
        patch({ provinsi, wilayah: keepWilayah ? filters.wilayah : '' });
    };

    const pickWilayah = (nama: string) => {
        const item = wilayah.find((w) => w.nama === nama);
        patch({ wilayah: nama, provinsi: item?.provinsi ?? (nama ? filters.provinsi : filters.provinsi) });
    };

    const wilayahOptions = useMemo(
        () => wilayah
            .filter((w) => !filters.provinsi || w.provinsi === filters.provinsi)
            .sort((a, b) => b.jumlah - a.jumlah || a.nama.localeCompare(b.nama, 'id')),
        [wilayah, filters.provinsi],
    );
    const wilayahByProvinsi = useMemo(() => {
        const groups = new Map<string, WilayahItem[]>();
        for (const w of wilayahOptions) {
            const key = w.provinsi ?? 'Lainnya';
            groups.set(key, [...(groups.get(key) ?? []), w]);
        }
        return [...groups.entries()];
    }, [wilayahOptions]);

    const heading = filters.wilayah || filters.provinsi;
    const summaryParts: { key: string; label: string; clear: () => void }[] = [];
    if (filters.wilayah) summaryParts.push({ key: 'wilayah', label: filters.wilayah, clear: () => patch({ wilayah: '' }) });
    if (filters.provinsi) summaryParts.push({ key: 'provinsi', label: filters.provinsi, clear: () => patch({ provinsi: '' }) });
    if (filters.kategori) summaryParts.push({ key: 'kategori', label: kategoriLabel(filters.kategori), clear: () => patch({ kategori: '' }) });
    if (filters.audio) summaryParts.push({ key: 'audio', label: 'Ada suara', clear: () => patch({ audio: false }) });
    if (filters.status !== 'semua') summaryParts.push({ key: 'status', label: filters.status === 'online' ? 'Online' : 'Offline', clear: () => patch({ status: 'semua' }) });
    if (filters.sort !== 'rekomendasi') summaryParts.push({ key: 'sort', label: `Urut: ${sortLabel(filters.sort)}`, clear: () => patch({ sort: 'rekomendasi' }) });

    // Hitungan 0 disembunyikan: snapshot status bisa belum terisi, chip
    // "Online 0" menyesatkan seolah tidak ada kamera online sama sekali.
    const chipCount = (key: string) => {
        if (loading) return <Skel h={12} w="28px" radius={4} />;
        return typeof counts[key] === 'number' && counts[key] > 0 ? ` ${fmt(counts[key])}` : '';
    };

    return (
        <AppLayout totalCameras={totalCamerasHome}>
            <div className="chip-bar">
                <div className="chip-row no-scrollbar" role="group" aria-label="Filter kamera" aria-busy={loading}>
                    <button
                        type="button"
                        className={`yt-chip${activeCount > 0 ? ' active' : ''}`}
                        aria-haspopup="dialog"
                        onClick={() => setFilterSheet(true)}
                    >
                        <SlidersHorizontal size={15} />
                        Filter{activeCount > 0 ? ` · ${activeCount}` : ''}
                    </button>
                    <button
                        type="button"
                        className={`yt-chip${location ? ' active' : ''}`}
                        aria-pressed={Boolean(location)}
                        onClick={() => setLocationSheet(true)}
                    >
                        <MapPin size={15} />
                        {locationBusy
                            ? <Skel h={13} w="92px" radius={4} />
                            : location ? `Dekat ${location.wilayah}` : 'Dekatmu'}
                    </button>
                    <button
                        type="button"
                        className={`yt-chip${activeCount === 0 ? ' active' : ''}`}
                        aria-pressed={activeCount === 0}
                        onClick={() => setFilters(DEFAULT_FILTERS)}
                    >
                        Semua{chipCount('semua')}
                    </button>
                    {KATEGORI_OPTIONS.map((item) => (
                        <button
                            key={item.key}
                            type="button"
                            className={`yt-chip${filters.kategori === item.key ? ' active' : ''}`}
                            aria-pressed={filters.kategori === item.key}
                            onClick={() => patch({ kategori: filters.kategori === item.key ? '' : item.key })}
                        >
                            {item.label}{chipCount(item.key)}
                        </button>
                    ))}
                    <button
                        type="button"
                        className={`yt-chip${filters.audio ? ' active' : ''}`}
                        aria-pressed={filters.audio}
                        onClick={() => patch({ audio: !filters.audio })}
                    >
                        {filters.audio && <Check size={14} />}
                        Ada suara{chipCount('bersuara')}
                    </button>
                    <button
                        type="button"
                        className={`yt-chip${filters.status === 'online' ? ' active' : ''}`}
                        aria-pressed={filters.status === 'online'}
                        onClick={() => patch({ status: filters.status === 'online' ? 'semua' : 'online' })}
                    >
                        Online{chipCount('online')}
                    </button>
                </div>
            </div>

            <div className="page-gutter filter-summary">
                {heading && <h1 className="filter-heading">{heading}</h1>}
                <div className="filter-summary-row" aria-live="polite">
                    {loading ? <FilterSummarySkeleton /> : (
                        <span className="filter-total">
                            {`${fmt(total)} kamera${activeCount > 0 ? ` dari ${fmt(totalCamerasHome)}` : ''}`}
                        </span>
                    )}
                    {summaryParts.map((part) => (
                        <button
                            key={part.key}
                            type="button"
                            className="yt-chip active filter-active-chip"
                            aria-label={`Hapus filter ${part.label}`}
                            onClick={part.clear}
                        >
                            {part.label} <X size={13} />
                        </button>
                    ))}
                    {activeCount > 0 && (
                        <button type="button" className="filter-reset" onClick={() => setFilters(DEFAULT_FILTERS)}>
                            <RotateCcw size={13} /> Reset
                        </button>
                    )}
                </div>
            </div>

            <div className="home-grid-wrap">
                {loading ? (
                    <VideoGridSkeleton count={12} />
                ) : (
                    <div className="video-grid">
                        {cameras.map((camera) => (
                            <CameraCard key={camera.id} camera={camera} statusMap={statusMap} />
                        ))}
                    </div>
                )}
                {!loading && error && (
                    <div className="empty-state">
                        <p style={{ color: 'var(--yt-error)' }}>{error}</p>
                        <button type="button" className="yt-pill" onClick={() => void fetchPage(filters, 0, false)}>
                            Coba lagi
                        </button>
                    </div>
                )}
                {!loading && !error && cameras.length === 0 && (
                    <div className="empty-state">
                        <p>Tidak ada kamera yang cocok dengan kombinasi filter ini.</p>
                        <button type="button" className="yt-pill" onClick={() => setFilters(DEFAULT_FILTERS)}>
                            Reset filter
                        </button>
                    </div>
                )}
                {loadingMore && <div style={{ marginTop: 40 }}><VideoGridSkeleton count={6} /></div>}
                {!loading && hasMore && (
                    <div style={{ textAlign: 'center', paddingTop: 36 }}>
                        <button
                            type="button"
                            className="yt-pill"
                            disabled={loadingMore}
                            onClick={() => void fetchPage(filters, nextOffset, true)}
                        >
                            {loadingMore
                                ? <Skel h={14} w="132px" radius={4} />
                                : `Muat lagi (${fmt(total - nextOffset)} tersisa)`}
                        </button>
                    </div>
                )}
            </div>

            <Sheet
                open={filterSheet}
                title="Filter kamera"
                onClose={() => setFilterSheet(false)}
                footer={(
                    <>
                        <button
                            type="button"
                            className="yt-pill"
                            disabled={activeCount === 0}
                            style={{ marginRight: 'auto', opacity: activeCount === 0 ? 0.5 : 1 }}
                            onClick={() => setFilters(DEFAULT_FILTERS)}
                        >
                            <RotateCcw size={15} /> Reset
                        </button>
                        <button
                            type="button"
                            className="yt-pill filter-apply"
                            onClick={() => setFilterSheet(false)}
                        >
                            {loading
                                ? <Skel h={14} w="124px" radius={4} />
                                : `Lihat ${fmt(total)} kamera`}
                        </button>
                    </>
                )}
            >
                <div className="filter-sheet">
                    <section>
                        <h3>Kategori</h3>
                        <div className="filter-chip-wrap">
                            <button type="button" className={`yt-chip${!filters.kategori ? ' active' : ''}`}
                                aria-pressed={!filters.kategori} onClick={() => patch({ kategori: '' })}>
                                Semua{chipCount('semua')}
                            </button>
                            {KATEGORI_OPTIONS.map((item) => (
                                <button key={item.key} type="button"
                                    className={`yt-chip${filters.kategori === item.key ? ' active' : ''}`}
                                    aria-pressed={filters.kategori === item.key}
                                    onClick={() => patch({ kategori: filters.kategori === item.key ? '' : item.key })}>
                                    {item.label}{chipCount(item.key)}
                                </button>
                            ))}
                        </div>
                    </section>
                    <section>
                        <h3>Status</h3>
                        <div className="filter-chip-wrap">
                            {STATUS_OPTIONS.map((item) => (
                                <button key={item.key} type="button"
                                    className={`yt-chip${filters.status === item.key ? ' active' : ''}`}
                                    aria-pressed={filters.status === item.key}
                                    onClick={() => patch({ status: item.key })}>
                                    {item.label}{item.key !== 'semua' ? chipCount(item.key) : ''}
                                </button>
                            ))}
                        </div>
                    </section>
                    <section>
                        <button
                            type="button"
                            className="filter-toggle-row"
                            aria-pressed={filters.audio}
                            onClick={() => patch({ audio: !filters.audio })}
                        >
                            <span>
                                <strong>Ada suara</strong>
                                <small>Hanya kamera dengan suara asli{chipCount('bersuara') ? ` ·${chipCount('bersuara')} kamera` : ''}</small>
                            </span>
                            <span className={`yt-toggle${filters.audio ? ' on' : ''}`} aria-hidden="true" />
                        </button>
                    </section>
                    <section>
                        <h3><label htmlFor="filter-provinsi">Provinsi</label></h3>
                        <select
                            id="filter-provinsi"
                            className="yt-select"
                            value={filters.provinsi}
                            onChange={(e) => pickProvinsi(e.target.value)}
                        >
                            <option value="">Semua provinsi ({fmt(totalCamerasHome)} kamera)</option>
                            {provinsiList.map((p) => (
                                <option key={p.slug} value={p.nama}>
                                    {p.nama} — {fmt(p.jumlah)} kamera · {p.wilayah} wilayah
                                </option>
                            ))}
                        </select>
                    </section>
                    <section>
                        <h3><label htmlFor="filter-wilayah">Wilayah</label></h3>
                        <select
                            id="filter-wilayah"
                            className="yt-select"
                            value={filters.wilayah}
                            onChange={(e) => pickWilayah(e.target.value)}
                        >
                            <option value="">
                                {filters.provinsi
                                    ? `Semua wilayah di ${filters.provinsi}`
                                    : `Semua wilayah (${wilayah.length})`}
                            </option>
                            {wilayahByProvinsi.map(([prov, rows]) => (
                                <optgroup key={prov} label={prov}>
                                    {rows.map((w) => (
                                        <option key={w.slug} value={w.nama}>
                                            {w.nama} — {fmt(w.jumlah)} kamera{w.audio > 0 ? ` · ${w.audio} suara` : ''}
                                        </option>
                                    ))}
                                </optgroup>
                            ))}
                        </select>
                    </section>
                    <section>
                        <h3>Urutan</h3>
                        <div className="filter-chip-wrap">
                            {SORT_OPTIONS.map((item) => (
                                <button key={item.key} type="button"
                                    className={`yt-chip${filters.sort === item.key ? ' active' : ''}`}
                                    aria-pressed={filters.sort === item.key}
                                    onClick={() => patch({ sort: item.key })}>
                                    {item.label}
                                </button>
                            ))}
                        </div>
                    </section>
                </div>
            </Sheet>

            <Sheet open={locationSheet} title="Rekomendasi dekatmu" onClose={() => setLocationSheet(false)}>
                <p style={{ color: 'var(--yt-muted)', fontSize: 14, margin: '4px 4px 12px' }}>
                    Kamera di wilayahmu dan sekitarnya naik ke atas pada urutan Rekomendasi.
                    Lokasi hanya dipakai mengurutkan dan tersimpan di HP ini.
                </p>
                <button
                    type="button"
                    className="yt-pill"
                    disabled={locationBusy}
                    onClick={useGps}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 4px 12px' }}
                >
                    <Navigation size={16} />
                    {locationBusy ? 'Mencari lokasi…' : 'Gunakan lokasi saya'}
                </button>
                {locationError && (
                    <p style={{ color: 'var(--yt-error)', fontSize: 14, margin: '0 4px 12px' }}>{locationError}</p>
                )}
                {location && (
                    <button
                        type="button"
                        className="yt-pill"
                        onClick={() => applyLocation(null)}
                        style={{ margin: '0 4px 12px' }}
                    >
                        Hapus lokasi ({location.wilayah})
                    </button>
                )}
                <p style={{ fontWeight: 600, fontSize: 14, margin: '8px 4px' }}>Atau pilih wilayah manual</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 4px 8px' }}>
                    {wilayah
                        .filter((item) => !item.nama.startsWith('Tol '))
                        .sort((a, b) => b.jumlah - a.jumlah || a.nama.localeCompare(b.nama, 'id'))
                        .map((item) => (
                            <button
                                key={item.slug}
                                type="button"
                                className={`yt-chip${location?.wilayah === item.nama ? ' active' : ''}`}
                                aria-pressed={location?.wilayah === item.nama}
                                onClick={() => applyLocation({ wilayah: item.nama, source: 'manual' })}
                            >
                                {item.nama} {fmt(item.jumlah)}
                            </button>
                        ))}
                </div>
            </Sheet>
        </AppLayout>
    );
}
