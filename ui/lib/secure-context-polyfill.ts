// Situs dilayani lewat HTTP IP, bukan secure context, jadi
// crypto.randomUUID tidak ada di browser pengunjung. Pasang cadangan
// sebelum kode aplikasi/library apa pun jalan.
import { randomUuid } from './types';

if (typeof window !== 'undefined' && typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID !== 'function') {
        try {
            Object.defineProperty(crypto, 'randomUUID', {
                value: () => randomUuid(),
                configurable: true,
                writable: true,
            });
        } catch {
            // Browser menolak definisi: helper randomUuid() tetap dipakai
            // langsung oleh kode aplikasi, jadi tidak ada yang meledak.
        }
    }
}
