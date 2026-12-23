export interface Camera {
    id: string;
    videoId?: number;
    channelId?: number;
    ownerUserId?: number;
    viewCount?: number;
    likeCount?: number;
    dislikeCount?: number;
    commentCount?: number;
    wilayah: string;
    nama: string;
    url: string;
    sumber: string;
    kategori: string;
    streamType?: string;
    sesi: boolean;
    hasAudio?: boolean;
    cors: string;
    visibility?: string;
    status?: string;
    isLive?: boolean;
    createdAt?: number;
    thumbnailSource?: string;
    lat?: number | null;
    lng?: number | null;
    thumbnailUrl?: string;
    channelAvatarUrl?: string | null;
}

export interface CommentItem {
    id: number;
    room: string;
    parentId: number | null;
    name: string;
    avatarUrl?: string | null;
    body: string;
    likes: number;
    dislikes?: number;
    pinned?: boolean;
    editedAt?: number | null;
    mine: boolean;
    createdAt: number;
}

export interface Stats {
    onlineNow?: number;
    visitsToday?: number;
    visitorsToday?: number;
    totalVisits?: number;
    totalComments?: number;
    totalCameras?: number;
    daily?: { day: string; visits: number; visitors: number }[];
    popularCameras?: { id: string; nama: string; wilayah: string; views: number }[];
    popularWilayah?: { wilayah: string; views: number }[];
    commentedRooms?: { room: string; label: string; comments: number }[];
}

export type CameraStatus = 'online' | 'offline' | 'unknown' | 'stale';

export interface StatusEntry {
    online: boolean | null;
    checked_at: string | number | null;
    latency_ms: number | null;
    reason?: string;
}

// Situs jalan di HTTP IP (bukan secure context): crypto.randomUUID,
// crypto.subtle, dan navigator.clipboard tidak tersedia di sana.
// Helper ini tidak pernah bergantung pada API secure-context.
export function randomUuid(): string {
    const bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function storageGet(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function storageSet(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Mode privat / storage penuh: abaikan, id sesi tetap jalan.
    }
}

let guestIdCache: string | null = null;

export function guestId(): string {
    if (guestIdCache) return guestIdCache;
    let id = storageGet('cctv-guest-id');
    if (!id) {
        id = `g-${randomUuid()}`;
        storageSet('cctv-guest-id', id);
    }
    guestIdCache = id;
    return id;
}

export function guestName(): string {
    return storageGet('cctv-guest-name') ?? '';
}

export function saveGuestName(name: string): void {
    storageSet('cctv-guest-name', name);
}

// navigator.clipboard hanya ada di secure context; di HTTP pakai
// textarea + execCommand sebagai cadangan.
export async function copyText(text: string): Promise<boolean> {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Lanjut ke cadangan di bawah.
        }
    }
    try {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(area);
        return ok;
    } catch {
        return false;
    }
}

export function timeAgo(epoch: number): string {
    const seconds = Math.max(0, Math.floor(Date.now() / 1000) - epoch);
    if (seconds < 60) return 'baru saja';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} menit lalu`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} jam lalu`;
    return `${Math.floor(hours / 24)} hari lalu`;
}

/**
 * Header CSRF yang benar untuk Laravel Rust:
 * - Cookie `XSRF-TOKEN` berisi token TERENKRIPSI dan hanya valid dikirim
 *   balik sebagai header `X-XSRF-TOKEN` (server mendekripsinya).
 * - Header `X-CSRF-TOKEN` mengharapkan token polos (meta tag) DAN
 *   didahulukan server atas `X-XSRF-TOKEN`.
 * Mengirim nilai cookie sebagai `X-CSRF-TOKEN` = mismatch di hampir semua
 * POST (terutama HTTP tanpa bypass Sec-Fetch-Site). Jadi: cookie selalu
 * lewat `X-XSRF-TOKEN` saja; meta polos hanya cadangan bila cookie belum ada.
 */
export function csrfHeaders(): Record<string, string> {
    const cookie = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
    if (cookie) {
        try {
            return { 'X-XSRF-TOKEN': decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) };
        } catch {
            /* lanjut meta */
        }
    }
    const meta = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    return meta ? { 'X-CSRF-TOKEN': meta } : {};
}

export async function api(path: string, init: RequestInit = {}): Promise<Response> {
    const send = () =>
        fetch(path, {
            ...init,
            credentials: 'same-origin',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                ...csrfHeaders(),
                ...init.headers,
            },
        });
    const res = await send();
    const method = (init.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && res.status === 403 && res.headers.get('X-CSRF-Error')) {
        // Token basi (mis. sesi berputar saat login di tab lain): ambil cookie
        // segar lewat GET, lalu retry sekali dengan header baru.
        await fetch('/api/auth/me', { headers: { Accept: 'application/json' }, credentials: 'same-origin' }).catch(
            () => null,
        );
        return send();
    }
    return res;
}

export interface Channel {
    id: number;
    ownerUserId: number;
    name: string;
    handle: string;
    description: string | null;
    avatarUrl: string | null;
    bannerUrl: string | null;
    kind: string;
    wilayah: string | null;
    sumber: string | null;
    verified: boolean;
    videoCount: number;
    subscriberCount: number;
}

export interface AuthUser {
    id: number;
    name: string;
    email: string;
    role: string;
    avatarUrl?: string | null;
}
