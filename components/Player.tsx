"use client";
import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import type { Camera } from "@/lib/cameras";

const WORKER = "https://cctvid.invitnesia.com/proxy/?url=";

export default function Player({ cam }: { cam: Camera }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"loading" | "playing" | "error">("loading");
  const [muted, setMuted] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    setState("loading");
    video.volume = 1; // tombol volume fisik HP jadi master
    const isAudio = cam.radio || /\.(mp3|aac)(\?|$)/i.test(cam.url);
    // Urutan: sesi -> Worker (sesi ditangani VPS) ; biasa -> langsung, Worker, proxy Vercel.
    const sources = cam.sesi
      ? [WORKER + encodeURIComponent(cam.url), `/api/proxy?url=${encodeURIComponent(cam.url)}`]
      : [cam.url, WORKER + encodeURIComponent(cam.url), `/api/proxy?url=${encodeURIComponent(cam.url)}`];
    let idx = 0, hls: Hls | null = null, dead = false, timer: ReturnType<typeof setTimeout>;
    const tryNext = () => { if (!dead && idx < sources.length - 1) { idx++; load(); } else if (!dead) setState("error"); };
    const load = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (video.readyState < 2) tryNext(); }, cam.sesi ? 30000 : 15000);
      const src = sources[idx];
      hls?.destroy(); hls = null;
      if (!isAudio && src.includes(".m3u8") || src.includes("proxy")) {
        if (Hls.isSupported() && !isAudio) {
          hls = new Hls({ maxBufferLength: 20, manifestLoadingTimeOut: 20000, fragLoadingTimeOut: 40000 });
          hls.loadSource(src); hls.attachMedia(video);
          hls.on(Hls.Events.ERROR, (_e, d) => { if (d.fatal) tryNext(); });
        } else { video.src = src; }
      } else video.src = src;
      video.play().catch(() => { video.muted = true; setMuted(true); video.play().catch(() => {}); });
    };
    const onPlaying = () => { clearTimeout(timer); setState("playing"); };
    const onVol = () => setMuted(video.muted || video.volume === 0);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("volumechange", onVol);
    load();
    // riwayat lokal untuk afinitas rekomendasi (tanpa login, hanya di HP pengguna)
    try {
      const key = "cctvid-history";
      const h = JSON.parse(localStorage.getItem(key) || "[]");
      h.unshift({ id: cam.id, wilayah: cam.wilayah, kategori: cam.kategori, at: Date.now() });
      localStorage.setItem(key, JSON.stringify(h.slice(0, 100)));
    } catch {}
    return () => { dead = true; clearTimeout(timer); hls?.destroy(); video.removeEventListener("playing", onPlaying); video.removeEventListener("volumechange", onVol); };
  }, [cam, attempt]);

  const unmute = () => { const v = ref.current; if (v) { v.muted = false; v.volume = 1; setMuted(false); v.play().catch(() => {}); } };
  return (
    <div className="player">
      <video ref={ref} playsInline autoPlay muted controls={state === "playing"} poster="" />
      {cam.radio && state === "playing" && <div className="radio-overlay">📻 {cam.nama}<span>Radio live · audio saja</span></div>}
      {state === "loading" && <div className="player-msg"><div className="spinner" />Memuat siaran langsung…</div>}
      {state === "error" && (
        <div className="player-msg">Siaran tidak terjangkau saat ini.
          <button className="pill-btn" onClick={() => setAttempt((a) => a + 1)}>Coba lagi</button>
        </div>
      )}
      {state === "playing" && muted && cam.audio && <button className="unmute" onClick={unmute}>🔊 Ketuk untuk suara</button>}
    </div>
  );
}
