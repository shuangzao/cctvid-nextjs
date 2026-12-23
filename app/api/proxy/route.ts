import { NextRequest, NextResponse } from "next/server";
export const runtime = "edge";

// Proxy HLS anti-CORS. Hanya media publik: http/https, bukan IP privat/localhost,
// ekstensi media/playlist saja. Playlist ditulis ulang agar segmen lewat proxy ini.
const BLOCKED = /^(localhost|.*\.local|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[::1\])/i;
const MEDIA = /\.(m3u8|ts|m4s|mp4|aac|mp3|key|vtt)(\?|$)/i;

export async function GET(req: NextRequest) {
  const target = req.nextUrl.searchParams.get("url") || "";
  let u: URL;
  try { u = new URL(target); } catch { return NextResponse.json({ error: "url tidak valid" }, { status: 400 }); }
  if (!/^https?:$/.test(u.protocol) || BLOCKED.test(u.hostname) || u.username || u.password)
    return NextResponse.json({ error: "url ditolak" }, { status: 403 });
  const isPlaylist = /\.m3u8(\?|$)/i.test(u.pathname + u.search);
  if (!isPlaylist && !MEDIA.test(u.pathname + u.search) && !/playback\/media/.test(u.pathname))
    return NextResponse.json({ error: "bukan media" }, { status: 403 });
  let res: Response;
  try {
    res = await fetch(u.toString(), { headers: { "User-Agent": "Mozilla/5.0 CCTVID", Referer: u.origin + "/" }, redirect: "follow" });
  } catch { return NextResponse.json({ error: "upstream tidak terjangkau" }, { status: 502 }); }
  if (!res.ok) return NextResponse.json({ error: `upstream ${res.status}` }, { status: 502 });
  const ct = res.headers.get("content-type") || "";
  const headers = { "Access-Control-Allow-Origin": "*", "Cache-Control": isPlaylist ? "no-store" : "public, s-maxage=60, stale-while-revalidate=120" };
  if (isPlaylist || ct.includes("mpegurl")) {
    const text = await res.text();
    const base = res.url || u.toString();
    const rewritten = text.split("\n").map((line) => {
      const t = line.trim();
      if (!t) return line;
      if (t.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (_m, uri) => `URI="/api/proxy?url=${encodeURIComponent(new URL(uri, base).toString())}"`);
      }
      return `/api/proxy?url=${encodeURIComponent(new URL(t, base).toString())}`;
    }).join("\n");
    return new NextResponse(rewritten, { headers: { ...headers, "Content-Type": "application/vnd.apple.mpegurl" } });
  }
  return new NextResponse(res.body, { headers: { ...headers, "Content-Type": ct || "video/mp2t" } });
}
