/** Status kamera: snapshot hasil generate thumbnail (frame berhasil diambil
 *  = online saat snapshot). Tanpa server VPS; diperbarui tiap regenerasi
 *  thumbnail. Kamera tanpa snapshot = status tidak diketahui. */
import snapshot from "@/data/status-snapshot.json";

export type StatusMap = Record<string, { online: boolean | null; checked_at: number | null; latency_ms: number | null }>;

export async function fetchStatusMap(): Promise<StatusMap> {
  return (snapshot as { cameras?: StatusMap }).cameras ?? {};
}
