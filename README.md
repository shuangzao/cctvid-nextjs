# CCTVID Next.js

Versi full Next.js (App Router) dari CCTVID, deploy di Vercel (gratis/Hobby).
Tanpa channel. Login GitHub via Supabase bersifat opsional (lihat
"Supabase" di bawah); tanpa env-nya aplikasi jalan mode lokal persis
seperti sebelumnya. UI YouTube yang sama: Astryx + Emotion CSS,
disalin dari aplikasi existing.

## Fitur
- Seluruh data kamera existing (2.316 kamera, 14 provinsi) di `data/cameras.json`
  lengkap dengan provinsi, lat/lng (koordinat asli untuk data baru, centroid wilayah untuk data lama), flag audio & radio.
- Beranda grid ala YouTube: chip filter (Semua, Dekatmu, Ada suara, Pemerintah,
  Tol, Media, Kampus & Sekolah), pilih wilayah/provinsi, pencarian + saran.
- Rekomendasi multi-sinyal: jarak GPS/manual, wilayah & provinsi sama, audio,
  CORS langsung, friksi sesi, kata kunci tempat publik, jam sibuk WIB,
  afinitas riwayat lokal, eksplorasi harian, diversifikasi MMR.
- Watch: player HLS (langsung → proxy Vercel `/api/proxy` incl. sesi Sumedang/Depok/Solo → Worker Cloudflare fallback non-sesi; tanpa proxy VPS),
  volume 100% (tombol fisik HP master), pill "Ketuk untuk suara",
  ambience buatan opsional, rail rekomendasi.
- API Vercel: `/api/cameras`, `/api/proxy`, `/api/thumb`, `/api/health`; thumbnail storage Cloudflare media.invitnesia.com, Cron harian
  gratis `/api/cron/health`, ISR/cache, Analytics + Speed Insights gratis.

## Jalan lokal
```bash
npm install
npm run dev
```

## Deploy Vercel
Import repo ini di Vercel (framework Next.js terdeteksi otomatis, region sin1).
Tidak ada env wajib. Opsional: `CRON_SECRET` untuk mengunci endpoint cron.

## Supabase — login GitHub, komentar, sinkron akun (opsional)

Dengan Supabase aktif: tombol **Masuk** (GitHub OAuth) di header,
komentar per kamera di halaman Watch, like/dislike, Tonton Nanti, dan
riwayat tersimpan di akun dan tersinkron antarperangkat. Data lokal
yang sudah ada di perangkat diunggah sekali saat pertama login.
Tanpa env Supabase tidak ada yang berubah: mode lokal (localStorage),
tanpa tombol login, tanpa komentar.

Setup sekali saja:

1. **Buat project Supabase** di [supabase.com](https://supabase.com)
   (tier gratis cukup). Catat **Project URL** dan **anon public key**
   dari Project Settings → API. Anon key memang publik — aman di
   browser karena dibatasi Row Level Security. Jangan pernah memakai
   `service_role` key di aplikasi ini.
2. **Buat skema**: Dashboard → SQL Editor → New query → tempel seluruh
   isi [`supabase/schema.sql`](supabase/schema.sql) → Run. Ini membuat
   tabel `profiles`, `comments`, `reactions`, `saved_cameras`,
   `watch_history` + RLS (baca publik untuk komentar/reaksi/profil;
   tulis dan baca simpanan/riwayat hanya pemilik `auth.uid()`) dan
   trigger profil otomatis untuk pengguna baru.
3. **Buat GitHub OAuth App**: GitHub → Settings → Developer settings →
   OAuth Apps → New OAuth App.
   - Homepage URL: `https://cctvid-nextjs.vercel.app`
   - Authorization callback URL:
     `https://<project-ref>.supabase.co/auth/v1/callback`
     (persis seperti yang ditampilkan Supabase di langkah 4;
     `<project-ref>` adalah subdomain Project URL langkah 1).
   Simpan **Client ID** dan buat **Client Secret**.
4. **Aktifkan provider GitHub**: Supabase Dashboard → Authentication →
   Providers → GitHub → Enable, isi Client ID + Client Secret dari
   langkah 3 → Save.
5. **URL redirect**: Supabase Dashboard → Authentication → URL
   Configuration:
   - Site URL: `https://cctvid-nextjs.vercel.app`
   - Redirect URLs, tambahkan:
     - `https://cctvid-nextjs.vercel.app/**`
     - `http://localhost:3000/**` (untuk `npm run dev`)
6. **Isi env di Vercel**: Project → Settings → Environment Variables
   (Production + Preview), lalu redeploy:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL langkah 1
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon public key langkah 1

   Untuk lokal: salin `.env.example` menjadi `.env.local` dan isi
   nilai yang sama.

Setelah redeploy, tombol **Masuk** muncul di header. Alur login:
GitHub → callback Supabase (`/auth/v1/callback`) → kembali ke halaman
asal dengan `?code=` yang ditukar jadi sesi oleh supabase-js (PKCE,
client-side saja, tanpa server route tambahan).


## Arsitektur (clean code, logika dipisah)
- `src/domain/` — kamera, rekomendasi multi-sinyal, pencarian (murni, tanpa I/O).
- `src/application/` — use-case daftar/detail kamera + pemetaan ke UI.
- `src/infrastructure/` — repository data JSON + snapshot status.
- `app/api/` — Vercel Functions: `cameras`, `search`, `proxy` (HLS + sesi
  Sumedang/Depok/Solo, tanpa proxy VPS), `thumb` (placeholder), `weather`,
  `health`, `cron/health`.
- `ui/pages|components|layouts|stores|lib` — presentasi Astryx + Emotion;
  token desain satu sumber di `ui/styles/tokens.ts`, variabel `--yt-*` dan
  spacing YouTube (gutter 24/16) di `app/globals.css`.
- Storage thumbnail: Cloudflare R2 `media.invitnesia.com/thumbs/{id}.jpg`,
  fallback placeholder `/api/thumb` bila frame belum ada.
