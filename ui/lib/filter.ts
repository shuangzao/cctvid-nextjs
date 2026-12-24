/** Filter Beranda multi-dimensi: tiap dimensi bisa digabung (AND).
 *  URL: ?kategori=tol&audio=1&status=online&provinsi=Jawa+Barat
 *       &wilayah=Kota+Bandung&sort=nama
 *  Param lama filter=bersuara|media|pemerintah|tol|kampus|online|offline
 *  (nav bawah, header, tautan lama) diterjemahkan ke dimensi yang sama. */
export interface HomeFilters {
    kategori: string; // '' | pemerintah | tol | media | kampus
    audio: boolean;
    status: string; // semua | online | offline
    provinsi: string;
    wilayah: string;
    sort: string; // rekomendasi | nama | wilayah
}

export const DEFAULT_FILTERS: HomeFilters = {
    kategori: '', audio: false, status: 'semua', provinsi: '', wilayah: '', sort: 'rekomendasi',
};

export const KATEGORI_OPTIONS = [
    { key: 'pemerintah', label: 'Pemerintah' },
    { key: 'tol', label: 'Tol' },
    { key: 'media', label: 'Media' },
    { key: 'kampus', label: 'Kampus & Sekolah' },
] as const;

export const STATUS_OPTIONS = [
    { key: 'semua', label: 'Semua' },
    { key: 'online', label: 'Online' },
    { key: 'offline', label: 'Offline' },
] as const;

export const SORT_OPTIONS = [
    { key: 'rekomendasi', label: 'Rekomendasi' },
    { key: 'nama', label: 'Nama A–Z' },
    { key: 'wilayah', label: 'Wilayah A–Z' },
] as const;

export function kategoriLabel(key: string): string {
    return KATEGORI_OPTIONS.find((o) => o.key === key)?.label ?? key;
}
export function sortLabel(key: string): string {
    return SORT_OPTIONS.find((o) => o.key === key)?.label ?? key;
}

/** Baca filter dari query (URLSearchParams atau objek searchParams Next). */
export function parseFilters(get: (name: string) => string | null | undefined): HomeFilters {
    const filters: HomeFilters = { ...DEFAULT_FILTERS };
    const legacy = (get('filter') ?? '').toLowerCase();
    if (legacy === 'bersuara' || legacy === 'audio') filters.audio = true;
    else if (legacy === 'online' || legacy === 'offline') filters.status = legacy;
    else if (KATEGORI_OPTIONS.some((o) => o.key === legacy)) filters.kategori = legacy;

    const kategori = (get('kategori') ?? '').toLowerCase();
    if (KATEGORI_OPTIONS.some((o) => o.key === kategori)) filters.kategori = kategori;
    const audio = get('audio');
    if (audio === '1' || audio === 'true') filters.audio = true;
    const status = (get('status') ?? '').toLowerCase();
    if (status === 'online' || status === 'offline') filters.status = status;
    filters.provinsi = get('provinsi') ?? '';
    filters.wilayah = get('wilayah') ?? '';
    const sort = (get('sort') ?? '').toLowerCase();
    if (SORT_OPTIONS.some((o) => o.key === sort)) filters.sort = sort;
    return filters;
}

/** Tulis filter ke URLSearchParams (param lain dipertahankan, filter= lama dibuang). */
export function writeFilters(params: URLSearchParams, filters: HomeFilters): URLSearchParams {
    for (const key of ['filter', 'kategori', 'audio', 'status', 'provinsi', 'wilayah', 'sort']) {
        params.delete(key);
    }
    if (filters.kategori) params.set('kategori', filters.kategori);
    if (filters.audio) params.set('audio', '1');
    if (filters.status !== 'semua') params.set('status', filters.status);
    if (filters.provinsi) params.set('provinsi', filters.provinsi);
    if (filters.wilayah) params.set('wilayah', filters.wilayah);
    if (filters.sort !== 'rekomendasi') params.set('sort', filters.sort);
    return params;
}

export function activeFilterCount(filters: HomeFilters): number {
    return (filters.kategori ? 1 : 0) + (filters.audio ? 1 : 0)
        + (filters.status !== 'semua' ? 1 : 0) + (filters.provinsi ? 1 : 0)
        + (filters.wilayah ? 1 : 0) + (filters.sort !== 'rekomendasi' ? 1 : 0);
}

export function filtersEqual(a: HomeFilters, b: HomeFilters): boolean {
    return a.kategori === b.kategori && a.audio === b.audio && a.status === b.status
        && a.provinsi === b.provinsi && a.wilayah === b.wilayah && a.sort === b.sort;
}
