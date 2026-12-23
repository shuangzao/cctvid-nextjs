'use client';
import { CameraRow } from '../components/CameraCard';
import { useStatusMap } from '../components/status';
import AppLayout from '../layouts/AppLayout';
import type { Camera } from '../lib/types';

interface Props { query: string; cameras: Camera[]; totalCameras: number }

export default function Search({ query, cameras, totalCameras }: Props) {
    const statusMap = useStatusMap();
    return (
        <AppLayout totalCameras={totalCameras}>
            <div className="search-results">
                <div className="watch-rail-chips no-scrollbar" style={{ paddingBottom: 16 }}>
                    <span className="yt-chip active">Semua</span>
                    <span className="yt-chip">Live</span>
                    <span className="yt-chip">Ada suara</span>
                    <span className="yt-chip">Tol</span>
                </div>
                {cameras.length === 0 ? (
                    <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--yt-muted)' }}>
                        <div style={{ fontSize: 18, color: 'var(--yt-text)', marginBottom: 8 }}>
                            Tidak ada hasil untuk “{query}”
                        </div>
                        Coba kata kunci lain, misalnya nama wilayah atau ruas tol.
                    </div>
                ) : (
                    <div className="search-list">
                        {cameras.map((camera) => (
                            <CameraRow key={camera.id} camera={camera} statusMap={statusMap} />
                        ))}
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
