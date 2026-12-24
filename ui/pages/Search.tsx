'use client';
import { useState, useTransition } from 'react';
import { CameraRow } from '../components/CameraCard';
import { CameraListSkeleton } from '../components/Skeletons';
import { useStatusMap } from '../components/status';
import AppLayout from '../layouts/AppLayout';
import type { Camera } from '../lib/types';

interface Props { query: string; cameras: Camera[]; totalCameras: number }

const FILTERS = [
    ['semua', 'Semua'],
    ['suara', 'Ada suara'],
    ['pemerintah', 'Pemerintah'],
    ['tol', 'Tol'],
    ['media', 'Media'],
    ['kampus', 'Kampus & Sekolah'],
] as const;

export default function Search({ query, cameras, totalCameras }: Props) {
    const statusMap = useStatusMap();
    const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('semua');
    const [filterPending, startFilterTransition] = useTransition();
    const shown = cameras.filter((camera) =>
        filter === 'semua'
        || (filter === 'suara' && camera.hasAudio)
        || camera.kategori === filter
        // Label "Kampus & Sekolah" mencakup dua nilai kategori di data.
        || (filter === 'kampus' && camera.kategori === 'sekolah'));
    return (
        <AppLayout totalCameras={totalCameras}>
            <div className="search-results">
                <div className="watch-rail-chips no-scrollbar" role="group" aria-label="Filter hasil pencarian">
                    {FILTERS.map(([key, label]) => (
                        <button key={key} type="button" onClick={() => startFilterTransition(() => setFilter(key))}
                            aria-pressed={filter === key}
                            className={`yt-chip${filter === key ? ' active' : ''}`}>{label}</button>
                    ))}
                </div>
                {filterPending ? (
                    <CameraListSkeleton count={8} wide />
                ) : shown.length === 0 ? (
                    <div className="empty-state">
                        <p>
                            <strong style={{ color: 'var(--yt-text)' }}>
                                Tidak ada hasil untuk “{query}”
                            </strong>
                            <br />
                            Coba kata kunci lain, misalnya nama wilayah atau ruas tol.
                        </p>
                    </div>
                ) : (
                    <>
                        <p className="explore-summary" aria-live="polite">
                            {shown.length.toLocaleString('id-ID')} hasil untuk “{query}”
                        </p>
                        <div className="search-list">
                            {shown.map((camera) => (
                                <CameraRow key={camera.id} camera={camera} statusMap={statusMap} />
                            ))}
                        </div>
                    </>
                )}
            </div>
        </AppLayout>
    );
}
