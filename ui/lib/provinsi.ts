/** Struktur wilayah CCTVID: scope sekarang Pulau Jawa, siap ekspansi Indonesia. */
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
    { slug: 'sumatera-selatan', nama: 'Sumatera Selatan', aktif: true },
];

export const SCOPE_WILAYAH = 'Jawa + Sumatera Selatan';
