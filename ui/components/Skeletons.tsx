'use client';
import { keyframes } from '@emotion/react';
import styled from '@emotion/styled';
import type { ReactNode } from 'react';

const shimmer = keyframes`
    from { background-position: 200% 0; }
    to { background-position: -200% 0; }
`;

export const Skel = styled.div<{ h?: number; w?: string; radius?: number }>`
    height: ${(p) => (p.h === 999 ? '100%' : `${p.h ?? 16}px`)};
    width: ${(p) => p.w ?? '100%'};
    flex-shrink: 0;
    border-radius: ${(p) => p.radius ?? 8}px;
    background: linear-gradient(100deg, var(--yt-surface-2) 40%, var(--yt-hover) 50%, var(--yt-surface-2) 60%);
    background-size: 200% 100%;
    animation: ${shimmer} 1.4s infinite linear;
    @media (prefers-reduced-motion: reduce) { animation: none; }
`;

const Grid = styled.div`
    /* Sama persis dengan .video-grid agar tidak ada layout shift. */
    display: grid; gap: 40px 16px;
    grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
    @media (max-width: 760px) { gap: 16px; }
`;

const Card = styled.div`
    display: grid; gap: 12px; min-width: 0;
    .thumb { aspect-ratio: 16 / 9; }
    .row {
        display: flex; gap: 12px; align-items: flex-start;
        padding: 0 12px; box-sizing: border-box;
    }
    @media (max-width: 760px) {
        .thumb > div { border-radius: 0 !important; }
        .row { padding: 0 var(--yt-gutter); }
    }
`;

const Row = styled.div`
    display: flex; align-items: flex-start; gap: 8px; min-width: 0;
    .thumb { width: var(--thumb-w, 168px); aspect-ratio: 16 / 9; flex-shrink: 0; }
    .text { flex: 1; min-width: 0; display: grid; gap: 7px; padding-top: 1px; }
    @media (max-width: 760px) {
        flex-direction: column; gap: 0;
        .thumb { width: 100%; }
        .thumb > div { border-radius: 0 !important; }
        .text { width: 100%; padding: 10px var(--yt-gutter) 0; box-sizing: border-box; }
    }
`;

const Shell = styled.div`
    min-height: 100dvh; display: flex; flex-direction: column;
    background: var(--yt-bg); color: var(--yt-text);
    .head {
        height: 56px; flex-shrink: 0; display: flex; align-items: center;
        gap: 16px; padding: 0 16px; box-sizing: border-box;
    }
    .logo { display: flex; align-items: center; gap: 6px; }
    .search { flex: 1; max-width: 640px; margin: 0 auto; }
    .body { flex: 1; display: flex; min-width: 0; }
    .guide {
        width: 72px; flex-shrink: 0; padding: 4px; box-sizing: border-box;
        display: flex; flex-direction: column; gap: 18px; align-items: center;
    }
    .guide-item { display: grid; justify-items: center; gap: 6px; padding-top: 10px; }
    .content { flex: 1; min-width: 0; }
    .bottom {
        display: none; height: calc(48px + env(safe-area-inset-bottom));
        padding-bottom: env(safe-area-inset-bottom); box-sizing: border-box;
        border-top: 1px solid var(--yt-border);
    }
    .bottom-item { flex: 1; display: grid; justify-items: center; align-content: center; gap: 4px; }
    @media (max-width: 760px) {
        .search, .guide { display: none; }
        .bottom { display: flex; }
    }
`;

function lines(widths: string[], height = 14) {
    return widths.map((width, i) => <Skel key={i} h={height} w={width} radius={4} />);
}

/** Skeleton kartu video ala YouTube (tanpa layout shift). */
export function VideoGridSkeleton({ count = 8 }: { count?: number }) {
    return (
        <Grid aria-busy="true" aria-label="Memuat kamera">
            {Array.from({ length: count }).map((_, i) => (
                <Card key={i}>
                    <div className="thumb"><Skel h={999} radius={12} /></div>
                    <div className="row">
                        <Skel h={36} w="36px" radius={18} />
                        <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 7 }}>
                            {lines(['92%', '58%', '44%'])}
                        </div>
                    </div>
                </Card>
            ))}
        </Grid>
    );
}

/** Skeleton baris kamera untuk rail Watch dan hasil pencarian. */
export function CameraListSkeleton({ count = 6, wide = false }: { count?: number; wide?: boolean }) {
    return (
        <div aria-busy="true" aria-label="Memuat daftar kamera" style={{ display: 'grid', gap: 16 }}>
            {Array.from({ length: count }).map((_, i) => (
                <Row key={i}>
                    <div className="thumb" style={{ '--thumb-w': wide ? '360px' : '168px' } as React.CSSProperties}>
                        <Skel h={999} radius={8} />
                    </div>
                    <div className="text">{lines(['88%', '52%', '38%'])}</div>
                </Row>
            ))}
        </div>
    );
}

export function ChipRowSkeleton({ count = 7 }: { count?: number }) {
    const widths = [92, 104, 116, 132, 84, 150, 104, 96];
    return (
        <div aria-busy="true" aria-label="Memuat filter" style={{ display: 'flex', gap: 8, overflow: 'hidden' }}>
            {Array.from({ length: count }).map((_, i) => (
                <Skel key={i} h={32} w={`${widths[i % widths.length]}px`} radius={8} />
            ))}
        </div>
    );
}

export function FilterSummarySkeleton() {
    return (
        <div aria-busy="true" aria-label="Memuat hasil filter" style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 32 }}>
            <Skel h={16} w="132px" radius={4} />
            <Skel h={28} w="104px" radius={8} />
            <Skel h={28} w="84px" radius={8} />
        </div>
    );
}

export function SearchDropdownSkeleton({ count = 6 }: { count?: number }) {
    return (
        <div aria-busy="true" aria-label="Mencari kamera" style={{ display: 'grid', gap: 4, padding: '4px 0' }}>
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '7px 16px' }}>
                    <Skel h={18} w="18px" radius={9} />
                    <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 6 }}>
                        {lines([i % 2 ? '72%' : '88%', '42%'], 13)}
                    </div>
                </div>
            ))}
        </div>
    );
}

export function CommentSkeleton({ count = 3 }: { count?: number }) {
    return (
        <div aria-busy="true" aria-label="Memuat komentar" style={{ display: 'grid', gap: 20, padding: '8px 0' }}>
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} style={{ display: 'flex', gap: 12 }}>
                    <Skel h={36} w="36px" radius={18} />
                    <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 7 }}>
                        {lines(['34%', '88%', '62%'])}
                    </div>
                </div>
            ))}
        </div>
    );
}

export function AuthSkeleton() {
    return (
        <span role="status" aria-label="Memuat akun" style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, flexShrink: 0 }}>
            <Skel h={32} w="32px" radius={16} />
        </span>
    );
}

export function WeatherSkeleton() {
    return (
        <div aria-busy="true" aria-label="Memuat cuaca" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
            <Skel h={20} w="20px" radius={10} />
            <Skel h={16} w="min(420px, 78%)" radius={4} />
        </div>
    );
}

export function PlayerSkeleton() {
    return (
        <div aria-busy="true" aria-label="Memuat kamera" style={{ position: 'absolute', inset: 0 }}>
            <Skel h={999} radius={0} />
        </div>
    );
}

function PageShell({ children, label }: { children: ReactNode; label: string }) {
    return (
        <Shell aria-busy="true" aria-label={label}>
            <header className="head">
                <div className="logo">
                    <Skel h={21} w="30px" radius={6} />
                    <Skel h={18} w="82px" radius={4} />
                </div>
                <div className="search"><Skel h={40} radius={20} /></div>
                <Skel h={32} w="32px" radius={16} />
            </header>
            <div className="body">
                <nav className="guide" aria-hidden="true">
                    {Array.from({ length: 5 }).map((_, i) => (
                        <div className="guide-item" key={i}>
                            <Skel h={21} w="21px" radius={6} />
                            <Skel h={9} w="38px" radius={3} />
                        </div>
                    ))}
                </nav>
                <main className="content">{children}</main>
            </div>
            <nav className="bottom" aria-hidden="true">
                {Array.from({ length: 5 }).map((_, i) => (
                    <div className="bottom-item" key={i}>
                        <Skel h={21} w="21px" radius={6} />
                        <Skel h={9} w="38px" radius={3} />
                    </div>
                ))}
            </nav>
        </Shell>
    );
}

export function HomePageSkeleton() {
    return (
        <PageShell label="Memuat Beranda">
            <div style={{ padding: '12px var(--yt-gutter)' }}><ChipRowSkeleton /></div>
            <div style={{ padding: '2px var(--yt-gutter) 14px' }}><FilterSummarySkeleton /></div>
            <VideoGridSkeleton count={12} />
        </PageShell>
    );
}

export function WilayahGridSkeleton({ count = 18 }: { count?: number }) {
    return (
        <div className="explore-grid" aria-busy="true" aria-label="Memuat wilayah">
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} style={{ display: 'grid', justifyItems: 'center', gap: 9, padding: '4px 2px' }}>
                    <Skel h={56} w="56px" radius={28} />
                    <Skel h={15} w="82%" radius={4} />
                    <Skel h={13} w="64%" radius={4} />
                    <Skel h={13} w="72%" radius={4} />
                </div>
            ))}
        </div>
    );
}

export function ExplorePageSkeleton() {
    return (
        <PageShell label="Memuat Explore">
            <div style={{ padding: '16px var(--yt-gutter) 40px', boxSizing: 'border-box' }}>
                <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
                    <Skel h={28} w="128px" radius={5} />
                    <Skel h={16} w="min(360px, 82%)" radius={4} />
                </div>
                <Skel h={40} radius={20} />
                <div style={{ margin: '14px 0' }}><ChipRowSkeleton count={6} /></div>
                <WilayahGridSkeleton />
            </div>
        </PageShell>
    );
}

export function SearchPageSkeleton() {
    return (
        <PageShell label="Memuat hasil pencarian">
            <div style={{ padding: '16px 0 40px' }}>
                <div style={{ padding: '0 var(--yt-gutter) 12px' }}><ChipRowSkeleton count={6} /></div>
                <div style={{ padding: '0 var(--yt-gutter) 16px' }}>
                    <Skel h={16} w="220px" radius={4} />
                </div>
                <CameraListSkeleton count={8} wide />
            </div>
        </PageShell>
    );
}

export function WatchPageSkeleton() {
    return (
        <PageShell label="Memuat kamera">
            <div className="watch-grid">
                <div style={{ minWidth: 0 }}>
                    <div style={{ aspectRatio: '16 / 9' }}><Skel h={999} radius={0} /></div>
                    <div className="watch-body" style={{ display: 'grid', gap: 12, paddingTop: 12 }}>
                        {lines(['86%', '58%'], 20)}
                        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                            <Skel h={40} w="40px" radius={20} />
                            <div style={{ display: 'grid', gap: 6, flex: 1, maxWidth: 220 }}>{lines(['72%', '48%'], 13)}</div>
                            <Skel h={36} w="112px" radius={18} />
                            <Skel h={36} w="112px" radius={18} />
                        </div>
                        <Skel h={86} radius={12} />
                        <CommentSkeleton count={3} />
                    </div>
                </div>
                <aside className="watch-rail">
                    <div style={{ paddingBottom: 12 }}><ChipRowSkeleton count={4} /></div>
                    <CameraListSkeleton count={8} />
                </aside>
            </div>
        </PageShell>
    );
}

export function AndaPageSkeleton() {
    return (
        <PageShell label="Memuat halaman Anda">
            <div className="page-wrap">
                <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                    <Skel h={64} w="64px" radius={32} />
                    <div style={{ display: 'grid', gap: 8, flex: 1, maxWidth: 420 }}>
                        {lines(['42%', '88%'], 18)}
                    </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 24 }}>
                    <Skel h={32} w="92px" radius={8} />
                    <Skel h={32} w="104px" radius={8} />
                    <Skel h={32} w="104px" radius={8} />
                </div>
                <section style={{ marginTop: 32 }}>
                    <div style={{ padding: '0 var(--yt-gutter) 16px' }}>
                        <Skel h={20} w="168px" radius={5} />
                    </div>
                    <VideoGridSkeleton count={8} />
                </section>
            </div>
        </PageShell>
    );
}
