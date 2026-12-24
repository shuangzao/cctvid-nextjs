import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { after, NextRequest, NextResponse } from "next/server";

// Proxy HLS anti-CORS di Vercel Function (Node.js, region sin1 — vercel.json
// juga mengunci region yang sama). Kamera sesi
// (Sumedang ATCS, Depok, Surakarta) dibuatkan sesi publik resminya di sini,
// persis alur portal masing-masing; wilayah sesi lain (Tapin, Palembang,
// Lebak, Tol Tangerang-Merak) ternyata cukup fetch biasa.
//
// Sesi disimpan in-memory per instance yang hangat + coalesce (satu sesi per
// kamera dipakai bersama semua penonton yang mendarat di instance yang sama).
// Instance serverless bisa membeku di antara request, jadi heartbeat tidak
// hanya mengandalkan timer: setiap request playlist/segmen menyentuh sesi
// dan memicu heartbeat bila sudah waktunya (dijalankan lewat after() agar
// instance tetap hidup sampai heartbeat selesai). Segmen ditulis ulang
// playlist menjadi /api/proxy?sesi=<id kamera>&url=... supaya sentuhan itu
// selalu sampai; bila segmen mendarat di instance dingin, sesi dibuat ulang
// dari id kamera (peta Depok/Solo di bawah, slug dinamis untuk Sumedang).
export const runtime = "nodejs";
export const maxDuration = 60;
// Region sin1 dikunci vercel.json (preferredRegion sudah deprecated di Next 16).
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
const MAX_PLAYLIST = 2 * 1024 * 1024;
const ALLOWED_EXT = [".m3u8", ".ts", ".m4s", ".aac", ".key", ".mp4", ".m4v", ".fmp4",
  ".mp3", ".ogg", ".m4a", ".opus", ".vtt", ".jpg", ".jpeg", ".png", ".webp"];
// Radio mp3 tanpa ekstensi di data (Sonora/Kalimaya/Smart FM arenastreaming,
// Prambors/Delta/FeMale revma, Suara Surabaya siar): tanpa ini proxy menolak
// 403 dan Player tidak punya fallback selain direct.
const AUDIO_NOEXT_HOSTS = new Set([
  "sonora-radio.arenastreaming.com", "mediacp-sg1.arenastreaming.com",
  "stream.rcs.revma.com", "c5.siar.us",
]);

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
function httpError(status: number, message: string): HttpError {
  return new HttpError(status, message);
}

// ---------- Anti-SSRF: hanya media publik http/https, bukan IP privat ----------
function isPrivateIP(ip: string): boolean {
  if (isIP(ip) === 4) {
    const p = ip.split(".").map(Number);
    return (
      p[0] === 0 || p[0] === 10 || p[0] === 127 ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) ||
      (p[0] === 192 && p[1] === 0) ||
      (p[0] === 198 && (p[1] === 18 || p[1] === 19)) ||
      (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      p[0] >= 224
    );
  }
  if (isIP(ip) === 6) {
    const s = ip.toLowerCase();
    return (
      s === "::1" || s === "::" || s.startsWith("fe8") || s.startsWith("fe9") ||
      s.startsWith("fea") || s.startsWith("feb") || s.startsWith("fc") || s.startsWith("fd") ||
      s.startsWith("ff") || s.startsWith("::ffff:127.") || s.startsWith("::ffff:10.") ||
      s.startsWith("::ffff:192.168.") || s.startsWith("2001:db8")
    );
  }
  return true;
}

interface Store {
  dnsOk: Map<string, number>;
  sumedangSessions: Map<string, SumedangSession>;
  atcsSlugCache: { at: number; map: Record<string, string> } | null;
  atcsSlugPromise: Promise<Record<string, string>> | null;
  depokSessions: Map<string, DepokSession>;
  depokPageCache: DepokPage | null;
  depokPagePromise: Promise<DepokPage> | null;
  soloSessions: Map<string, SoloSession>;
  background: Promise<unknown>[];
}

const globalStore = globalThis as typeof globalThis & { __cctvidProxy?: Store };
const store: Store = (globalStore.__cctvidProxy ??= {
  dnsOk: new Map(),
  sumedangSessions: new Map(),
  atcsSlugCache: null,
  atcsSlugPromise: null,
  depokSessions: new Map(),
  depokPageCache: null,
  depokPagePromise: null,
  soloSessions: new Map(),
  background: [],
});

// Pekerjaan latar (heartbeat) didaftarkan di sini; handler mendaftarkan
// after() untuk menunggu semuanya agar instance tidak membeku di tengah jalan.
function scheduleBackground(p: Promise<unknown>): void {
  store.background.push(p.catch(() => undefined));
}

async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal"))
    throw httpError(403, "Host lokal ditolak");
  const cachedAt = store.dnsOk.get(host);
  if (cachedAt && Date.now() - cachedAt < 5 * 60 * 1000) return;
  // Dev lokal di belakang DNS fake-IP (resolver mengembalikan 198.18.x.x
  // untuk semua host) membuat cek ini selalu menolak. Bypass hanya bisa
  // aktif di luar Vercel (env VERCEL selalu ada di sana) dan tidak berlaku
  // untuk URL ber-IP literal.
  if (
    !isIP(host) &&
    process.env.CCTVID_PROXY_SKIP_DNS_CHECK === "1" &&
    !process.env.VERCEL
  )
    return;
  let addrs: { address: string }[];
  if (isIP(host)) addrs = [{ address: host }];
  else {
    try {
      addrs = await lookup(host, { all: true });
    } catch {
      throw httpError(502, "DNS upstream gagal");
    }
  }
  if (!addrs.length || addrs.some((a) => isPrivateIP(a.address)))
    throw httpError(403, "IP privat ditolak");
  store.dnsOk.set(host, Date.now());
}

async function validateUrl(raw: string, allowNoExt = false): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw httpError(400, "URL tidak valid");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw httpError(403, "Hanya http/https");
  if (u.username || u.password) throw httpError(403, "URL berkredensial ditolak");
  let path: string;
  try {
    path = decodeURIComponent(u.pathname).toLowerCase();
  } catch {
    throw httpError(400, "URL tidak valid");
  }
  // Palembang: varian+segmen resmi di .../playback/media?resource=...
  // (tanpa ekstensi, token resource dibuat server portal per playlist).
  const palembangMedia =
    u.hostname.toLowerCase() === "cctv.palembang.go.id" &&
    /^\/api\/cctv\/[a-f0-9]{24}\/playback\/media$/.test(path);
  const audioNoExt = AUDIO_NOEXT_HOSTS.has(u.hostname.toLowerCase());
  if (!allowNoExt && !palembangMedia && !audioNoExt && !ALLOWED_EXT.some((e) => path.endsWith(e)))
    throw httpError(403, "Hanya playlist/segmen HLS");
  await assertPublicHost(u.hostname);
  return u;
}

async function fetchUpstream(
  u: URL,
  range: string | null,
  extraHeaders: Record<string, string> | null,
  redirectsLeft = 5,
): Promise<{ res: Response; finalUrl: URL }> {
  const headers: Record<string, string> = {
    "User-Agent": UA,
    Accept: "*/*",
    "Accept-Encoding": "identity",
    Referer: u.origin + "/",
  };
  if (range) headers.Range = range;
  if (extraHeaders) Object.assign(headers, extraHeaders);
  let res: Response;
  // Timeout hanya sampai header diterima: AbortSignal.timeout(30000) ikut
  // memutus body, sehingga stream mp3/mp4 live lewat proxy mati di detik
  // ke-30. Setelah header, body mengalir sampai klien/upstream menutup
  // (dibatasi maxDuration function).
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    res = await fetch(u.toString(), {
      headers,
      redirect: "manual",
      signal: ctrl.signal,
    });
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError"))
      throw httpError(504, "Upstream timeout");
    throw httpError(502, "Upstream gagal");
  } finally {
    clearTimeout(timer);
  }
  const location = res.headers.get("location");
  if ([301, 302, 303, 307, 308].includes(res.status) && location) {
    await res.body?.cancel().catch(() => undefined);
    if (redirectsLeft <= 0) throw httpError(502, "Redirect terlalu banyak");
    let next: URL;
    try {
      next = new URL(location, u);
    } catch {
      throw httpError(502, "Redirect tidak valid");
    }
    // Segmen hasil redirect boleh tanpa ekstensi HLS (CDN bertoken), tetap anti-SSRF.
    const validated = await validateUrl(next.toString(), true);
    // Cookie sesi tidak ikut menyeberang ke host lain.
    const extra = validated.hostname === u.hostname ? extraHeaders : null;
    return fetchUpstream(validated, range, extra, redirectsLeft - 1);
  }
  return { res, finalUrl: u };
}

function setCookies(res: Response): string[] {
  const headers = res.headers as Headers & { getSetCookie?: () => string[] };
  const list = headers.getSetCookie?.() ?? [];
  if (list.length) return list.map((x) => x.split(";")[0]).filter((x) => x.includes("="));
  const single = res.headers.get("set-cookie");
  return single ? [single.split(";")[0]] : [];
}

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// --- ATCS Sumedang: sesi publik per kamera (cookie atcs_public, ~5 menit) ---
const SUMEDANG: Record<string, string> = {
  "c52ac7c9-ad13-42c7-a356-e6856b526891": "alun-alun-utara-1",
  "b8fbfcf1-5f13-4ed6-97dd-b157a824dfc8": "alun-alun-utara-2",
  "bd45df9c-7d0e-48b0-a3a7-8547f3ab65fc": "cctv-3295bc52-d756-4ef5-a6fe-203c848f6934",
  "5c130ffa-036d-4657-877c-9c3037046a75": "cctv-a8594eff-9d5d-4fd8-b80b-28fb360d222d",
  "7dcf419c-6f65-4250-8dda-f9d2eb8d830a": "cctv-11757edc-6020-47df-a267-dc777ad3b1a9",
  "20e6573f-73df-48df-96cf-5368b7646147": "cctv-fae456a1-5080-43f1-aa8e-1e86860128a6",
  "929f2e0b-cef5-43c6-a963-46d8a81737ed": "cctv-d69f28ed-64f1-4e45-b585-9f1be6996776",
  "933f3e95-59a4-4c4e-b445-1de48a43b012": "cctv-91f77270-4d28-4db0-8464-c7def0776081",
  "3c422403-68e1-40ac-a2b3-6826215cf02a": "cctv-944ed935-ff08-44a4-a274-c68190b40436",
  "1849d98e-b63b-4d8e-9703-2ac13d85ea6b": "cctv-47ea8944-df4d-463b-8097-664f75f89bc1",
  "92721673-23fb-4cee-832e-b707e76b9434": "cctv-75c533e3-4197-403b-bc76-be60e0553f40",
  "cacaf03d-ebf6-427b-a5d2-d456d8745820": "cctv-71f7fbaf-b2ad-478e-90ae-030564243065",
  "3ca6b329-0c95-4e62-af90-48c90dcebb4e": "cctv-d71cf47d-8814-49a1-bd45-1ccdebfa2d12",
  "e229ccbc-7371-4e36-8b83-ddd18935ecbe": "cctv-555ee05a-00d8-4049-9bda-ce67c36021f5",
  "1306f72e-a769-429c-b61f-eb81eac7bd6e": "cctv-b3bad605-7849-4782-b152-cf6646d6c0a7",
  "b587ddb4-ee89-4f99-8020-b1ad27a0dbff": "cctv-5b722d9d-19d2-4e5f-94fe-ee040e30c76f",
  "5045998e-99f4-4788-8cc8-bfd6950e2786": "cctv-a68ee657-d78f-46ac-b360-55d325e161d8",
  "9a2510d6-6f67-4c8c-a2e4-8a7c587e98b6": "cctv-723da375-746c-4744-b33f-4d06ae48c97d",
  "6cfbfed5-68e5-4861-9496-17c766b3af12": "cctv-6ba27d63-271e-41f9-9bea-68a227e3d503",
  "d7612fc6-8ea8-4583-bcec-a0c720ce59e5": "alamsari",
  "b7516c9a-617e-4d4e-9fb1-a0a6272088fb": "cctv-c67ea336-791f-42f3-96d2-daf0b8ef9acd",
  "eeb2e2a7-309a-4813-85c7-67d5e80828c0": "cctv-aabcf924-0775-4fa8-8209-a592b2cb1949",
  "de87afeb-33de-4401-b10e-4f62a78176ef": "cctv-cb304ef0-5620-406e-8000-f9809aeed244",
  "7c6aa37d-5ba3-4b3b-8d8d-6c8ff174de16": "cctv-51c60cc4-c21f-43b9-a6cd-7fbac6fec320",
  "394504b4-17dc-413a-b842-e2a1887ae0f8": "cctv-a1d13b22-08fc-4ee8-9d0a-a9223c561005",
};

interface SumedangSession {
  id?: string;
  cookie?: string;
  expiresAt?: number;
  playbackUrl?: string;
  promise?: Promise<SumedangSession>;
}

async function atcsPost(
  path: string,
  body: Record<string, unknown>,
  cookie: string | null,
): Promise<{ status: number; json: Record<string, unknown> | null; cookie: string | null }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": UA,
    Origin: "https://atcs.sumedangkab.go.id",
    Referer: "https://atcs.sumedangkab.go.id/cctv",
  };
  if (cookie) headers.Cookie = cookie;
  let res: Response;
  try {
    res = await fetch("https://atcs.sumedangkab.go.id" + path, {
      method: "POST",
      headers,
      body: JSON.stringify(body || {}),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") throw httpError(504, "ATCS Sumedang timeout");
    throw httpError(502, "ATCS Sumedang gagal");
  }
  const json = await readJson(res);
  const found = setCookies(res).find((x) => x.startsWith("atcs_public=")) || null;
  return { status: res.status, json, cookie: found };
}

async function sumedangSession(slug: string, forceNew: boolean): Promise<SumedangSession> {
  const cur = store.sumedangSessions.get(slug);
  if (!forceNew && cur?.cookie && (cur.expiresAt ?? 0) - Date.now() > 90000) return cur;
  if (cur?.promise) return cur.promise;
  const promise = (async (): Promise<SumedangSession> => {
    if (!forceNew && cur?.id && cur.cookie && (cur.expiresAt ?? 0) > Date.now()) {
      const r = await atcsPost(`/api/v1/public/stream-sessions/${cur.id}/renew`, {}, cur.cookie);
      if (r.status >= 200 && r.status < 300 && r.json) {
        const s: SumedangSession = {
          id: String(r.json.id || cur.id),
          cookie: r.cookie || cur.cookie,
          expiresAt: Date.parse(String(r.json.expires_at)) || Date.now() + 240000,
          playbackUrl: typeof r.json.playback_url === "string" ? r.json.playback_url : undefined,
        };
        store.sumedangSessions.set(slug, s);
        return s;
      }
    }
    const r = await atcsPost(
      `/api/v1/public/cameras/${encodeURIComponent(slug)}/stream-sessions`,
      { protocol: "hls" },
      null,
    );
    if (r.status === 429) throw httpError(429, "ATCS Sumedang rate limit, coba lagi sebentar");
    if (r.status < 200 || r.status >= 300 || !r.json || !r.cookie)
      throw httpError(502, `Gagal membuat sesi ATCS Sumedang (HTTP ${r.status})`);
    const s: SumedangSession = {
      id: String(r.json.id),
      cookie: r.cookie,
      expiresAt: Date.parse(String(r.json.expires_at)) || Date.now() + 240000,
      playbackUrl: typeof r.json.playback_url === "string" ? r.json.playback_url : undefined,
    };
    store.sumedangSessions.set(slug, s);
    return s;
  })();
  store.sumedangSessions.set(slug, { ...(cur || {}), promise });
  try {
    return await promise;
  } catch (e) {
    store.sumedangSessions.delete(slug);
    throw e;
  }
}

// Peta slug dinamis: nama kamera (slugified) -> slug resmi ATCS.
// Kamera baru tidak lagi bergantung peta statis SUMEDANG.
function slugifyName(name: string): string {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function atcsSlugMap(): Promise<Record<string, string>> {
  if (store.atcsSlugCache && Date.now() - store.atcsSlugCache.at < 10 * 60 * 1000)
    return Promise.resolve(store.atcsSlugCache.map);
  if (store.atcsSlugPromise) return store.atcsSlugPromise;
  store.atcsSlugPromise = (async () => {
    try {
      const res = await fetch(
        "https://atcs.sumedangkab.go.id/api/v1/public/cameras?page=1&page_size=100",
        {
          headers: { "User-Agent": "Mozilla/5.0", Referer: "https://atcs.sumedangkab.go.id/cctv" },
          // Gagal pun tidak fatal: kandidat slug statis/sesi tetap dicoba.
          signal: AbortSignal.timeout(10000),
        },
      );
      const json = (await res.json()) as { items?: { slug?: string; name?: string }[] };
      const map: Record<string, string> = {};
      for (const item of json.items || []) {
        if (item.slug && item.name) map[slugifyName(item.name)] = item.slug;
      }
      store.atcsSlugCache = { at: Date.now(), map };
      return map;
    } catch {
      return store.atcsSlugCache ? store.atcsSlugCache.map : {};
    } finally {
      store.atcsSlugPromise = null;
    }
  })();
  return store.atcsSlugPromise;
}

function sumedangSlug(u: URL): string | null {
  if (u.hostname !== "atcs.sumedangkab.go.id") return null;
  const m = u.pathname.match(/public-relay\/([0-9a-f-]{36})\//i);
  return m ? SUMEDANG[m[1].toLowerCase()] || "__unknown__" : "__unknown__";
}

// --- Depok: stream on-demand, hidup hanya selama sesi (heartbeat 20 detik) ---
// Id kamera publik -> digits /vi/<digits>.m3u8, agar request segmen yang
// mendarat di instance dingin tetap bisa membuat ulang sesinya.
const DEPOK_BY_PUBLIC_ID: Record<string, string> = {
  "kota-depok-ir-juanda-adikarya-1": "10109042", "kota-depok-ir-juanda-adikarya-2": "10109043",
  "kota-depok-jembatan-panus": "10109018", "kota-depok-jpo-detos-margo-city-2": "1010903",
  "kota-depok-jpo-ramayana-1": "10109011", "kota-depok-lingkar-ui-arah-jakarta": "10109050",
  "kota-depok-pasar-pucung-1": "2022802", "kota-depok-pesona-khayangan": "20228028",
  "kota-depok-pesona-khayangan-2": "20228029", "kota-depok-pju-balai-kota": "20228063",
  "kota-depok-pospol-turjagwali": "1030273", "kota-depok-pospol-turjagwali-2": "1030274",
  "kota-depok-simpang-gdc-1": "10109034", "kota-depok-simpang-gdc-2": "10109035",
  "kota-depok-sp-4-gandul": "20228020", "kota-depok-sp-4-gandul-2": "20228021",
  "kota-depok-sp-al-huda-2": "20228054", "kota-depok-sp-bbm-a": "2022808",
  "kota-depok-sp-gang-nangka-2": "20228011", "kota-depok-sp-gdc": "20228057",
  "kota-depok-sp-jatijajar": "20228067", "kota-depok-sp-jatijajar-2": "20228068",
  "kota-depok-sp-jembatan-stink": "20228016", "kota-depok-sp-ksu-tole-iskandar": "20228024",
  "kota-depok-sp-ksu-tole-iskandar-2": "20228025", "kota-depok-sp-margo": "20228060",
  "kota-depok-sp-margo-2": "20228061", "kota-depok-sp-parung-bingung": "20228069",
  "kota-depok-sp-pasar-pucung": "2022803", "kota-depok-sp-pekapuran-1": "20228012",
  "kota-depok-sp-pekapuran-2": "20228013", "kota-depok-sp-polsek-sukmajaya": "20228051",
  "kota-depok-sp-raden-saleh": "20228052", "kota-depok-sp-sektor-melati": "2022804",
  "kota-depok-sp-sektor-melati-2": "2022805", "kota-depok-taman-beji-timur": "10301844",
  "kota-depok-taman-jawa-beji": "10301829", "kota-depok-taman-pondok-sukmajaya": "10301869",
  "kota-depok-taman-tapos-1": "10301876",
};

interface DepokPage {
  at: number;
  cookie: string;
  csrf: string;
  cameras: Map<string, { ip: string; nama: string }>;
}
interface DepokSession {
  digits?: string;
  ip?: string;
  nama?: string;
  clientToken?: string;
  cookie?: string;
  csrf?: string;
  ready?: boolean;
  lastAccess?: number;
  lastHeartbeatAt?: number;
  lastForceAt?: number;
  timer?: ReturnType<typeof setInterval> | null;
  publicId?: string | null;
  promise?: Promise<DepokSession>;
  heartbeatPromise?: Promise<void> | null;
  failedAt?: number;
  failMessage?: string;
}

async function depokRequest(
  method: string,
  path: string,
  cookie: string | null,
  form: Record<string, string> | null,
): Promise<{ status: number; text: string; json: Record<string, unknown> | null; cookies: string[] }> {
  const headers: Record<string, string> = {
    "User-Agent": UA,
    Accept: "application/json, text/html;q=0.9, */*;q=0.8",
    Referer: "https://dishub.depok.go.id/cctv",
    "X-Requested-With": "XMLHttpRequest",
  };
  if (cookie) headers.Cookie = cookie;
  let body: string | undefined;
  if (form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(form).toString();
  }
  let res: Response;
  try {
    res = await fetch("https://dishub.depok.go.id" + path, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") throw httpError(504, "Depok timeout");
    throw httpError(502, "Depok gagal");
  }
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    /* halaman HTML */
  }
  return { status: res.status, text, json, cookies: setCookies(res) };
}

async function depokPage(force: boolean): Promise<DepokPage> {
  if (!force && store.depokPageCache && Date.now() - store.depokPageCache.at < 10 * 60 * 1000)
    return store.depokPageCache;
  if (store.depokPagePromise) return store.depokPagePromise;
  store.depokPagePromise = (async () => {
    const r = await depokRequest("GET", "/cctv", null, null);
    if (r.status !== 200) throw httpError(502, `Halaman publik Depok HTTP ${r.status}`);
    const csrfM = r.text.match(/name="csrf-token"\s+content="([^"]+)"/);
    if (!csrfM) throw httpError(502, "CSRF Depok tidak ditemukan");
    const cameras = new Map<string, { ip: string; nama: string }>();
    const re = /"ip":"([0-9.]+)","nama_cctv":"([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(r.text)) !== null) {
      cameras.set(m[1].replace(/\./g, ""), { ip: m[1], nama: m[2] });
    }
    if (!cameras.size) throw httpError(502, "Daftar kamera Depok kosong");
    store.depokPageCache = { at: Date.now(), cookie: r.cookies.join("; "), csrf: csrfM[1], cameras };
    return store.depokPageCache;
  })();
  try {
    return await store.depokPagePromise;
  } finally {
    store.depokPagePromise = null;
  }
}

function depokHeartbeat(sess: DepokSession): void {
  if (!sess.ready || sess.heartbeatPromise) return;
  if (Date.now() - (sess.lastHeartbeatAt ?? 0) < 15000) return;
  sess.lastHeartbeatAt = Date.now();
  sess.heartbeatPromise = depokRequest("POST", "/cctv/heartbeat", sess.cookie ?? null, {
    ip: sess.ip ?? "",
    client_token: sess.clientToken ?? "",
    _token: sess.csrf ?? "",
  })
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      sess.heartbeatPromise = null;
    });
  scheduleBackground(sess.heartbeatPromise);
}

async function depokEnsureSession(digits: string, publicId: string | null): Promise<DepokSession> {
  const cur = store.depokSessions.get(digits);
  if (cur?.ready) {
    cur.lastAccess = Date.now();
    if (publicId) cur.publicId = publicId;
    depokHeartbeat(cur);
    return cur;
  }
  if (cur?.promise) return cur.promise;
  if (cur?.failedAt && Date.now() - cur.failedAt < 30000)
    throw httpError(502, cur.failMessage || "Sesi Depok gagal, coba lagi sebentar");
  const promise = (async (): Promise<DepokSession> => {
    const page = await depokPage(false);
    const cam = page.cameras.get(digits);
    if (!cam) throw httpError(404, "Kamera Depok tidak dikenal");
    const clientToken = "v_" + Math.random().toString(36).substring(2) + Date.now().toString(36);
    const form: Record<string, string> = {
      ip: cam.ip,
      nama: cam.nama,
      client_token: clientToken,
      _token: page.csrf,
    };
    let cookie = page.cookie;
    let csrf = page.csrf;
    let r = await depokRequest("POST", "/cctv/start-stream", cookie, form);
    if (r.status === 419) {
      // CSRF kedaluwarsa: ambil halaman segar sekali
      const fresh = await depokPage(true);
      form._token = fresh.csrf;
      cookie = fresh.cookie;
      csrf = fresh.csrf;
      r = await depokRequest("POST", "/cctv/start-stream", cookie, form);
    }
    if (r.status === 429) throw httpError(429, "Depok rate limit, coba lagi sebentar");
    if (r.status < 200 || r.status >= 300 || !r.json)
      throw httpError(502, `Gagal memulai stream Depok (HTTP ${r.status})`);
    let ready = r.json.status === "ready" && Boolean(r.json.url);
    if (!ready && (r.json.status === "starting" || r.json.success)) {
      for (let i = 0; i < 25 && !ready; i++) {
        await new Promise((res) => setTimeout(res, 1000));
        const st = await depokRequest("GET", "/cctv/stream-status/" + cam.ip, cookie, null);
        if (st.json?.status === "ready" && st.json.url) ready = true;
        else if (st.json?.status === "offline") throw httpError(502, "Kamera Depok offline");
      }
    }
    if (!ready) throw httpError(502, "Stream Depok belum siap");
    const sess: DepokSession = {
      digits,
      ip: cam.ip,
      nama: cam.nama,
      clientToken,
      cookie,
      csrf,
      ready: true,
      lastAccess: Date.now(),
      lastHeartbeatAt: Date.now(),
      timer: null,
      publicId: publicId || null,
      lastForceAt: cur?.lastForceAt || 0,
    };
    sess.timer = setInterval(() => {
      if (Date.now() - (sess.lastAccess ?? 0) > 50000) {
        if (sess.timer) clearInterval(sess.timer);
        if (store.depokSessions.get(digits) === sess) store.depokSessions.delete(digits);
        scheduleBackground(
          depokRequest("POST", "/cctv/stop-stream", sess.cookie ?? null, {
            ip: sess.ip ?? "",
            client_token: sess.clientToken ?? "",
            _token: sess.csrf ?? "",
          }).catch(() => undefined),
        );
        return;
      }
      depokHeartbeat(sess);
    }, 20000);
    sess.timer.unref?.();
    store.depokSessions.set(digits, sess);
    return sess;
  })();
  store.depokSessions.set(digits, { promise, lastForceAt: cur?.lastForceAt || 0 });
  try {
    return await promise;
  } catch (e) {
    store.depokSessions.set(digits, {
      failedAt: Date.now(),
      failMessage: e instanceof Error ? e.message : undefined,
      lastForceAt: cur?.lastForceAt || 0,
    });
    throw e;
  }
}

// Sesi baru paksa (retry playlist 403/404, mis. stream dimatikan instance
// lain yang idle), dibatasi 1x/30 detik per kamera.
async function depokForceNewSession(
  digits: string,
  publicId: string | null,
): Promise<DepokSession | null> {
  const cur = store.depokSessions.get(digits);
  if (cur?.lastForceAt && Date.now() - cur.lastForceAt < 30000) return null;
  if (cur?.timer) clearInterval(cur.timer);
  store.depokSessions.set(digits, { lastForceAt: Date.now() });
  return depokEnsureSession(digits, publicId);
}

function depokDigits(u: URL): string | null {
  if (u.hostname !== "dishub.depok.go.id") return null;
  const m = u.pathname.match(/\/vi\/(\d+)\.m3u8$/i);
  return m ? m[1] : null;
}

// --- Surakarta (Solo): sesi publik resmi portal Dishub ---
// Alur persis JS portal https://ccroom-dishub.surakarta.go.id/cctv:
// GET halaman publik (cookie XSRF-TOKEN + laravel-session, meta csrf-token),
// lalu POST /api/cctv/start-stream JSON {id:"<id>"} + header X-CSRF-TOKEN.
// Heartbeat portal = POST yang sama tiap 40 detik selama memutar; tidak ada
// endpoint stop (tutup player = heartbeat berhenti). Respons {status,
// playlist_url, fallback_url}; fallback_url TIDAK dipakai. Tanpa sesi,
// playlist/segmen membalas 404 karena stream on-demand belum dimulai.
// Satu sesi per kamera dipakai bersama (coalesce), dibuat hanya saat ada
// yang memutar, heartbeat berhenti setelah idle.
const SOLO_HOST = "ccroom-dishub.surakarta.go.id";
const SOLO: Record<string, number> = {
  BALAIKOTA: 2,
  DPRD: 14,
  "DPRD PANORAMIC": 98,
  "LOJI GANDRUNG": 40,
};
const SOLO_BY_PUBLIC_ID: Record<string, string> = {
  "kota-surakarta-balaikota": "BALAIKOTA",
  "kota-surakarta-dprd": "DPRD",
  "kota-surakarta-dprd-panoramic": "DPRD PANORAMIC",
  "kota-surakarta-loji-gandrung": "LOJI GANDRUNG",
};

interface SoloSession {
  name?: string;
  cookie?: string;
  csrf?: string;
  playlistUrl?: string | null;
  ready?: boolean;
  lastAccess?: number;
  lastHeartbeatAt?: number;
  lastForceAt?: number;
  timer?: ReturnType<typeof setInterval> | null;
  publicId?: string | null;
  promise?: Promise<SoloSession>;
  heartbeatPromise?: Promise<void> | null;
  failedAt?: number;
  failMessage?: string;
}

async function soloRequest(
  method: string,
  path: string,
  cookie: string | null,
  csrf: string | null,
  jsonBody: Record<string, unknown> | null,
): Promise<{ status: number; text: string; json: Record<string, unknown> | null; cookies: string[] }> {
  const headers: Record<string, string> = {
    "User-Agent": UA,
    Accept: "application/json, text/html;q=0.9, */*;q=0.8",
    Referer: "https://" + SOLO_HOST + "/cctv",
  };
  if (cookie) headers.Cookie = cookie;
  if (csrf) headers["X-CSRF-TOKEN"] = csrf;
  let body: string | undefined;
  if (jsonBody) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(jsonBody);
  }
  let res: Response;
  try {
    res = await fetch("https://" + SOLO_HOST + path, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") throw httpError(504, "Surakarta timeout");
    throw httpError(502, "Surakarta gagal");
  }
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    /* halaman HTML */
  }
  return { status: res.status, text, json, cookies: setCookies(res) };
}

function mergeCookies(oldCookie: string, fresh: string[]): string {
  const jar = new Map<string, string>();
  for (const part of (oldCookie || "").split(";")) {
    const t = part.trim();
    const i = t.indexOf("=");
    if (i > 0) jar.set(t.slice(0, i), t);
  }
  for (const c of fresh || []) jar.set(c.slice(0, c.indexOf("=")), c);
  return [...jar.values()].join("; ");
}

// Halaman publik per sesi kamera (cookie+CSRF sendiri, seperti pengunjung
// portal terpisah) agar 4 kamera tidak saling menimpa sesi Laravel.
async function soloPage(): Promise<{ cookie: string; csrf: string }> {
  const r = await soloRequest("GET", "/cctv", null, null, null);
  if (r.status !== 200) throw httpError(502, `Halaman publik Surakarta HTTP ${r.status}`);
  const csrfM = r.text.match(/name="csrf-token"\s+content="([^"]+)"/);
  if (!csrfM) throw httpError(502, "CSRF Surakarta tidak ditemukan");
  return { cookie: r.cookies.join("; "), csrf: csrfM[1] };
}

async function soloStart(sess: SoloSession): Promise<SoloSession> {
  // Persis portal: id dikirim sebagai string (dataset.id).
  let r = await soloRequest("POST", "/api/cctv/start-stream", sess.cookie ?? null, sess.csrf ?? null, {
    id: String(SOLO[sess.name ?? ""]),
  });
  sess.cookie = mergeCookies(sess.cookie ?? "", r.cookies);
  if (r.status === 419) {
    // CSRF kedaluwarsa: ambil halaman segar sekali
    const fresh = await soloPage();
    sess.cookie = fresh.cookie;
    sess.csrf = fresh.csrf;
    r = await soloRequest("POST", "/api/cctv/start-stream", sess.cookie, sess.csrf, {
      id: String(SOLO[sess.name ?? ""]),
    });
    sess.cookie = mergeCookies(sess.cookie, r.cookies);
  }
  if (r.status === 429) throw httpError(429, "Surakarta rate limit, coba lagi sebentar");
  if (r.status < 200 || r.status >= 300 || !r.json)
    throw httpError(502, `Gagal memulai stream Surakarta (HTTP ${r.status})`);
  if (r.json.status === "fallback" || !r.json.playlist_url)
    throw httpError(502, "Stream Surakarta tidak tersedia (fallback tidak dipakai)");
  // playlist_url resmi hanya dipakai bila tetap di host Solo + .m3u8
  // (anti-SSRF: URL dari respons tidak boleh mengarahkan proxy ke host lain).
  try {
    const pu = new URL(String(r.json.playlist_url));
    if (pu.hostname === SOLO_HOST && decodeURIComponent(pu.pathname).toLowerCase().endsWith(".m3u8"))
      sess.playlistUrl = pu.href;
  } catch {
    /* abaikan */
  }
  return sess;
}

function soloHeartbeat(sess: SoloSession): void {
  if (!sess.ready || sess.heartbeatPromise) return;
  if (Date.now() - (sess.lastHeartbeatAt ?? 0) < 30000) return;
  sess.lastHeartbeatAt = Date.now();
  sess.heartbeatPromise = soloStart(sess)
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      sess.heartbeatPromise = null;
    });
  scheduleBackground(sess.heartbeatPromise);
}

async function soloEnsureSession(name: string, publicId: string | null): Promise<SoloSession> {
  const cur = store.soloSessions.get(name);
  if (cur?.ready) {
    cur.lastAccess = Date.now();
    if (publicId) cur.publicId = publicId;
    soloHeartbeat(cur);
    return cur;
  }
  if (cur?.promise) return cur.promise;
  if (cur?.failedAt && Date.now() - cur.failedAt < 30000)
    throw httpError(502, cur.failMessage || "Sesi Surakarta gagal, coba lagi sebentar");
  const promise = (async (): Promise<SoloSession> => {
    const page = await soloPage();
    const sess: SoloSession = {
      name,
      cookie: page.cookie,
      csrf: page.csrf,
      playlistUrl: null,
      ready: false,
      lastAccess: Date.now(),
      lastHeartbeatAt: Date.now(),
      timer: null,
      publicId: publicId || null,
      lastForceAt: cur?.lastForceAt || 0,
    };
    await soloStart(sess);
    sess.ready = true;
    sess.lastAccess = Date.now();
    sess.lastHeartbeatAt = Date.now();
    sess.timer = setInterval(() => {
      if (Date.now() - (sess.lastAccess ?? 0) > 100000) {
        // Idle: berhenti heartbeat (portal tidak punya endpoint stop).
        if (sess.timer) clearInterval(sess.timer);
        if (store.soloSessions.get(name) === sess) store.soloSessions.delete(name);
        return;
      }
      soloHeartbeat(sess);
    }, 40000);
    sess.timer.unref?.();
    store.soloSessions.set(name, sess);
    return sess;
  })();
  store.soloSessions.set(name, { promise, lastForceAt: cur?.lastForceAt || 0 });
  try {
    return await promise;
  } catch (e) {
    store.soloSessions.set(name, {
      failedAt: Date.now(),
      failMessage: e instanceof Error ? e.message : undefined,
      lastForceAt: cur?.lastForceAt || 0,
    });
    throw e;
  }
}

// Sesi baru paksa (retry 404/403), dibatasi 1x/30 detik per kamera agar
// segmen basi dari satu penonton tidak me-restart stream semua penonton
// (start-stream Solo terukur ~7 detik).
async function soloForceNewSession(
  name: string,
  publicId: string | null,
): Promise<SoloSession | null> {
  const cur = store.soloSessions.get(name);
  if (cur?.lastForceAt && Date.now() - cur.lastForceAt < 30000) return null;
  if (cur?.timer) clearInterval(cur.timer);
  store.soloSessions.set(name, { lastForceAt: Date.now() });
  return soloEnsureSession(name, publicId);
}

function soloCameraName(u: URL): string | null {
  if (u.hostname !== SOLO_HOST) return null;
  const m = u.pathname.match(/^\/stream\/([^/]+)\//);
  if (!m) return null;
  let name: string;
  try {
    name = decodeURIComponent(m[1]).toUpperCase();
  } catch {
    return null;
  }
  return Object.prototype.hasOwnProperty.call(SOLO, name) ? name : null;
}

// Segmen kamera sesi: /api/proxy?sesi=<id kamera>&url=... agar request
// segmen ikut menyentuh sesi (heartbeat). Non-sesi cukup url saja.
function proxyUri(abs: string, sesi: string | null): string {
  return sesi
    ? "/api/proxy?sesi=" + encodeURIComponent(sesi) + "&url=" + encodeURIComponent(abs)
    : "/api/proxy?url=" + encodeURIComponent(abs);
}

function rewritePlaylist(text: string, base: string, sesi: string | null): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const t = line.trim();
      if (!t) return line;
      const wrap = (abs: string) => proxyUri(abs, sesi);
      if (t.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (m, uri: string) => {
          try {
            return 'URI="' + wrap(new URL(uri, base).href) + '"';
          } catch {
            return m;
          }
        });
      }
      try {
        return wrap(new URL(t, base).href);
      } catch {
        return line;
      }
    })
    .join("\n");
}

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
};

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, { status: 204, headers: CORS });
}

async function handle(req: NextRequest): Promise<NextResponse> {
  // Heartbeat latar (Depok/Solo) harus selesai walau respons sudah terkirim.
  after(async () => {
    const pending = store.background.splice(0, store.background.length);
    if (pending.length) await Promise.allSettled(pending);
  });

  const raw = req.nextUrl.searchParams.get("url");
  const sesi = req.nextUrl.searchParams.get("sesi");
  if (!raw) throw httpError(400, "Parameter url wajib");
  let target = await validateUrl(raw);
  const range = req.headers.get("range");

  let slug = sumedangSlug(target);
  let extra: Record<string, string> | null = null;
  const sesiSlug = sesi && sesi.startsWith("kab-sumedang-") ? sesi.slice("kab-sumedang-".length) : null;
  if (slug === "__unknown__" && !sesiSlug) throw httpError(403, "Kamera ATCS Sumedang tidak dikenal");
  if ((slug || sesiSlug) && target.hostname === "atcs.sumedangkab.go.id") {
    const candidates: string[] = [];
    if (sesiSlug) {
      const dyn = await atcsSlugMap();
      if (dyn[sesiSlug]) candidates.push(dyn[sesiSlug]);
    }
    if (slug && slug !== "__unknown__" && !candidates.includes(slug)) candidates.push(slug);
    if (sesiSlug && !candidates.includes(sesiSlug)) candidates.push(sesiSlug);
    let lastErr: unknown = null;
    for (const cand of candidates) {
      try {
        const sess = await sumedangSession(cand, false);
        slug = cand;
        extra = {
          Cookie: sess.cookie ?? "",
          Origin: "https://atcs.sumedangkab.go.id",
          Referer: "https://atcs.sumedangkab.go.id/cctv",
        };
        // UUID relay berganti tiap sesi: playlist wajib dari playback_url
        // sesi segar, bukan URL tersimpan yang sudah basi (404).
        if (sess.playbackUrl && /\/index\.m3u8$/i.test(target.pathname))
          target = await validateUrl(sess.playbackUrl);
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (lastErr) throw lastErr;
  }

  const depokId = depokDigits(target) || (sesi ? DEPOK_BY_PUBLIC_ID[sesi] : undefined) || null;
  if (depokId) {
    const dsess = await depokEnsureSession(depokId, sesi);
    if (target.hostname === "dishub.depok.go.id")
      extra = { Cookie: dsess.cookie ?? "", Referer: "https://dishub.depok.go.id/cctv" };
  }

  const soloName = soloCameraName(target) || (sesi ? SOLO_BY_PUBLIC_ID[sesi] : undefined) || null;
  if (target.hostname === SOLO_HOST && !soloName) throw httpError(403, "Kamera Surakarta tidak dikenal");
  if (soloName) {
    const ssess = await soloEnsureSession(soloName, sesi);
    if (target.hostname === SOLO_HOST) {
      extra = { Cookie: ssess.cookie ?? "", Referer: "https://" + SOLO_HOST + "/cctv" };
      if (ssess.playlistUrl && /\.m3u8$/i.test(decodeURIComponent(target.pathname)))
        target = await validateUrl(ssess.playlistUrl);
    }
  }

  let { res: up, finalUrl } = await fetchUpstream(target, range, extra);

  if (soloName && target.hostname === SOLO_HOST && [403, 404].includes(up.status)) {
    // Retry sekali dengan sesi baru (stream mungkin mati di server Solo).
    await up.body?.cancel().catch(() => undefined);
    const ssess = await soloForceNewSession(soloName, sesi);
    if (ssess) {
      extra = { Cookie: ssess.cookie ?? "", Referer: "https://" + SOLO_HOST + "/cctv" };
      if (ssess.playlistUrl && /\.m3u8$/i.test(decodeURIComponent(target.pathname)))
        target = await validateUrl(ssess.playlistUrl);
    }
    ({ res: up, finalUrl } = await fetchUpstream(target, range, extra));
  }
  if (depokId && target.hostname === "dishub.depok.go.id" && [403, 404].includes(up.status)) {
    await up.body?.cancel().catch(() => undefined);
    const dsess = await depokForceNewSession(depokId, sesi);
    if (dsess) extra = { Cookie: dsess.cookie ?? "", Referer: "https://dishub.depok.go.id/cctv" };
    ({ res: up, finalUrl } = await fetchUpstream(target, range, extra));
  }
  if (slug && slug !== "__unknown__" && [401, 403, 404].includes(up.status)) {
    await up.body?.cancel().catch(() => undefined);
    const sess = await sumedangSession(slug, true);
    extra = {
      Cookie: sess.cookie ?? "",
      Origin: "https://atcs.sumedangkab.go.id",
      Referer: "https://atcs.sumedangkab.go.id/cctv",
    };
    if (sess.playbackUrl && /\/index\.m3u8$/i.test(target.pathname))
      target = await validateUrl(sess.playbackUrl);
    ({ res: up, finalUrl } = await fetchUpstream(target, range, extra));
  }

  const isPlaylist =
    decodeURIComponent(finalUrl.pathname).toLowerCase().endsWith(".m3u8") ||
    decodeURIComponent(target.pathname).toLowerCase().endsWith(".m3u8") ||
    // Palembang media?resource= bisa playlist varian (content-type mpegurl)
    /mpegurl/i.test(up.headers.get("content-type") || "");

  if (up.status < 200 || up.status >= 300) {
    await up.body?.cancel().catch(() => undefined);
    return new NextResponse("Upstream HTTP " + up.status, {
      status: up.status,
      headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  if (isPlaylist) {
    const buf = await up.arrayBuffer();
    if (buf.byteLength > MAX_PLAYLIST) throw httpError(502, "Playlist terlalu besar");
    const text = new TextDecoder().decode(buf);
    if (!text.includes("#EXTM3U")) throw httpError(502, "Upstream bukan playlist HLS");
    const body = rewritePlaylist(text, finalUrl.href, sesi);
    return new NextResponse(req.method === "HEAD" ? null : body, {
      headers: {
        ...CORS,
        "Content-Type": "application/vnd.apple.mpegurl",
        "Cache-Control": "no-store",
      },
    });
  }

  // Stream live mp3/mp4/ogg jangan di-cache CDN 60 dtk (respons tak
  // berujung/stale); segmen HLS pendek tetap boleh cache singkat.
  const liveFile = /\.(mp3|mp4|m4v|ogg|m4a|opus)$/i.test(decodeURIComponent(target.pathname)) ||
    /^(audio\/|video\/mp4)/i.test(up.headers.get("content-type") || "");
  const headers: Record<string, string> = {
    ...CORS,
    "Cache-Control": liveFile ? "no-store" : "public, s-maxage=60, stale-while-revalidate=120",
  };
  for (const h of ["content-type", "content-length", "content-range", "accept-ranges", "last-modified", "etag"]) {
    const v = up.headers.get(h);
    if (v) headers[h] = v;
  }
  if (!headers["content-type"]) headers["content-type"] = "video/mp2t";
  if (req.method === "HEAD") {
    await up.body?.cancel().catch(() => undefined);
    return new NextResponse(null, { status: up.status, headers });
  }
  return new NextResponse(up.body, { status: up.status, headers });
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    return await handle(req);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 502;
    const message = e instanceof Error ? e.message : "Proxy gagal";
    return new NextResponse(message, {
      status,
      headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

export async function HEAD(req: NextRequest): Promise<NextResponse> {
  return GET(req);
}
