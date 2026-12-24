'use client';
import {
    Camera as CameraIcon,
    Check,
    ChevronLeft,
    ChevronRight,
    Gauge,
    Info,
    Keyboard,
    Maximize,
    Minimize,
    Pause,
    PictureInPicture2,
    Play,
    Radio,
    RectangleHorizontal,
    RotateCcw,
    Settings,
    Share2,
    Sparkles,
    Sun,
    VideoOff,
    Volume1,
    Volume2,
    VolumeX,
    X,
} from 'lucide-react';
import Hls from 'hls.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { setAmbienceVolume, startAmbience, stopAmbience } from '../lib/ambience';
import type { Camera } from '../lib/types';
import { usePlayerStore } from '../stores/player';
import { PlayerSkeleton } from './Skeletons';

type Route = 'direct' | 'vercel' | 'worker';

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function proxyUrl(camera: Camera, workerUrl: string, route: Route): string {
    // Proxy utama: Vercel Function /api/proxy. Kamera sesi wajib lewat sini
    // (sesi publik resmi dibuat di Vercel Function, param sesi = id kamera);
    // Worker Cloudflare hanya fallback untuk kamera non-sesi.
    if (route === 'vercel') {
        const sesi = camera.sesi ? `sesi=${encodeURIComponent(camera.id)}&` : '';
        return `/api/proxy?${sesi}url=${encodeURIComponent(camera.url)}`;
    }
    return `${workerUrl}/proxy/?url=${encodeURIComponent(camera.url)}`;
}

function fmt(sec: number): string {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
}

export default function Player({ camera }: { camera: Camera }) {
    const workerUrl = 'https://cctvid.invitnesia.com';
    const theater = usePlayerStore((s) => s.theater);
    const onToggleTheater = usePlayerStore((s) => s.toggleTheater);
    const muted = usePlayerStore((s) => s.muted);
    const setMuted = usePlayerStore((s) => s.setMuted);
    const volume = usePlayerStore((s) => s.volume);
    const setVolume = usePlayerStore((s) => s.setVolume);
    const brightness = usePlayerStore((s) => s.brightness);
    const setBrightness = usePlayerStore((s) => s.setBrightness);
    const speed = usePlayerStore((s) => s.speed);
    const setSpeed = usePlayerStore((s) => s.setSpeed);
    const ambient = usePlayerStore((s) => s.ambient);
    const setAmbient = usePlayerStore((s) => s.setAmbient);
    const fit = usePlayerStore((s) => s.fit);
    const setFit = usePlayerStore((s) => s.setFit);

    const videoRef = useRef<HTMLVideoElement>(null);
    const wrapRef = useRef<HTMLDivElement>(null);
    const holderRef = useRef<HTMLDivElement>(null);
    const hlsRef = useRef<Hls | null>(null);
    const [state, setState] = useState<'loading' | 'playing' | 'error'>('loading');
    const [paused, setPaused] = useState(false);
    const [flash, setFlash] = useState<'play' | 'pause' | null>(null);
    // Origin lambat terukur (Jogja/Wowza 2026-12-23): playlist ~12 dtk dari
    // jaringan umum, segmen 10 dtk/±4 MB. Jalur direct+Worker membuang
    // ±27 dtk lalu timeout frag 8 dtk membunuh segmen sebelum selesai =
    // loading terus. Host ini langsung lewat proxy Vercel dengan timeout
    // longgar, melewati percobaan direct yang membuang waktu.
    const slowOrigin = /cctvjss\.jogjakota\.go\.id/i.test(camera.url);
    // Bantul tercatat CORS * padahal respons tanpa Access-Control-Allow-Origin
    // (terukur 2026-12-23), direct selalu gagal CORS: lewati direct.
    const corsLie = /stream\.bantulkab\.go\.id/i.test(camera.url);
    // http:// di halaman https = mixed-content, browser memblokir direct
    // (5 kamera Serang): wajib lewat proxy, jangan buang satu percobaan.
    const mixedContent = /^http:/i.test(camera.url);
    const directOk = !camera.sesi && !slowOrigin && !corsLie && !mixedContent &&
        (camera.cors === '*' || (camera.cors ?? '').startsWith('echo'));
    const [route, setRoute] = useState<Route>(directOk ? 'direct' : 'vercel');
    const [quality, setQuality] = useState('');
    const [levels, setLevels] = useState<{ height: number; idx: number }[]>([]);
    const [level, setLevel] = useState(-1);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [statsOpen, setStatsOpen] = useState(false);
    const [fullscreen, setFullscreen] = useState(false);
    const [pip, setPip] = useState(false);
    const [pipSupported, setPipSupported] = useState(false);
    const [showControls, setShowControls] = useState(true);
    const [behind, setBehind] = useState(0);
    const [attempt, setAttempt] = useState(0);
    const [scrubPct, setScrubPct] = useState(1);
    const [bufferedPct, setBufferedPct] = useState(0);
    const [scrubHover, setScrubHover] = useState<{ pct: number; behind: number } | null>(null);
    const [toast, setToast] = useState('');
    const [seekFlash, setSeekFlash] = useState<{ side: 'left' | 'right'; secs: number; key: number } | null>(null);
    const [hud, setHud] = useState('');
    const [holdRate, setHoldRate] = useState(false);
    const [mini, setMini] = useState(false);
    const [miniPos, setMiniPos] = useState<{ x: number; y: number } | null>(null);
    const [miniDragging, setMiniDragging] = useState(false);
    const [ambientColor, setAmbientColor] = useState('');
    // Ambience buatan opsional untuk kamera tanpa audio asli. Default mati,
    // label jujur bukan suara lokasi. Pilihan diingat per perangkat.
    const [ambienceOn, setAmbienceOn] = useState(() => {
        try { return localStorage.getItem('cctvid-ambience') === '1'; } catch { return false; }
    });
    const [stats, setStats] = useState<string[]>([]);
    // Bisu paksa browser (autoplay bersuara ditolak), BUKAN pilihan pengguna:
    // tidak menimpa preferensi bisu tersimpan, dan satu ketuk membunyikan
    // lagi agar tombol volume fisik HP langsung berpengaruh.
    const [autoMuted, setAutoMutedState] = useState(false);
    const autoMutedRef = useRef(false);
    const setAutoMuted = useCallback((value: boolean) => {
        autoMutedRef.current = value;
        setAutoMutedState(value);
    }, []);
    const effectiveMuted = muted || autoMuted;

    const hideTimer = useRef<number>(0);
    const toastTimer = useRef<number>(0);
    const tapTimer = useRef<number>(0);
    const lastTap = useRef<{ time: number; x: number }>({ time: 0, x: 0 });
    const seekAccum = useRef<{ side: 'left' | 'right'; secs: number; time: number }>({
        side: 'left',
        secs: 0,
        time: 0,
    });
    const suppressClick = useRef(false);
    const holdTimer = useRef<number>(0);
    const pointerStart = useRef<{ x: number; y: number; time: number } | null>(null);
    const touchStart = useRef<{
        x: number;
        y: number;
        value: number;
        mode: '' | 'seek' | 'volume' | 'brightness';
    } | null>(null);
    const inView = useRef(true);
    const miniDismissed = useRef(false);
    const miniDrag = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        moved: boolean;
    } | null>(null);
    const miniCorner = useRef<string>(
        typeof window !== 'undefined' ? (window.localStorage.getItem('cctvid-mini-corner') ?? 'br') : 'br',
    );
    const pausedRef = useRef(false);
    const ambientBroken = useRef(false);
    const pendingBehind = useRef<number | null>(null);
    const scrubbing = useRef(false);

    const showToast = useCallback((text: string) => {
        setToast(text);
        window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(''), 2200);
    }, []);

    const pokeControls = useCallback(() => {
        setShowControls(true);
        window.clearTimeout(hideTimer.current);
        hideTimer.current = window.setTimeout(() => setShowControls(false), 3000);
    }, []);

    // Putar dengan suara bila pengguna tidak membisukan sendiri, supaya
    // tombol volume fisik HP langsung mengatur kerasnya. Bila browser
    // menolak autoplay bersuara, jatuh ke bisu + pill "Ketuk untuk suara"
    // (bukan macet loading), dan preferensi pengguna tidak ditimpa.
    const attemptPlay = useCallback((video: HTMLVideoElement) => {
        const prefs = usePlayerStore.getState();
        video.volume = prefs.volume;
        if (prefs.muted) {
            video.muted = true;
            void video.play().catch(() => undefined);
            return;
        }
        video.muted = false;
        void video.play().then(
            () => setAutoMuted(false),
            (error: unknown) => {
                if ((error as { name?: string })?.name !== 'NotAllowedError') return;
                setAutoMuted(true);
                video.muted = true;
                void video.play().catch(() => undefined);
            },
        );
    }, [setAutoMuted]);

    // ---- Muat stream: direct -> Vercel -> Worker (non-sesi saja) ----
    useEffect(() => {
        try {
            const origin = new URL(camera.url).origin;
            const link = document.createElement('link');
            link.rel = 'preconnect';
            link.href = origin;
            document.head.appendChild(link);
            return () => {
                link.remove();
            };
        } catch {
            return undefined;
        }
    }, [camera.url]);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        setState('loading');
        miniDismissed.current = false;
        const t = Number(new URLSearchParams(window.location.search).get('t'));
        pendingBehind.current = Number.isFinite(t) && t > 3 ? t : null;
        let hls: Hls | null = null;
        let cancelled = false;
        const proxyPlan: Route[] = camera.sesi ? ['vercel'] : ['vercel', 'worker'];
        let currentRoute: Route = directOk ? 'direct' : proxyPlan[0];
        let routeStep = 0;
        // Radio tanpa .m3u8 = stream audio (termasuk mp3 tanpa ekstensi:
        // arenastreaming/revma/siar); radio .m3u8 tetap HLS. Dulu mp3
        // tanpa ekstensi lolos sebagai HLS dan audio hanya direct tanpa
        // fallback proxy bila direct gagal/mixed-content.
        const isAudioStream =
            camera.streamType === 'audio' ||
            camera.streamType === 'mp3' ||
            (camera.streamType === 'radio' && !/\.m3u8($|\?)/i.test(camera.url)) ||
            /\.(mp3|aac|m4a|ogg)($|\?)/i.test(camera.url);
        const routePlan: Route[] = isAudioStream
            ? mixedContent
                ? proxyPlan
                : ['direct', ...proxyPlan]
            : slowOrigin
            ? ['vercel', 'worker', 'direct']
            : directOk
              ? ['direct', ...proxyPlan]
              : proxyPlan;
        currentRoute = routePlan[0];
        setRoute(currentRoute);

        let deadline = 0;
        let armDeadline = () => undefined;
        const start = (nextRoute: Route) => {
            if (cancelled) return;
            currentRoute = nextRoute;
            setRoute(nextRoute);
            const src = nextRoute === 'direct' ? camera.url : proxyUrl(camera, workerUrl, nextRoute);
            const isAudio = isAudioStream;
            const isMp4 = camera.streamType === 'mp4' || /\.mp4($|\?)/i.test(camera.url);
            if (isMp4 || isAudio) {
                hls?.destroy();
                hls = null;
                video.onerror = () => {
                    if (cancelled) return;
                    routeStep += 1;
                    if (routeStep < routePlan.length) {
                        start(routePlan[routeStep]);
                        armDeadline();
                    } else {
                        setState('error');
                    }
                };
                video.src = src;
                attemptPlay(video);
            } else if (Hls.isSupported()) {
                hls?.destroy();
                hls = new Hls({
                    testBandwidth: false,
                    capLevelToPlayerSize: false,
                    abrEwmaDefaultEstimate: 20_000_000,
                    manifestLoadingMaxRetry: 1,
                    // 8 dtk terlalu ketat untuk origin pemerintah yang
                    // lambat tapi hidup; 12 dtk + deadline rute 20 dtk.
                    manifestLoadingTimeOut: camera.sesi ? 40000 : slowOrigin ? 20000 : 12000,
                    levelLoadingMaxRetry: 1,
                    levelLoadingTimeOut: camera.sesi ? 40000 : slowOrigin ? 20000 : 12000,
                    fragLoadingMaxRetry: 2,
                    // Segmen Jogja 10 dtk/±4 MB butuh ±9 dtk lewat proxy:
                    // timeout 8 dtk = loading terus. Umum 20 dtk, lambat 40 dtk.
                    fragLoadingTimeOut: slowOrigin ? 40000 : 20000,
                    liveSyncDurationCount: slowOrigin ? 2 : 3,
                    maxBufferLength: slowOrigin ? 40 : 30,
                });
                hlsRef.current = hls;
                hls.loadSource(src);
                hls.attachMedia(video);
                hls.on(Hls.Events.MANIFEST_PARSED, () => {
                    if (hls && hls.levels.length > 0) {
                        hls.nextLoadLevel = hls.levels.length - 1;
                        setLevels(hls.levels.map((l, idx) => ({ height: l.height, idx })).filter((l) => l.height > 0));
                    }
                    attemptPlay(video);
                });
                hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
                    const lvl = hls?.levels[data.level];
                    if (lvl?.height) setQuality(`${lvl.height}p`);
                });
                hls.on(Hls.Events.ERROR, (_event, data) => {
                    if (cancelled) return;
                    if (
                        !data.fatal &&
                        data.type === Hls.ErrorTypes.NETWORK_ERROR &&
                        hls &&
                        hls.levels.length > 1 &&
                        hls.currentLevel > 0
                    ) {
                        hls.nextLoadLevel = hls.currentLevel - 1;
                        return;
                    }
                    if (!data.fatal) return;
                    if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                        hls?.recoverMediaError();
                        return;
                    }
                    routeStep += 1;
                    if (routeStep < routePlan.length) {
                        start(routePlan[routeStep]);
                        armDeadline();
                    } else {
                        setState('error');
                    }
                });
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                // HLS native (Safari): tanpa onerror rute berikutnya
                // tidak pernah dicoba saat direct/proxy gagal.
                video.onerror = () => {
                    if (cancelled) return;
                    routeStep += 1;
                    if (routeStep < routePlan.length) {
                        start(routePlan[routeStep]);
                        armDeadline();
                    } else {
                        setState('error');
                    }
                };
                video.src = src;
                attemptPlay(video);
            } else {
                setState('error');
            }
        };

        armDeadline = () => {
            window.clearTimeout(deadline);
            deadline = window.setTimeout(
                () => {
                    if (cancelled || video.readyState >= 2) return;
                    routeStep += 1;
                    if (routeStep < routePlan.length) {
                        start(routePlan[routeStep]);
                        armDeadline();
                    } else {
                        hls?.destroy();
                        setState('error');
                    }
                },
                camera.sesi ? 60000 : slowOrigin ? 45000 : currentRoute === 'direct' ? 15000 : 20000,
            );
        };
        start(currentRoute);
        armDeadline();
        return () => {
            cancelled = true;
            window.clearTimeout(deadline);
            video.onerror = null;
            hls?.destroy();
            hlsRef.current = null;
        };
    }, [camera, directOk, slowOrigin, mixedContent, attempt, workerUrl, attemptPlay]);

    // Terapkan preferensi tersimpan ke elemen video.
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        video.volume = volume;
        video.muted = effectiveMuted;
        if (!holdRate) video.playbackRate = speed;
    }, [volume, effectiveMuted, speed, holdRate]);

    useEffect(() => {
        try { localStorage.setItem('cctvid-ambience', ambienceOn ? '1' : '0'); } catch { /* abaikan */ }
        if (ambienceOn && !camera.hasAudio && !effectiveMuted && volume > 0 && !paused && state === 'playing') {
            startAmbience(volume);
            return () => stopAmbience();
        }
        stopAmbience();
        return undefined;
        // volume sengaja tidak memulai ulang; diatur efek di bawah.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ambienceOn, camera.hasAudio, effectiveMuted, paused, state]);

    useEffect(() => { setAmbienceVolume(volume); }, [volume]);

    // ---- Fullscreen + orientasi landscape di HP ----
    useEffect(() => {
        const onFs = () => {
            const isFs = Boolean(document.fullscreenElement);
            setFullscreen(isFs);
            const orientation = screen.orientation as ScreenOrientation & {
                lock?: (o: string) => Promise<void>;
                unlock?: () => void;
            };
            if (isFs && window.matchMedia('(pointer: coarse)').matches) {
                void orientation.lock?.('landscape').catch(() => undefined);
            } else if (!isFs) {
                try {
                    orientation.unlock?.();
                } catch {
                    /* abaikan */
                }
            }
            pokeControls();
        };
        document.addEventListener('fullscreenchange', onFs);
        return () => document.removeEventListener('fullscreenchange', onFs);
    }, [pokeControls]);

    const toggleFullscreen = useCallback(() => {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
        else void wrapRef.current?.requestFullscreen().catch(() => undefined);
    }, []);

    // ---- Picture-in-Picture ----
    useEffect(() => {
        setPipSupported(Boolean(document.pictureInPictureEnabled));
        const video = videoRef.current;
        if (!video) return;
        const onEnter = () => setPip(true);
        const onLeave = () => setPip(false);
        video.addEventListener('enterpictureinpicture', onEnter);
        video.addEventListener('leavepictureinpicture', onLeave);
        return () => {
            video.removeEventListener('enterpictureinpicture', onEnter);
            video.removeEventListener('leavepictureinpicture', onLeave);
        };
    }, []);

    const togglePip = useCallback(async () => {
        const video = videoRef.current;
        if (!video) return;
        try {
            if (document.pictureInPictureElement) await document.exitPictureInPicture();
            else await video.requestPictureInPicture();
        } catch {
            showToast('Picture-in-Picture tidak tersedia');
        }
    }, [showToast]);

    // ---- Miniplayer saat player keluar layar (ala YouTube) ----
    useEffect(() => {
        const holder = holderRef.current;
        if (!holder) return;
        const observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                inView.current = entry.isIntersecting;
                if (entry.isIntersecting) {
                    setMini(false);
                } else if (
                    !pausedRef.current &&
                    !miniDismissed.current &&
                    !document.fullscreenElement &&
                    !document.pictureInPictureElement
                ) {
                    setMini(true);
                }
            },
            { threshold: 0.15 },
        );
        observer.observe(holder);
        return () => observer.disconnect();
    }, [camera.id]);

    const closeMini = () => {
        miniDismissed.current = true;
        setMini(false);
        videoRef.current?.pause();
    };
    const expandMini = () => {
        setMini(false);
        holderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    // ---- Miniplayer bisa digeser ke mana-mana, lepas = snap sudut terdekat ----
    const miniSize = () => {
        const width = Math.min(window.innerWidth <= 760 ? 300 : 360, window.innerWidth - 24);
        return { width, height: (width * 9) / 16 };
    };
    const cornerPos = (corner: string) => {
        const { width, height } = miniSize();
        const margin = 12;
        const top = 68;
        const bottom = window.innerHeight - height - (window.innerWidth <= 760 ? 84 : 16);
        return {
            x: corner.endsWith('l') ? margin : Math.max(margin, window.innerWidth - width - margin),
            y: corner.startsWith('t') ? top : Math.max(top, bottom),
        };
    };
    useEffect(() => {
        if (!mini) return;
        setMiniPos(cornerPos(miniCorner.current));
        const onResize = () => setMiniPos(cornerPos(miniCorner.current));
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mini]);

    const onMiniPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!mini || (e.target as HTMLElement).closest('button')) return;
        const pos = miniPos ?? cornerPos(miniCorner.current);
        miniDrag.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            origX: pos.x,
            origY: pos.y,
            moved: false,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const onMiniPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const drag = miniDrag.current;
        if (!mini || !drag || drag.pointerId !== e.pointerId) return;
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) < 6) return;
        drag.moved = true;
        setMiniDragging(true);
        const { width, height } = miniSize();
        setMiniPos({
            x: Math.min(Math.max(8, drag.origX + dx), Math.max(8, window.innerWidth - width - 8)),
            y: Math.min(Math.max(8, drag.origY + dy), Math.max(8, window.innerHeight - height - 8)),
        });
    };
    const endMiniDrag = (e: React.PointerEvent<HTMLDivElement>) => {
        const drag = miniDrag.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        miniDrag.current = null;
        setMiniDragging(false);
        if (!drag.moved) return;
        // Klik/ketuk sesudah drag tidak boleh ikut memutar/menjeda video.
        suppressClick.current = true;
        window.clearTimeout(tapTimer.current);
        const { width, height } = miniSize();
        const pos = miniPos ?? { x: drag.origX, y: drag.origY };
        const corner = `${pos.y + height / 2 < window.innerHeight / 2 ? 't' : 'b'}${
            pos.x + width / 2 < window.innerWidth / 2 ? 'l' : 'r'
        }`;
        miniCorner.current = corner;
        try {
            window.localStorage.setItem('cctvid-mini-corner', corner);
        } catch {
            /* penyimpanan tidak tersedia */
        }
        setMiniPos(cornerPos(corner));
    };

    // ---- Aksi dasar ----
    const togglePlay = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;
        miniDismissed.current = false;
        if (video.paused) {
            attemptPlay(video);
            setFlash('play');
        } else {
            video.pause();
            setFlash('pause');
        }
        window.setTimeout(() => setFlash(null), 460);
        pokeControls();
    }, [pokeControls, attemptPlay]);

    const seekBy = useCallback(
        (delta: number) => {
            const video = videoRef.current;
            if (!video || video.seekable.length === 0) return;
            const start = video.seekable.start(0);
            const end = video.seekable.end(video.seekable.length - 1);
            video.currentTime = Math.min(end - 0.5, Math.max(start, video.currentTime + delta));
            pokeControls();
        },
        [pokeControls],
    );

    const goLive = useCallback(() => {
        const video = videoRef.current;
        if (!video || video.seekable.length === 0) return;
        video.currentTime = video.seekable.end(video.seekable.length - 1) - 1;
        attemptPlay(video);
        showToast('Siaran langsung');
        pokeControls();
    }, [pokeControls, showToast, attemptPlay]);

    const applyVolume = useCallback(
        (value: number, announce = false) => {
            const next = Math.min(1, Math.max(0, value));
            setVolume(next);
            setMuted(next === 0);
            setAutoMuted(false);
            const video = videoRef.current;
            if (video) {
                video.volume = next;
                video.muted = next === 0;
            }
            if (announce) setHud(`Volume ${Math.round(next * 100)}%`);
        },
        [setVolume, setMuted, setAutoMuted],
    );

    // Bisukan/bunyikan tanpa menghilangkan level volume: membunyikan lagi
    // kembali ke level terakhir (bawaan 100%, tombol fisik HP yang mengatur).
    const toggleMute = useCallback(() => {
        const video = videoRef.current;
        if (effectiveMuted) {
            const next = volume > 0 ? volume : 1;
            setVolume(next);
            setMuted(false);
            setAutoMuted(false);
            if (video) {
                video.volume = next;
                video.muted = false;
                if (video.paused) attemptPlay(video);
            }
            setHud(`Volume ${Math.round(next * 100)}%`);
        } else {
            setMuted(true);
            if (video) video.muted = true;
            setHud('Bisu');
        }
    }, [effectiveMuted, volume, setVolume, setMuted, setAutoMuted, attemptPlay]);

    // Sinkron dari elemen video: perubahan volume/bisu dari luar player
    // (kontrol native PiP, layar kunci, Bluetooth) ikut menggerakkan
    // slider + ikon. Perubahan dari applyVolume sendiri sudah sama dengan
    // store, jadi tidak memicu HUD ganda. Catatan jujur: browser tidak
    // mengekspos volume sistem HP ke web, jadi tombol fisik mengatur
    // kerasnya langsung di level sistem selama player tidak bisu dan
    // volume elemen 100% — itulah sebabnya bawaan dibuat begitu.
    const onVolumeChange = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;
        const prefs = usePlayerStore.getState();
        const volumeDiff = Math.abs(video.volume - prefs.volume) > 0.001;
        const mutedDiff = video.muted !== (prefs.muted || autoMutedRef.current);
        if (!volumeDiff && !mutedDiff) return;
        if (volumeDiff) setVolume(video.volume);
        setMuted(video.muted);
        setAutoMuted(false);
        setHud(video.muted || video.volume === 0 ? 'Bisu' : `Volume ${Math.round(video.volume * 100)}%`);
        pokeControls();
    }, [setVolume, setMuted, setAutoMuted, pokeControls]);

    const applyBrightness = useCallback(
        (value: number, announce = false) => {
            const next = Math.min(1.8, Math.max(0.5, value));
            setBrightness(next);
            if (announce) setHud(`Kecerahan ${Math.round(next * 100)}%`);
        },
        [setBrightness],
    );

    useEffect(() => {
        if (!hud) return;
        const timer = window.setTimeout(() => setHud(''), 900);
        return () => window.clearTimeout(timer);
    }, [hud]);

    const changeSpeed = useCallback(
        (next: number) => {
            const clamped = Math.min(2, Math.max(0.25, next));
            setSpeed(clamped);
            if (videoRef.current) videoRef.current.playbackRate = clamped;
            showToast(`Kecepatan ${clamped}×`);
        },
        [setSpeed, showToast],
    );

    // ---- Ketuk: sekali putar/jeda, dua kali sisi lompat, tengah layar penuh ----
    const onVideoClick = (e: React.MouseEvent<HTMLVideoElement>) => {
        if (suppressClick.current) {
            suppressClick.current = false;
            return;
        }
        if (autoMuted && (camera.hasAudio || ambienceOn) && !mini) {
            toggleMute();
            pokeControls();
            return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const now = Date.now();
        if (now - lastTap.current.time < 320 && Math.abs(x - lastTap.current.x) < 0.35) {
            window.clearTimeout(tapTimer.current);
            lastTap.current = { time: 0, x: 0 };
            if (x < 0.4 || x > 0.6) {
                const side = x < 0.4 ? 'left' : 'right';
                const accum = seekAccum.current;
                const secs = accum.side === side && now - accum.time < 900 ? accum.secs + 10 : 10;
                seekAccum.current = { side, secs, time: now };
                seekBy(side === 'left' ? -10 : 10);
                setSeekFlash({ side, secs, key: now });
                window.setTimeout(() => setSeekFlash((s) => (s?.key === now ? null : s)), 650);
            } else {
                toggleFullscreen();
            }
            return;
        }
        lastTap.current = { time: now, x };
        tapTimer.current = window.setTimeout(() => {
            if (showControls && !pausedRef.current && window.matchMedia('(pointer: coarse)').matches) {
                // Sentuh sekali saat kontrol tampil: sembunyikan (ala aplikasi YouTube).
                setShowControls(false);
                window.clearTimeout(hideTimer.current);
            } else {
                togglePlay();
            }
        }, 280);
    };

    // ---- Tahan untuk 2× + geser (seek / volume / kecerahan) ----
    const onPointerDown = (e: React.PointerEvent<HTMLVideoElement>) => {
        if (mini) return;
        pointerStart.current = { x: e.clientX, y: e.clientY, time: Date.now() };
        window.clearTimeout(holdTimer.current);
        holdTimer.current = window.setTimeout(() => {
            if (videoRef.current && !videoRef.current.paused) {
                setHoldRate(true);
                videoRef.current.playbackRate = 2;
                suppressClick.current = true;
            }
        }, 450);
    };
    const endPointer = () => {
        window.clearTimeout(holdTimer.current);
        if (holdRate) {
            setHoldRate(false);
            if (videoRef.current) videoRef.current.playbackRate = speed;
        }
        pointerStart.current = null;
    };
    const onPointerMove = (e: React.PointerEvent<HTMLVideoElement>) => {
        const start = pointerStart.current;
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) {
            window.clearTimeout(holdTimer.current);
        }
    };

    const onTouchStart = (e: React.TouchEvent<HTMLVideoElement>) => {
        if (mini) return;
        const touch = e.touches[0];
        touchStart.current = { x: touch.clientX, y: touch.clientY, value: 0, mode: '' };
        pokeControls();
    };
    const onTouchMove = (e: React.TouchEvent<HTMLVideoElement>) => {
        const start = touchStart.current;
        const video = videoRef.current;
        if (!start || !video) return;
        const touch = e.touches[0];
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        const rect = e.currentTarget.getBoundingClientRect();
        if (!start.mode && Math.hypot(dx, dy) > 24) {
            if (Math.abs(dx) > Math.abs(dy) * 1.4 && start.x > 28 && start.x < window.innerWidth - 28) {
                start.mode = 'seek';
                start.value = video.currentTime;
                window.clearTimeout(holdTimer.current);
            } else if (fullscreen && Math.abs(dy) > Math.abs(dx) * 1.4) {
                start.mode = start.x - rect.left < rect.width / 2 ? 'brightness' : 'volume';
                start.value = start.mode === 'brightness' ? brightness : effectiveMuted ? 0 : volume;
                window.clearTimeout(holdTimer.current);
            }
        }
        if (start.mode === 'seek') {
            const delta = (dx / rect.width) * 90;
            setHud(`${delta >= 0 ? '+' : ''}${Math.round(delta)} detik`);
        } else if (start.mode === 'volume') {
            applyVolume(start.value - dy / rect.height, true);
        } else if (start.mode === 'brightness') {
            applyBrightness(start.value - (dy / rect.height) * 1.3, true);
        }
    };
    const onTouchEnd = (e: React.TouchEvent<HTMLVideoElement>) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start || start.mode !== 'seek') return;
        const touch = e.changedTouches[0];
        const rect = e.currentTarget.getBoundingClientRect();
        const delta = ((touch.clientX - start.x) / rect.width) * 90;
        if (Math.abs(delta) >= 3) {
            seekBy(delta);
            suppressClick.current = true;
        }
        setHud('');
    };

    // ---- Keyboard ala YouTube ----
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            if (target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
            // Spasi/Enter pada tombol fokus = klik tombol itu, bukan toggle player.
            if ((e.key === ' ' || e.key === 'Enter') && target.closest?.('button, a')) return;
            if (!inView.current && !mini && !document.fullscreenElement) return;
            const key = e.key.toLowerCase();
            const handled = () => {
                e.preventDefault();
                pokeControls();
            };
            // Tombol volume fisik yang diteruskan browser ke halaman
            // (sebagian HP/TV/keyboard): volume sistem sudah diatur OS,
            // tugas player hanya memastikan tidak bisu agar tombol itu
            // terdengar. Tidak preventDefault agar OS tetap bekerja.
            if (e.key === 'AudioVolumeUp' || e.key === 'VolumeUp') {
                if (effectiveMuted) toggleMute();
                else setHud(`Volume ${Math.round(volume * 100)}%`);
                pokeControls();
                return;
            }
            if (e.key === 'AudioVolumeDown' || e.key === 'VolumeDown') {
                pokeControls();
                return;
            }
            if (e.key === 'AudioVolumeMute' || e.key === 'VolumeMute') {
                toggleMute();
                pokeControls();
                return;
            }
            if (key === 'escape') {
                setSettingsOpen(false);
                setStatsOpen(false);
                return;
            }
            if (key === ' ' || key === 'k') {
                handled();
                togglePlay();
            } else if (key === 'j') {
                handled();
                seekBy(-10);
                showToast('-10 detik');
            } else if (key === 'l') {
                handled();
                seekBy(10);
                showToast('+10 detik');
            } else if (key === 'arrowleft') {
                handled();
                seekBy(-5);
            } else if (key === 'arrowright') {
                handled();
                seekBy(5);
            } else if (key === 'arrowup') {
                handled();
                applyVolume((effectiveMuted ? 0 : volume) + 0.05, true);
            } else if (key === 'arrowdown') {
                handled();
                applyVolume((effectiveMuted ? 0 : volume) - 0.05, true);
            } else if (key === 'm') {
                handled();
                toggleMute();
            } else if (key === 'f') {
                handled();
                toggleFullscreen();
            } else if (key === 't') {
                handled();
                onToggleTheater();
            } else if (key === 'i') {
                handled();
                void togglePip();
            } else if (key === '0' || key === 'end') {
                handled();
                goLive();
            } else if (key === '<') {
                handled();
                changeSpeed(speed - 0.25);
            } else if (key === '>') {
                handled();
                changeSpeed(speed + 0.25);
            } else if (key === ',' && pausedRef.current) {
                handled();
                seekBy(-1 / 30);
            } else if (key === '.' && pausedRef.current) {
                handled();
                seekBy(1 / 30);
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [
        mini,
        togglePlay,
        seekBy,
        applyVolume,
        effectiveMuted,
        toggleMute,
        volume,
        toggleFullscreen,
        onToggleTheater,
        togglePip,
        goLive,
        changeSpeed,
        speed,
        pokeControls,
        showToast,
    ]);

    // Tutup pengaturan bila klik di luar menu.
    useEffect(() => {
        if (!settingsOpen) return;
        const close = (e: PointerEvent) => {
            if (!(e.target as HTMLElement).closest('.yt-settings-menu, [data-settings-btn]')) {
                setSettingsOpen(false);
            }
        };
        document.addEventListener('pointerdown', close);
        return () => document.removeEventListener('pointerdown', close);
    }, [settingsOpen]);

    // ---- Media Session (kontrol layar kunci / notifikasi) ----
    useEffect(() => {
        if (!('mediaSession' in navigator)) return;
        const video = videoRef.current;
        navigator.mediaSession.metadata = new MediaMetadata({
            title: camera.nama,
            artist: `CCTVID · ${camera.wilayah}`,
            artwork: [{ src: `/thumbs/${camera.id}.jpg`, sizes: '640x360', type: 'image/jpeg' }],
        });
        const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
            try {
                navigator.mediaSession.setActionHandler(action, handler);
            } catch {
                /* abaikan */
            }
        };
        set('play', () => { if (video) attemptPlay(video); });
        set('pause', () => video?.pause());
        set('seekbackward', (d) => seekBy(-(d.seekOffset ?? 10)));
        set('seekforward', (d) => seekBy(d.seekOffset ?? 10));
        set('stop', () => video?.pause());
        return () => {
            set('play', null);
            set('pause', null);
            set('seekbackward', null);
            set('seekforward', null);
            set('stop', null);
        };
    }, [camera, seekBy, attemptPlay]);

    // ---- Wake lock selama memutar ----
    useEffect(() => {
        if (paused || state !== 'playing') return;
        let lock: { release: () => Promise<void> } | null = null;
        let cancelled = false;
        const request = async () => {
            try {
                const nav = navigator as Navigator & {
                    wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> };
                };
                lock = (await nav.wakeLock?.request('screen')) ?? null;
                if (cancelled) void lock?.release();
            } catch {
                /* tidak didukung */
            }
        };
        void request();
        const onVisible = () => {
            if (document.visibilityState === 'visible') void request();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            cancelled = true;
            document.removeEventListener('visibilitychange', onVisible);
            void lock?.release().catch(() => undefined);
        };
    }, [paused, state]);

    // ---- Ambient mode: cahaya warna rata-rata frame ----
    useEffect(() => {
        if (!ambient || paused || mini || fullscreen || ambientBroken.current) {
            setAmbientColor('');
            return;
        }
        const sample = () => {
            const video = videoRef.current;
            if (!video || video.videoWidth === 0 || video.readyState < 2) return;
            try {
                const canvas = document.createElement('canvas');
                canvas.width = 24;
                canvas.height = 14;
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                if (!ctx) return;
                ctx.drawImage(video, 0, 0, 24, 14);
                const data = ctx.getImageData(0, 0, 24, 14).data;
                let r = 0;
                let g = 0;
                let b = 0;
                let n = 0;
                for (let i = 0; i < data.length; i += 16) {
                    r += data[i];
                    g += data[i + 1];
                    b += data[i + 2];
                    n += 1;
                }
                setAmbientColor(`rgba(${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)},.55)`);
            } catch {
                ambientBroken.current = true;
                setAmbientColor('');
            }
        };
        sample();
        const timer = window.setInterval(sample, 3000);
        return () => window.clearInterval(timer);
    }, [ambient, paused, mini, fullscreen]);

    // ---- Statistik untuk yang penasaran ----
    useEffect(() => {
        if (!statsOpen) return;
        const update = () => {
            const video = videoRef.current;
            if (!video) return;
            const hls = hlsRef.current;
            const lvl = hls && hls.currentLevel >= 0 ? hls.levels[hls.currentLevel] : null;
            let bufferAhead = 0;
            for (let i = 0; i < video.buffered.length; i += 1) {
                if (video.buffered.start(i) <= video.currentTime && video.currentTime <= video.buffered.end(i)) {
                    bufferAhead = video.buffered.end(i) - video.currentTime;
                }
            }
            const qualityInfo = video.getVideoPlaybackQuality?.();
            setStats([
                `Resolusi: ${video.videoWidth}×${video.videoHeight}${quality ? ` (${quality})` : ''}`,
                `Bitrate: ${lvl?.bitrate ? `${(lvl.bitrate / 1000).toFixed(0)} kbps` : '-'}`,
                `Buffer: ${bufferAhead.toFixed(1)} detik · di belakang live ${fmt(behind)}`,
                `Frame hilang: ${qualityInfo ? `${qualityInfo.droppedVideoFrames}/${qualityInfo.totalVideoFrames}` : '-'}`,
                `Kecepatan: ${video.playbackRate}× · Jalur: ${route}`,
            ]);
        };
        update();
        const timer = window.setInterval(update, 1000);
        return () => window.clearInterval(timer);
    }, [statsOpen, behind, quality, route]);

    const onTimeUpdate = () => {
        const video = videoRef.current;
        if (!video || video.seekable.length === 0) return;
        const start = video.seekable.start(0);
        const end = video.seekable.end(video.seekable.length - 1);
        if (pendingBehind.current !== null && end - start > pendingBehind.current) {
            video.currentTime = end - pendingBehind.current;
            pendingBehind.current = null;
            return;
        }
        if (end > start) {
            if (!scrubbing.current) {
                setScrubPct(Math.min(1, Math.max(0, (video.currentTime - start) / (end - start))));
            }
            setBehind(Math.max(0, end - video.currentTime));
            let bufferedEnd = video.currentTime;
            for (let i = 0; i < video.buffered.length; i += 1) {
                if (video.buffered.start(i) <= video.currentTime) {
                    bufferedEnd = Math.max(bufferedEnd, video.buffered.end(i));
                }
            }
            setBufferedPct(Math.min(1, Math.max(0, (bufferedEnd - start) / (end - start))));
        }
    };

    const scrubTo = (clientX: number, el: HTMLElement) => {
        const video = videoRef.current;
        if (!video || video.seekable.length === 0) return;
        const rect = el.getBoundingClientRect();
        const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const start = video.seekable.start(0);
        const end = video.seekable.end(video.seekable.length - 1);
        video.currentTime = start + pct * (end - start);
        setScrubPct(pct);
        setScrubHover({ pct, behind: Math.max(0, end - video.currentTime) });
    };

    const snapshot = async () => {
        const video = videoRef.current;
        if (!video || video.videoWidth === 0) return;
        try {
            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            canvas.getContext('2d')?.drawImage(video, 0, 0);
            const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
            const link = document.createElement('a');
            link.download = `cctvid-${camera.id}-${stamp}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
            showToast('Gambar tersimpan');
        } catch {
            showToast('Gambar tidak bisa ditangkap dari jalur ini');
        }
        setSettingsOpen(false);
    };

    const shareMoment = async () => {
        const url = new URL(window.location.href);
        if (behind > 8) url.searchParams.set('t', String(Math.round(behind)));
        else url.searchParams.delete('t');
        const text =
            behind > 8
                ? `${camera.nama} (${fmt(behind)} di belakang siaran langsung)`
                : `${camera.nama} — siaran langsung CCTVID`;
        try {
            if (navigator.share) {
                await navigator.share({ title: camera.nama, text, url: url.toString() });
            } else if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(url.toString());
                showToast('Tautan momen disalin');
            } else {
                const area = document.createElement('textarea');
                area.value = url.toString();
                document.body.appendChild(area);
                area.select();
                document.execCommand('copy');
                area.remove();
                showToast('Tautan momen disalin');
            }
        } catch {
            /* dibatalkan pengguna */
        }
        setSettingsOpen(false);
    };

    const pickLevel = (idx: number) => {
        setLevel(idx);
        if (hlsRef.current) hlsRef.current.currentLevel = idx;
        showToast(idx === -1 ? 'Kualitas otomatis' : `Kualitas ${levels.find((l) => l.idx === idx)?.height ?? ''}p`);
    };

    const VolumeIcon = effectiveMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
    const atLive = behind < 8;
    const isHd = Number.parseInt(quality, 10) >= 720;
    const uiVisible = showControls || paused || settingsOpen || mini;

    return (
        <div ref={holderRef} className="yt-player-holder">
            <div
                ref={wrapRef}
                className={`yt-player${uiVisible ? '' : ' hide-ui'}${mini ? ' mini' : ''}${miniDragging ? ' mini-dragging' : ''}`}
                style={
                    mini && miniPos
                        ? { left: miniPos.x, top: miniPos.y, right: 'auto', bottom: 'auto' }
                        : ambientColor && !mini && !fullscreen
                          ? { boxShadow: `0 18px 70px -12px ${ambientColor}` }
                          : undefined
                }
                onPointerDown={onMiniPointerDown}
                onPointerMove={onMiniPointerMove}
                onPointerUp={endMiniDrag}
                onPointerCancel={endMiniDrag}
                onMouseMove={pokeControls}
                onMouseLeave={() => !paused && !settingsOpen && setShowControls(false)}
                tabIndex={0}
                role="region"
                aria-label={`Pemutar ${camera.nama}. Tekan K untuk putar atau jeda, F layar penuh.`}
            >
                <video
                    ref={videoRef}
                    muted={effectiveMuted}
                    onVolumeChange={onVolumeChange}
                    playsInline
                    autoPlay
                    poster={`/thumbs/${camera.id}.jpg`}
                    onClick={onVideoClick}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={endPointer}
                    onPointerCancel={endPointer}
                    onPointerLeave={endPointer}
                    onTouchStart={onTouchStart}
                    onTouchMove={onTouchMove}
                    onTouchEnd={onTouchEnd}
                    onPlaying={() => {
                        setState('playing');
                        setPaused(false);
                        pausedRef.current = false;
                    }}
                    onPause={() => {
                        setPaused(true);
                        pausedRef.current = true;
                    }}
                    onPlay={() => {
                        setPaused(false);
                        pausedRef.current = false;
                    }}
                    onTimeUpdate={onTimeUpdate}
                    onWaiting={() => setState((s) => (s === 'playing' ? s : 'loading'))}
                    style={{ filter: `brightness(${brightness})`, objectFit: fit }}
                />
                {(camera.streamType === 'radio' || camera.streamType === 'audio' || camera.streamType === 'mp3') && (
                    <div className="yt-radio-overlay" aria-hidden>
                        <Radio size={56} />
                        <div className={`yt-radio-wave${paused || state !== 'playing' ? ' paused' : ''}`}>
                            {Array.from({ length: 28 }).map((_, i) => (
                                <span key={i} style={{ animationDelay: `${(i % 9) * 0.09}s`, animationDuration: `${0.7 + (i % 5) * 0.13}s` }} />
                            ))}
                        </div>
                        <div>{camera.nama}</div>
                        <div className="yt-radio-sub">{camera.wilayah} · Radio live</div>
                    </div>
                )}
                <div className="yt-player-top">
                    <div className="yt-player-title">{camera.nama}</div>
                    <div className="yt-player-subtitle">{camera.wilayah} · Langsung</div>
                </div>
                {state === 'loading' && <PlayerSkeleton />}
                {state === 'loading' && (
                    <div className="yt-player-overlay">
                        <div className="spinner" />
                        <div style={{ fontSize: 13 }}>{route === 'direct' ? 'Memuat…' : 'Mencoba jalur lain…'}</div>
                    </div>
                )}
                {state === 'error' && (
                    <div className="yt-player-overlay error">
                        <VideoOff size={36} color="var(--yt-muted)" />
                        <div style={{ fontSize: 14 }}>Kamera sedang tidak bisa diputar.</div>
                        <button className="yt-chip" onClick={() => setAttempt((a) => a + 1)}>
                            Coba lagi
                        </button>
                    </div>
                )}
                {paused && state !== 'error' && !mini && (
                    <button className="yt-center-btn" onClick={togglePlay} aria-label="Putar">
                        <Play size={34} fill="#fff" />
                    </button>
                )}
                {flash && !paused && (
                    <div className="yt-center-flash">
                        {flash === 'play' ? <Play size={34} fill="#fff" /> : <Pause size={34} fill="#fff" />}
                    </div>
                )}
                {seekFlash && (
                    <div key={seekFlash.key} className={`yt-seek-flash ${seekFlash.side}`}>
                        <span className="yt-seek-chevrons">
                            {seekFlash.side === 'left' ? (
                                <>
                                    <ChevronLeft size={22} />
                                    <ChevronLeft size={22} />
                                    <ChevronLeft size={22} />
                                </>
                            ) : (
                                <>
                                    <ChevronRight size={22} />
                                    <ChevronRight size={22} />
                                    <ChevronRight size={22} />
                                </>
                            )}
                        </span>
                        {seekFlash.secs} detik
                    </div>
                )}
                {holdRate && <div className="yt-hold-rate">2×</div>}
                {hud && <div className="yt-player-hud">{hud}</div>}
                {autoMuted && (camera.hasAudio || ambienceOn) && !mini && state === 'playing' && (
                    <button className="yt-unmute-pill" onClick={toggleMute}>
                        <VolumeX size={16} /> Ketuk untuk suara
                    </button>
                )}
                {toast && (
                    <div className="yt-player-toast" role="status">
                        {toast}
                    </div>
                )}
                {statsOpen && (
                    <div className="yt-stats-panel" role="status">
                        <button aria-label="Tutup statistik" onClick={() => setStatsOpen(false)}>
                            <X size={14} />
                        </button>
                        {stats.map((line) => (
                            <div key={line}>{line}</div>
                        ))}
                    </div>
                )}
                {mini && (
                    <>
                        <button className="yt-mini-btn expand" aria-label="Perbesar" onClick={expandMini}>
                            <Maximize size={17} />
                        </button>
                        <button className="yt-mini-btn close" aria-label="Tutup miniplayer" onClick={closeMini}>
                            <X size={18} />
                        </button>
                    </>
                )}
                <div className="yt-player-gradient" />
                {settingsOpen && (
                    <div className="yt-settings-menu" role="menu" aria-label="Pengaturan pemutar">
                        <div className="yt-settings-head">Kualitas{quality ? ` · sekarang ${quality}` : ''}</div>
                        <button onClick={() => pickLevel(-1)}>
                            <span style={{ width: 18 }}>{level === -1 && <Check size={16} />}</span> Otomatis
                        </button>
                        {levels.map((lvl) => (
                            <button key={lvl.idx} onClick={() => pickLevel(lvl.idx)}>
                                <span style={{ width: 18 }}>{level === lvl.idx && <Check size={16} />}</span>
                                {lvl.height}p{lvl.height >= 720 ? <span className="yt-hd-badge">HD</span> : null}
                            </button>
                        ))}
                        <div className="yt-settings-head">
                            <Gauge size={13} /> Kecepatan putar
                        </div>
                        <div className="yt-speed-row">
                            {SPEEDS.map((s) => (
                                <button key={s} className={speed === s ? 'active' : ''} onClick={() => changeSpeed(s)}>
                                    {s === 1 ? 'Normal' : `${s}×`}
                                </button>
                            ))}
                        </div>
                        <label>
                            <Sun size={18} /> Kecerahan
                            <input
                                aria-label="Kecerahan"
                                type="range"
                                min={0.5}
                                max={1.8}
                                step={0.05}
                                value={brightness}
                                onChange={(e) => applyBrightness(Number(e.target.value))}
                                style={{ flex: 1, accentColor: '#fff' }}
                            />
                        </label>
                        <button onClick={() => setAmbient(!ambient)}>
                            <Sparkles size={18} /> Mode ambient
                            <span className={`yt-toggle${ambient ? ' on' : ''}`} aria-hidden />
                        </button>
                        {!camera.hasAudio && (
                            <button onClick={() => { setAmbienceOn(!ambienceOn); showToast(ambienceOn ? 'Ambience buatan mati' : 'Ambience buatan nyala — bukan suara asli lokasi'); }}>
                                <Volume2 size={18} /> Suara ambience (buatan)
                                <span className={`yt-toggle${ambienceOn ? ' on' : ''}`} aria-hidden />
                            </button>
                        )}
                        <button onClick={() => setFit(fit === 'contain' ? 'cover' : 'contain')}>
                            <Maximize size={18} /> {fit === 'contain' ? 'Isi layar (potong tepi)' : 'Pas layar (utuh)'}
                        </button>
                        <button
                            onClick={() => {
                                setStatsOpen(!statsOpen);
                                setSettingsOpen(false);
                            }}
                        >
                            <Info size={18} /> Statistik pemutar
                        </button>
                        <button onClick={() => void snapshot()}>
                            <CameraIcon size={18} /> Tangkap gambar
                        </button>
                        <button onClick={() => void shareMoment()}>
                            <Share2 size={18} /> Bagikan momen ini
                        </button>
                        <button
                            onClick={() => {
                                seekBy(-30);
                                setSettingsOpen(false);
                            }}
                        >
                            <RotateCcw size={18} /> Putar ulang 30 detik
                        </button>
                        <div className="yt-settings-head yt-shortcut-hint">
                            <Keyboard size={13} /> K putar · J/L ±10 dtk · F penuh · T teater · I PiP · M bisu
                        </div>
                        <div className="yt-settings-head">
                            Jalur: {route === 'direct' ? 'langsung' : route === 'worker' ? 'Cloudflare' : 'Vercel'}
                            {quality ? ` · ${quality}` : ''}
                        </div>
                    </div>
                )}
                <div className="yt-player-controls">
                    <div
                        className="yt-scrub-wrap"
                        role="slider"
                        aria-label="Posisi siaran langsung"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(scrubPct * 100)}
                        aria-valuetext={atLive ? 'Siaran langsung' : `${fmt(behind)} di belakang siaran langsung`}
                        tabIndex={0}
                        onPointerDown={(e) => {
                            scrubbing.current = true;
                            e.currentTarget.setPointerCapture(e.pointerId);
                            scrubTo(e.clientX, e.currentTarget);
                        }}
                        onPointerMove={(e) => {
                            if (scrubbing.current) scrubTo(e.clientX, e.currentTarget);
                            else {
                                const rect = e.currentTarget.getBoundingClientRect();
                                const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                                const video = videoRef.current;
                                if (video && video.seekable.length > 0) {
                                    const start = video.seekable.start(0);
                                    const end = video.seekable.end(video.seekable.length - 1);
                                    setScrubHover({ pct, behind: Math.max(0, end - (start + pct * (end - start))) });
                                }
                            }
                        }}
                        onPointerUp={() => {
                            scrubbing.current = false;
                        }}
                        onPointerLeave={() => setScrubHover(null)}
                    >
                        {scrubHover && (
                            <div className="yt-scrub-tip" style={{ left: `${scrubHover.pct * 100}%` }}>
                                {scrubHover.behind < 8 ? 'Langsung' : `-${fmt(scrubHover.behind)}`}
                            </div>
                        )}
                        <div className="yt-scrub-track">
                            <div className="yt-scrub-buffered" style={{ width: `${bufferedPct * 100}%` }} />
                            <div className="yt-scrub-fill" style={{ width: `${scrubPct * 100}%` }} />
                            <div className="yt-scrub-knob" style={{ left: `${scrubPct * 100}%` }} />
                        </div>
                    </div>
                    <div className="yt-control-row">
                        <button
                            className="yt-ctrl-btn"
                            data-tip={paused ? 'Putar (k)' : 'Jeda (k)'}
                            aria-label="Putar/Jeda"
                            onClick={togglePlay}
                        >
                            {paused ? <Play size={24} fill="#fff" /> : <Pause size={24} fill="#fff" />}
                        </button>
                        <button
                            className="yt-ctrl-btn yt-replay-btn"
                            data-tip="Putar ulang 30 detik"
                            aria-label="Putar ulang 30 detik"
                            onClick={() => seekBy(-30)}
                        >
                            <RotateCcw size={21} />
                        </button>
                        <span
                            className="yt-volume"
                            onWheel={(e) => applyVolume((effectiveMuted ? 0 : volume) + (e.deltaY < 0 ? 0.05 : -0.05), true)}
                        >
                            <button
                                className="yt-ctrl-btn"
                                data-tip={effectiveMuted ? 'Bunyikan (m)' : 'Bisukan (m)'}
                                aria-label="Suara"
                                onClick={toggleMute}
                            >
                                <VolumeIcon size={24} />
                            </button>
                            <input
                                aria-label="Volume"
                                type="range"
                                min={0}
                                max={1}
                                step={0.05}
                                value={effectiveMuted ? 0 : volume}
                                onChange={(e) => applyVolume(Number(e.target.value))}
                            />
                        </span>
                        <span className="yt-time">{atLive ? 'Langsung' : `-${fmt(behind)}`}</span>
                        <button
                            className="yt-live-badge"
                            onClick={goLive}
                            data-tip="Ke siaran langsung"
                            style={{ border: 0, cursor: 'pointer', opacity: atLive ? 1 : 0.55, fontFamily: 'inherit' }}
                        >
                            LIVE
                        </button>
                        {speed !== 1 && (
                            <button
                                className="yt-speed-chip"
                                onClick={() => changeSpeed(1)}
                                data-tip="Kecepatan normal"
                            >
                                {speed}×
                            </button>
                        )}
                        <span className="yt-route">
                            {route === 'direct' ? 'DIRECT' : route === 'worker' ? 'CLOUDFLARE' : 'VERCEL'}
                            {quality ? ` · ${quality}` : ''}
                        </span>
                        <span style={{ flex: 1 }} />
                        <button
                            className="yt-ctrl-btn"
                            data-tip="Bagikan momen"
                            aria-label="Bagikan momen"
                            onClick={() => void shareMoment()}
                        >
                            <Share2 size={21} />
                        </button>
                        <button
                            className="yt-ctrl-btn"
                            data-tip="Pengaturan"
                            aria-label="Pengaturan"
                            data-settings-btn
                            onClick={() => {
                                setSettingsOpen(!settingsOpen);
                                pokeControls();
                            }}
                        >
                            <Settings size={22} />
                            {isHd && <span className="yt-settings-hd">HD</span>}
                        </button>
                        {pipSupported && (
                            <button
                                className="yt-ctrl-btn"
                                data-tip="Picture-in-Picture (i)"
                                aria-label="Picture-in-Picture"
                                onClick={() => void togglePip()}
                            >
                                <PictureInPicture2 size={22} />
                            </button>
                        )}
                        <button
                            className="yt-ctrl-btn yt-theater-btn"
                            data-tip={theater ? 'Tampilan bawaan (t)' : 'Mode teater (t)'}
                            aria-label="Mode teater"
                            onClick={onToggleTheater}
                        >
                            <RectangleHorizontal size={24} />
                        </button>
                        <button
                            className="yt-ctrl-btn"
                            data-tip="Layar penuh (f)"
                            aria-label="Layar penuh"
                            onClick={toggleFullscreen}
                        >
                            {fullscreen ? <Minimize size={22} /> : <Maximize size={22} />}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
