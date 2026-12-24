import { getSupabase } from './supabase';

/**
 * Lapisan data sosial: komentar, reaksi, Tonton Nanti, riwayat.
 *
 * Dua mode:
 * - Login (Supabase terkonfigurasi + sesi GitHub): semua tersimpan di
 *   Supabase, tersinkron antarperangkat. localStorage tetap ditulis
 *   sebagai cermin agar mode lokal tidak kosong saat keluar.
 * - Tanpa env Supabase: mode lokal (localStorage saja).
 * - Supabase aktif tapi belum login: aksi sosial dijaga guard login
 *   ala YouTube (UI menawarkan masuk), bukan data lokal palsu yang
 *   hilang tertimpa hitungan server.
 *
 * Semua fungsi remote mengembalikan null/false saat gagal (jaringan,
 * RLS, belum login) dan tidak pernah melempar, supaya UI bisa jatuh
 * balik ke mode lokal dengan anggun.
 */

export type ReactionKind = 'like' | 'dislike';

export interface CameraComment {
    id: string;
    cameraId: string;
    userId: string;
    username: string | null;
    displayName: string | null;
    avatarUrl: string | null;
    body: string;
    createdAt: number; // epoch detik
}

export interface ReactionSummary {
    likes: number;
    dislikes: number;
    mine: ReactionKind | null;
}

const SAVED_KEY = 'cctvid-watch-later';
const HISTORY_KEY = 'cctvid-history';

// ------------------------------------------------------------------
// Lokal (mode tanpa login, juga cermin mode login)
// ------------------------------------------------------------------

function readJson<T>(key: string, fallback: T): T {
    try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
}

function writeJson(key: string, value: unknown): void {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Mode privat / storage penuh: abaikan.
    }
}

export function localSavedIds(): string[] {
    const list = readJson<unknown>(SAVED_KEY, []);
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
}

export function setLocalSaved(cameraId: string, saved: boolean): void {
    const list = localSavedIds().filter((id) => id !== cameraId);
    writeJson(SAVED_KEY, saved ? [cameraId, ...list] : list);
}

export function mirrorSavedIds(ids: string[]): void {
    writeJson(SAVED_KEY, ids);
}

export interface LocalHistoryEntry {
    id: string;
    wilayah?: string;
    kategori?: string;
    at: number;
}

export function localHistory(): LocalHistoryEntry[] {
    const list = readJson<unknown>(HISTORY_KEY, []);
    return Array.isArray(list)
        ? list.filter((h): h is LocalHistoryEntry =>
            typeof h === 'object' && h !== null && typeof (h as LocalHistoryEntry).id === 'string')
        : [];
}

export function recordLocalHistory(entry: Omit<LocalHistoryEntry, 'at'>): void {
    const rest = localHistory().filter((h) => h.id !== entry.id);
    writeJson(HISTORY_KEY, [{ ...entry, at: Date.now() }, ...rest].slice(0, 100));
}

// ------------------------------------------------------------------
// Profil
// ------------------------------------------------------------------

export interface ProfileInfo {
    id: string;
    username: string | null;
    displayName: string | null;
    avatarUrl: string | null;
}

/** Buat/segarkan baris profiles milik pengguna yang sedang login. */
export async function ensureProfile(profile: ProfileInfo): Promise<boolean> {
    const supabase = getSupabase();
    if (!supabase) return false;
    const { error } = await supabase.from('profiles').upsert(
        {
            id: profile.id,
            username: profile.username,
            display_name: profile.displayName,
            avatar_url: profile.avatarUrl,
        },
        { onConflict: 'id' },
    );
    if (error) console.warn('[cctvid] gagal menyinkronkan profil:', error.message);
    return !error;
}

// ------------------------------------------------------------------
// Komentar (baca publik, tulis/hapus hanya pemilik — dijaga RLS)
// ------------------------------------------------------------------

interface CommentRow {
    id: string;
    camera_id: string;
    user_id: string;
    body: string;
    created_at: string;
    profiles: { username: string | null; display_name: string | null; avatar_url: string | null } | null;
}

function toComment(row: CommentRow): CameraComment {
    return {
        id: row.id,
        cameraId: row.camera_id,
        userId: row.user_id,
        username: row.profiles?.username ?? null,
        displayName: row.profiles?.display_name ?? null,
        avatarUrl: row.profiles?.avatar_url ?? null,
        body: row.body,
        createdAt: Math.floor(new Date(row.created_at).getTime() / 1000),
    };
}

export async function fetchComments(cameraId: string, limit = 100): Promise<CameraComment[] | null> {
    const supabase = getSupabase();
    if (!supabase) return null;
    // Dua query terpisah, BUKAN embed PostgREST `profiles(...)`: embed
    // butuh relasi FK comments→profiles di schema cache PostgREST dan
    // live terbukti menolaknya (PGRST200, HTTP 400) walau tabelnya ada,
    // sehingga komentar selalu "gagal dimuat". Query biasa + gabung di
    // client jalan apa pun keadaan FK/cache-nya.
    const { data, error } = await supabase
        .from('comments')
        .select('id, camera_id, user_id, body, created_at')
        .eq('camera_id', cameraId)
        .order('created_at', { ascending: false })
        .limit(limit);
    if (error) {
        console.warn('[cctvid] gagal memuat komentar:', error.message);
        return null;
    }
    const rows = data as unknown as Omit<CommentRow, 'profiles'>[];
    if (rows.length === 0) return [];
    const authorIds = [...new Set(rows.map((row) => row.user_id))];
    const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .in('id', authorIds);
    if (profileError) {
        // Profil gagal bukan alasan menyembunyikan komentarnya.
        console.warn('[cctvid] gagal memuat profil penulis komentar:', profileError.message);
    }
    const profilesById = new Map(
        ((profileData ?? []) as { id: string; username: string | null; display_name: string | null; avatar_url: string | null }[])
            .map((profile) => [profile.id, profile]),
    );
    return rows.map((row) => {
        const profile = profilesById.get(row.user_id);
        return toComment({
            ...row,
            profiles: profile
                ? { username: profile.username, display_name: profile.display_name, avatar_url: profile.avatar_url }
                : null,
        });
    });
}

export async function postComment(
    cameraId: string,
    body: string,
    author: ProfileInfo,
): Promise<CameraComment | null> {
    const supabase = getSupabase();
    const text = body.trim().slice(0, 2000);
    if (!supabase || !text) return null;
    // Baris profiles harus ada (foreign key komentar → profiles).
    await ensureProfile(author);
    const { data, error } = await supabase
        .from('comments')
        .insert({ camera_id: cameraId, user_id: author.id, body: text })
        .select('id, camera_id, user_id, body, created_at')
        .single();
    if (error || !data) {
        console.warn('[cctvid] gagal mengirim komentar:', error?.message);
        return null;
    }
    const row = data as Omit<CommentRow, 'profiles'>;
    return toComment({
        ...row,
        profiles: {
            username: author.username,
            display_name: author.displayName,
            avatar_url: author.avatarUrl,
        },
    });
}

export async function deleteComment(commentId: string): Promise<boolean> {
    const supabase = getSupabase();
    if (!supabase) return false;
    const { error } = await supabase.from('comments').delete().eq('id', commentId);
    if (error) console.warn('[cctvid] gagal menghapus komentar:', error.message);
    return !error;
}

// ------------------------------------------------------------------
// Reaksi like/dislike (baca publik, tulis hanya pemilik)
// ------------------------------------------------------------------

export async function fetchReactionSummary(
    cameraId: string,
    userId: string | null,
): Promise<ReactionSummary | null> {
    const supabase = getSupabase();
    if (!supabase) return null;
    const count = (kind: ReactionKind) =>
        supabase
            .from('reactions')
            .select('user_id', { count: 'exact', head: true })
            .eq('camera_id', cameraId)
            .eq('reaction', kind);
    const [likes, dislikes, mine] = await Promise.all([
        count('like'),
        count('dislike'),
        userId
            ? supabase
                .from('reactions')
                .select('reaction')
                .eq('camera_id', cameraId)
                .eq('user_id', userId)
                .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
    ]);
    if (likes.error || dislikes.error || mine.error) {
        console.warn('[cctvid] gagal memuat reaksi:', (likes.error ?? dislikes.error ?? mine.error)?.message);
        return null;
    }
    const myKind = (mine.data as { reaction: ReactionKind } | null)?.reaction ?? null;
    return { likes: likes.count ?? 0, dislikes: dislikes.count ?? 0, mine: myKind };
}

/** kind null = batalkan reaksi. */
export async function setRemoteReaction(
    cameraId: string,
    user: ProfileInfo,
    kind: ReactionKind | null,
): Promise<boolean> {
    const supabase = getSupabase();
    if (!supabase) return false;
    // Baris profiles harus ada dulu (FK reactions → profiles); login
    // baru bisa menekan suka sebelum sinkron profil selesai.
    await ensureProfile(user);
    // Kolom live bernama `reaction` (bukan `kind`): skema yang benar-
    // benar terpasang di Supabase adalah id/user_id/camera_id/
    // reaction/created_at — memakai `kind` membuat like/dislike
    // selalu gagal 400 walau tombolnya terlihat bekerja.
    // Update-dulu-baru-insert, bukan upsert onConflict: tidak
    // mengandaikan unique(user_id, camera_id) ada di tabel live.
    if (!kind) {
        const { error } = await supabase
            .from('reactions')
            .delete()
            .eq('user_id', user.id)
            .eq('camera_id', cameraId);
        if (error) console.warn('[cctvid] gagal menghapus reaksi:', error.message);
        return !error;
    }
    const updated = await supabase
        .from('reactions')
        .update({ reaction: kind })
        .eq('user_id', user.id)
        .eq('camera_id', cameraId)
        .select('id');
    if (updated.error) {
        console.warn('[cctvid] gagal mengubah reaksi:', updated.error.message);
        return false;
    }
    if (updated.data && updated.data.length > 0) return true;
    const { error } = await supabase
        .from('reactions')
        .insert({ user_id: user.id, camera_id: cameraId, reaction: kind });
    if (error) console.warn('[cctvid] gagal menyimpan reaksi:', error.message);
    return !error;
}

// ------------------------------------------------------------------
// Tonton Nanti + riwayat (privat, hanya pemilik)
// ------------------------------------------------------------------

export async function fetchSavedIds(userId: string): Promise<string[] | null> {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase
        .from('saved_cameras')
        .select('camera_id')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(200);
    if (error) {
        console.warn('[cctvid] gagal memuat Tonton Nanti:', error.message);
        return null;
    }
    return (data as { camera_id: string }[]).map((row) => row.camera_id);
}

export async function fetchIsSaved(cameraId: string, userId: string): Promise<boolean | null> {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase
        .from('saved_cameras')
        .select('camera_id')
        .eq('user_id', userId)
        .eq('camera_id', cameraId)
        .maybeSingle();
    if (error) return null;
    return Boolean(data);
}

export async function setRemoteSaved(
    cameraId: string,
    user: ProfileInfo,
    saved: boolean,
): Promise<boolean> {
    const supabase = getSupabase();
    if (!supabase) return false;
    await ensureProfile(user);
    const userId = user.id;
    const { error } = saved
        ? await supabase
            .from('saved_cameras')
            .upsert({ user_id: userId, camera_id: cameraId }, { onConflict: 'user_id,camera_id', ignoreDuplicates: true })
        : await supabase
            .from('saved_cameras')
            .delete()
            .eq('user_id', userId)
            .eq('camera_id', cameraId);
    if (error) console.warn('[cctvid] gagal menyimpan Tonton Nanti:', error.message);
    return !error;
}

export async function fetchHistoryIds(userId: string, limit = 60): Promise<string[] | null> {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase
        .from('watch_history')
        .select('camera_id')
        .eq('user_id', userId)
        .order('watched_at', { ascending: false })
        .limit(limit);
    if (error) {
        console.warn('[cctvid] gagal memuat riwayat:', error.message);
        return null;
    }
    return (data as { camera_id: string }[]).map((row) => row.camera_id);
}

export async function recordRemoteHistory(cameraId: string, user: ProfileInfo): Promise<boolean> {
    const supabase = getSupabase();
    if (!supabase) return false;
    await ensureProfile(user);
    const userId = user.id;
    const { error } = await supabase
        .from('watch_history')
        .upsert(
            { user_id: userId, camera_id: cameraId, watched_at: new Date().toISOString() },
            { onConflict: 'user_id,camera_id' },
        );
    if (error) console.warn('[cctvid] gagal menyimpan riwayat:', error.message);
    return !error;
}

/**
 * Sekali per akun per perangkat: unggah Tonton Nanti + riwayat lokal
 * yang sudah ada sebelum login, supaya tidak hilang saat pindah ke
 * mode akun. Penanda di localStorage mencegah data lama yang sudah
 * dihapus di perangkat lain hidup lagi pada login berikutnya.
 */
export async function syncLocalToAccount(userId: string): Promise<void> {
    const supabase = getSupabase();
    if (!supabase) return;
    const marker = `cctvid-synced-${userId}`;
    try {
        if (localStorage.getItem(marker)) return;
    } catch {
        return;
    }
    const saved = localSavedIds().slice(0, 200);
    const history = localHistory().slice(0, 100);
    let ok = true;
    if (saved.length > 0) {
        const { error } = await supabase
            .from('saved_cameras')
            .upsert(
                saved.map((camera_id) => ({ user_id: userId, camera_id })),
                { onConflict: 'user_id,camera_id', ignoreDuplicates: true },
            );
        ok = ok && !error;
    }
    if (history.length > 0) {
        const { error } = await supabase
            .from('watch_history')
            .upsert(
                history.map((h) => ({
                    user_id: userId,
                    camera_id: h.id,
                    watched_at: new Date(h.at || Date.now()).toISOString(),
                })),
                { onConflict: 'user_id,camera_id', ignoreDuplicates: true },
            );
        ok = ok && !error;
    }
    if (ok) {
        try {
            localStorage.setItem(marker, '1');
        } catch {
            // Abaikan: sinkron ulang tidak merusak (upsert abaikan duplikat).
        }
    }
}
