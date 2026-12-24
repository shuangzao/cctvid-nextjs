'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import Sheet from '../components/Sheet';
import CameraCard from '../components/CameraCard';
import { VideoGridSkeleton } from '../components/Skeletons';
import { useStatusMap } from '../components/status';
import AppLayout from '../layouts/AppLayout';
import type { Camera } from '../lib/types';

type FilterCounts = Record<string, number>;

interface Props {
    cameras: Camera[];
    totalCamerasHome: number;
    filterCounts?: FilterCounts;
    wilayah: { nama: string; slug: string; jumlah: number }[];
}

const FILTERS = [
    { key: 'semua', label: 'Semua' },
    { key: 'online', label: 'Online' },
    { key: 'offline', label: 'Offline' },
    { key: 'pemerintah', label: 'Pemerintah' },
    { key: 'tol', label: 'Tol' },
    { key: 'media', label: 'Media' },
    { key: 'kampus', label: 'Kampus & Sekolah' },
    { key: 'bersuara', label: 'Ada suara' },
];

const PAGE_SIZE = 144;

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

function initialFromUrl(name: string): string {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get(name) ?? '';
}

export default function Home({ cameras: initialCameras, totalCamerasHome, filterCounts, wilayah }: Props) {
    const statusMap = useStatusMap();
    const [filter, setFilter] = useState(() => {
        const fromUrl = initialFromUrl('filter');
        return FILTERS.some((item) => item.key === fromUrl) ? fromUrl : 'semua';
    });
    const [wilayahFilter, setWilayahFilter] = useState(() => initialFromUrl('wilayah'));
    const [cameras, setCameras] = useState<Camera[]>(initialCameras);
    const [total, setTotal] = useState(totalCamerasHome);
    const [counts, setCounts] = useState<FilterCounts>(filterCounts ?? {});
    const [nextOffset, setNextOffset] = useState(initialCameras.length);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');
    const abortRef = useRef<AbortController | null>(null);
    const firstRun = useRef(true);
    const [location, setLocation] = useState<UserLocation | null>(() => loadLocation());
    const locationRef = useRef(location);
    locationRef.current = location;
    const [locationSheet, setLocationSheet] = useState(false);
    const [locationBusy, setLocationBusy] = useState(false);
    const [locationError, setLocationError] = useState('');

    const fetchPage = useCallback(async (activeFilter: string, activeWilayah: string, offset: number, append: boolean) => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        if (append) setLoadingMore(true);
        else setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams({
                offset: String(offset),
                limit: String(PAGE_SIZE),
                filter: activeFilter,
            });
            if (activeWilayah) params.set('wilayah', activeWilayah);
            const loc = locationRef.current;
            if (loc?.lat !== undefined && loc?.lng !== undefined) {
                params.set('lat', String(loc.lat));
                params.set('lng', String(loc.lng));
            }
            if (loc?.wilayah) params.set('dekat', loc.wilayah);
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
    // pertama yang sudah termuat, jadi chip tidak pernah kosong palsu.
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        if (filter === 'semua') params.delete('filter');
        else params.set('filter', filter);
        if (wilayahFilter) params.set('wilayah', wilayahFilter);
        else params.delete('wilayah');
        const query = params.toString();
        window.history.replaceState(null, '', query ? `/?${query}` : '/');

        if (firstRun.current) {
            firstRun.current = false;
            if (filter === 'semua' && !wilayahFilter && !locationRef.current) return;
        }
        void fetchPage(filter, wilayahFilter, 0, false);
    }, [filter, wilayahFilter, fetchPage]);

    // Nav Media/Ada suara mengubah query tanpa remount: ikuti lewat event
    // dari AppLayout + popstate, kalau tidak klik menu terasa tidak
    // bereaksi saat sudah di Beranda. (useSearchParams dihindari agar
    // Beranda tetap ter-render di server.)
    useEffect(() => {
        const applyFromUrl = () => {
            const params = new URLSearchParams(window.location.search);
            const urlFilter = params.get('filter') ?? '';
            const nextFilter = FILTERS.some((item) => item.key === urlFilter) ? urlFilter : 'semua';
            setFilter((prev) => (prev === nextFilter ? prev : nextFilter));
            const urlWilayah = params.get('wilayah') ?? '';
            setWilayahFilter((prev) => (prev === urlWilayah ? prev : urlWilayah));
        };
        window.addEventListener('cctvid-filter-nav', applyFromUrl);
        window.addEventListener('popstate', applyFromUrl);
        return () => {
            window.removeEventListener('cctvid-filter-nav', applyFromUrl);
            window.removeEventListener('popstate', applyFromUrl);
        };
    }, []);

    const hasMore = nextOffset < total;

    const applyLocation = useCallback((next: UserLocation | null) => {
        setLocation(next);
        locationRef.current = next;
        try {
            if (next) localStorage.setItem(LOCATION_KEY, JSON.stringify(next));
            else localStorage.removeItem(LOCATION_KEY);
        } catch { /* abaikan */ }
        setLocationSheet(false);
        setLocationError('');
        void fetchPage(filter, wilayahFilter, 0, false);
    }, [fetchPage, filter, wilayahFilter]);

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

    return (
        <AppLayout totalCameras={totalCamerasHome}>
            <div className="page-gutter" style={{
                position: 'sticky', top: 56, zIndex: 30, background: 'var(--yt-bg)',
                padding: '12px 24px',
            }}>
                <div className="no-scrollbar" style={{ display: 'flex', gap: 12, overflowX: 'auto' }}>
                    <button
                        className={`yt-chip${location ? ' active' : ''}`}
                        aria-pressed={Boolean(location)}
                        onClick={() => setLocationSheet(true)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}
                    >
                        <MapPin size={15} />
                        {location ? `Dekat ${location.wilayah}` : 'Dekatmu'}
                    </button>
                    {wilayahFilter && (
                        <button
                            className="yt-chip active"
                            aria-label={`Hapus filter wilayah ${wilayahFilter}`}
                            onClick={() => setWilayahFilter('')}
                        >
                            {wilayahFilter} ×
                        </button>
                    )}
                    {FILTERS.map((item) => (
                        <button
                            key={item.key}
                            className={`yt-chip${filter === item.key ? ' active' : ''}`}
                            aria-pressed={filter === item.key}
                            onClick={() => setFilter(item.key)}
                        >
                            {item.label}
                            {typeof counts[item.key] === 'number' ? ` ${counts[item.key]}` : ''}
                        </button>
                    ))}
                    {wilayah.map((item) => (
                        <button
                            key={item.slug}
                            className={`yt-chip${wilayahFilter === item.nama ? ' active' : ''}`}
                            aria-pressed={wilayahFilter === item.nama}
                            onClick={() => setWilayahFilter(wilayahFilter === item.nama ? '' : item.nama)}
                        >
                            {item.nama}
                        </button>
                    ))}
                </div>
            </div>
            <div className="home-grid-wrap" style={{ padding: '8px 24px 40px' }}>
                {loading ? (
                    <VideoGridSkeleton count={12} />
                ) : (
                    <div style={{
                        display: 'grid', gap: '40px 16px',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))',
                    }}>
                        {cameras.map((camera) => (
                            <CameraCard key={camera.id} camera={camera} statusMap={statusMap} />
                        ))}
                    </div>
                )}
                {!loading && error && (
                    <div style={{ padding: '32px 0', textAlign: 'center' }}>
                        <p style={{ color: 'var(--yt-error)', fontSize: 15 }}>{error}</p>
                        <button className="yt-pill" onClick={() => void fetchPage(filter, wilayahFilter, 0, false)}>
                            Coba lagi
                        </button>
                    </div>
                )}
                {!loading && !error && cameras.length === 0 && (
                    <p style={{ color: 'var(--yt-muted)', padding: '32px 0', fontSize: 15 }}>
                        Tidak ada kamera pada filter ini.
                    </p>
                )}
                {loadingMore && <VideoGridSkeleton count={6} />}
                {!loading && hasMore && (
                    <div style={{ textAlign: 'center', paddingTop: 36 }}>
                        <button
                            className="yt-pill"
                            disabled={loadingMore}
                            onClick={() => void fetchPage(filter, wilayahFilter, nextOffset, true)}
                        >
                            {loadingMore ? 'Memuat…' : 'Muat lagi'}
                        </button>
                    </div>
                )}
            </div>
            <Sheet open={locationSheet} title="Rekomendasi dekatmu" onClose={() => setLocationSheet(false)}>
                <p style={{ color: 'var(--yt-muted)', fontSize: 14, margin: '4px 4px 12px' }}>
                    Kamera di wilayahmu dan sekitarnya naik ke atas. Lokasi hanya dipakai
                    mengurutkan rekomendasi dan tersimpan di HP ini.
                </p>
                <button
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
                        .map((item) => (
                            <button
                                key={item.slug}
                                className={`yt-chip${location?.wilayah === item.nama ? ' active' : ''}`}
                                onClick={() => applyLocation({ wilayah: item.nama, source: 'manual' })}
                            >
                                {item.nama}
                            </button>
                        ))}
                </div>
            </Sheet>
        </AppLayout>
    );
}
