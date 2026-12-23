/** Struktur wilayah CCTVID: scope seluruh Indonesia (kamera publik terverifikasi). */
export interface Provinsi {
    slug: string;
    nama: string;
    aktif: boolean;
}

export const PROVINSI_JAWA: Provinsi[] = [
    { slug: 'banten', nama: 'Banten', aktif: true },
    { slug: 'dki-jakarta', nama: 'DKI Jakarta', aktif: true },
    { slug: 'jawa-barat', nama: 'Jawa Barat', aktif: true },
    { slug: 'jawa-tengah', nama: 'Jawa Tengah', aktif: true },
    { slug: 'di-yogyakarta', nama: 'DI Yogyakarta', aktif: true },
    { slug: 'jawa-timur', nama: 'Jawa Timur', aktif: true },
    { slug: 'sumatera-barat', nama: 'Sumatera Barat', aktif: true },
    { slug: 'sumatera-utara', nama: 'Sumatera Utara', aktif: true },
    { slug: 'sumatera-selatan', nama: 'Sumatera Selatan', aktif: true },
    { slug: 'kepulauan-riau', nama: 'Kepulauan Riau', aktif: true },
    { slug: 'kalimantan-barat', nama: 'Kalimantan Barat', aktif: true },
    { slug: 'kalimantan-selatan', nama: 'Kalimantan Selatan', aktif: true },
    { slug: 'kalimantan-timur', nama: 'Kalimantan Timur', aktif: true },
    { slug: 'nusa-tenggara-barat', nama: 'Nusa Tenggara Barat', aktif: true },
];

export const SCOPE_WILAYAH = 'Seluruh Indonesia';
