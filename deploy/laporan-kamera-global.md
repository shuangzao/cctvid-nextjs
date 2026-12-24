# Laporan riset kamera global — 2026-12-24 (dihentikan di tengah atas perintah parent)

Output: `deploy/kamera-global-baru.json` — **90 kamera baru terverifikasi LIVE**
(playlist HLS 200 + segmen 200 saat diuji dari sandbox, timeout 9 dtk, paralel 12).
`data/cameras.json` tidak diubah, tidak ada commit.

## Hasil per wilayah (baru, dedupe URL ternormalisasi + nama/wilayah vs 2.226 existing)

| Wilayah | Provinsi | Baru live | Kandidat diuji | Sumber resmi |
|---|---|---:|---:|---|
| Kota Salatiga | Jawa Tengah | 30 | 35 | Diskominfo Kota Salatiga (cctv.salatiga.go.id), sesi=true (Referer portal wajib; Origin asing = 403) |
| Kab. Jepara | Jawa Tengah | 22 | 24 | Pemkab Jepara (samudra.jepara.go.id/cctv) |
| Kota Banjar | Jawa Barat | 19 | 39 | Dishub Kota Banjar (atcs.banjarkota.go.id); 1 duplikat URL existing dibuang, 14 playlist 404, 5 bukan HLS |
| Kota Banjarmasin | Kalimantan Selatan | 9 | 31 | Diskominfotik (cctv.banjarmasinkota.go.id) — kamera taman/jembatan, beda dari 31 ATCS existing; sesi=true (Referer) |
| Kab. Pesisir Selatan | Sumatera Barat | 5 | 9 | Diskominfo (cctv.pesisirselatankab.go.id) |
| Kab. Temanggung | Jawa Tengah | 5 | 21 | Diskominfo (cctv.temanggungkab.go.id/api/public) |
| **Total** | | **90** | 220 kandidat ID diuji | |

Catatan koordinat: Jepara & Banjarmasin memakai titik pusat kota (portal tidak
memberi lat/lng per kamera); sisanya lat/lng asli dari portal.

## Gagal / ditolak (dengan alasan)

- **Kab. Kebumen 0/30**: portal resmi ada (get_cctv JSON, 30 publik) tapi stream
  hanya WebRTC/WHEP (MediaMTX), URL "hls" mengembalikan halaman player HTML.
- **Kab. Karanganyar 0/31**: stream 403 whitelist domain/kunci API Diskominfo —
  ditolak sesuai syarat tanpa token/kredensial.
- **Kab. Banjar (Martapura) 68 kamera**: stream hanya via URL bertanda tangan
  `proxy.php?id=&token=&exp=` — ditolak (token tertanam).
- **Kab. Tuban 72 kamera**: stream via `/api/stream-token/<id>` — ditolak (token).
- **Kab. Pringsewu**: host stream.pringsewukab.go.id tidak terjangkau dari sandbox.
- **Kab. Mojokerto**: streaming WebSocket (wss), bukan HLS.
- Timeout/404/500 sebagian di Salatiga (5), Temanggung (16), Pesisir Selatan (4),
  Banjarmasin (22), Banjar (19), Jepara (2) — belum di-retry karena probing dihentikan.

## Wilayah pantaoo yang kemarin terblokir — status hari ini (dari sandbox)

Semua masih tidak terjangkau/terblokir IP datacenter, jadi **belum ada kamera
baru terverifikasi** dari wilayah ini:

- Denpasar 132 (atcs.denpasarkota.go.id → 403 "Akses Dibatasi")
- Sleman 234 + Gunungkidul 117 + Kulon Progo 18 + DIY 151
  (mam.jogjaprov.go.id & cctv.jogjaprov.go.id → timeout; portal DIY juga
  diberitakan nonaktif sejak insiden siber 10 Nov 2026)
- Malang 250 (cctv.malangkota.go.id → timeout; upstream memblokir IP cloud)
- Banyuwangi 214, Gresik 95, Tabalong 92: di pantaoo tercatat **live video 0**
  (snapshot saja); portal cctv.banyuwangikab.go.id putus koneksi,
  cctvkanjeng.gresikkab.go.id 403 Cloudflare, cctv.tabalongkab.go.id rusak chunk
- Nganjuk 274 (cctv.nganjukkab.go.id → koneksi putus di tengah)
- Indramayu 53 (403), Kab. Cirebon 40 (tidak terjangkau), Tanah Bumbu 14 (tidak terjangkau)
- Jakarta 1.719 di pantaoo (Balitower JSC 1.649 + JakCCTV 48):
  jakcctv.jakarta.go.id timeout, cctv.balitower.co.id tidak terjangkau,
  atcs-jakarta.com sudah hijack judi — jangan dipakai
- Medan 94 (atcsdishub.medan.go.id tidak terjangkau), Surabaya SITS (putus koneksi)
- Lainnya tidak terjangkau/403 Cloudflare: Banda Aceh 41, Boyolali 67,
  Kab. Kediri 59, Kab. Pasuruan 39, Klaten 20, Padang 26, Pekanbaru 19,
  Pemalang 15, Purworejo 29, Belitung 10, Ponorogo 11, Wonogiri 6,
  Padang Panjang 9, Sampang 7, Bangkalan 37, Pati 7, Buleleng 11,
  Jember, Madiun, Tegal, Karawang, Purwakarta, Subang, Kab. Bekasi,
  Palangka Raya, Samarinda, Tarakan, Singkawang, Bontang, Tanah Laut,
  HSS, Magetan, Trenggalek; Pontianak maintenance; Banjarbaru anti-bot.

Indeks pantaoo Indonesia: 89 kota / ±5.838 kamera terdaftar; yang live-video
terbesar belum terambil: Jakarta, Malang, Nganjuk, Sleman, Yogyakarta (284,
sebagian sudah existing), Gunungkidul, Denpasar, Semarang 123, Medan 94.

## Negara lain — temuan (belum ada yang masuk file, probing dihentikan sebelum verifikasi)

- **Snapshot saja, ditolak sesuai syarat LIVE**: Malaysia (LLM/PLUS/TuJu =
  snapshot), Singapura (LTA = gambar, sejak 30 Jun 2026 hanya checkpoint),
  Jepang MLIT, Australia (QLD/NSW), Hong Kong TD, Selandia Baru NZTA,
  Inggris TfL, Spanyol DGT, Swedia Trafikverket, Kanada (Toronto/Vancouver/
  Calgary/Surrey), Vietnam HCMC, AS Atlanta GDOT/Austin/Ohio OHGO —
  pantaoo mencatat live-video 0 untuk semua ini.
- **Live video tapi belum terverifikasi/dihentikan**: AS Caltrans (California
  DOT) — JSON resmi per distrik terjangkau, 2.203 kamera inService dengan
  streamingVideoURL HLS (wzmedia.dot.ca.gov); belum diuji playlist+segmen,
  jadi TIDAK dimasukkan. Maryland CHART/Baltimore 60 live di pantaoo.
  Edmonton Kanada 58 live di pantaoo.
- **Korea** (Seoul TOPIS 496, Busan, Daegu, Incheon, Gwangju, Suwon — live
  video di pantaoo): topis.seoul.go.kr sempat 200 lalu putus; UTIC/ITS
  nasional tidak terjangkau dari luar Korea; API ITS butuh kunci.
- **Taiwan** (TDX Highway/Freeway Bureau, ±3.073 di pantaoo): API TDX butuh
  OAuth/kredensial; tabel Freeway Bureau publik berisi MJPEG (bukan HLS)
  dan host-nya tidak terjangkau dari sandbox.
- **Thailand**: hanya 5 kamera (Bang Kao, DRR) di pantaoo, belum diuji.

## Rekomendasi lanjutan (butuh izin probing lagi / jaringan Indonesia)

1. Uji Caltrans 2.203 HLS (potensi terbesar negara lain, resmi, tanpa token).
2. Wilayah terblokir ID diuji dari jaringan Indonesia/VPS user (bukan sandbox),
   terutama Jakarta Balitower, Sleman/Gunungkidul, Malang, Nganjuk, Denpasar.
3. Retry timeout Salatiga/Temanggung/Pesisir/Banjarmasin.
