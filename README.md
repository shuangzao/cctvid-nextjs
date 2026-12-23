# CCTVID Next.js

Versi full Next.js (App Router) dari CCTVID, deploy di Vercel (gratis/Hobby).
Tanpa channel, tanpa login. UI YouTube yang sama: Astryx + Emotion CSS,
disalin dari aplikasi existing.

## Fitur
- Seluruh data kamera existing (2.226 kamera, 95 wilayah, 14 provinsi) di `data/cameras.json`
  lengkap dengan provinsi, lat/lng (koordinat asli untuk data baru, centroid wilayah untuk data lama), flag audio & radio.
- Beranda grid ala YouTube: chip filter (Semua, Dekatmu, Ada suara, Pemerintah,
  Tol, Media, Kampus & Sekolah), pilih wilayah/provinsi, pencarian + saran.
- Rekomendasi multi-sinyal: jarak GPS/manual, wilayah & provinsi sama, audio,
  CORS langsung, friksi sesi, kata kunci tempat publik, jam sibuk WIB,
  afinitas riwayat lokal, eksplorasi harian, diversifikasi MMR.
- Watch: player HLS (langsung → Worker → proxy Vercel `/api/proxy`),
  volume 100% (tombol fisik HP master), pill "Ketuk untuk suara",
  ambience buatan opsional, rail rekomendasi.
- API Edge Vercel: `/api/cameras`, `/api/proxy`, `/api/health`, Cron harian
  gratis `/api/cron/health`, ISR/cache, Analytics + Speed Insights gratis.

## Jalan lokal
```bash
npm install
npm run dev
```

## Deploy Vercel
Import repo ini di Vercel (framework Next.js terdeteksi otomatis, region sin1).
Tidak ada env wajib. Opsional: `CRON_SECRET` untuk mengunci endpoint cron.
