'use client';
import { keyframes } from '@emotion/react';
import styled from '@emotion/styled';

const shimmer = keyframes`
    from { background-position: 200% 0; }
    to { background-position: -200% 0; }
`;
export const Skel = styled.div<{ h?: number; w?: string; radius?: number }>`
    height: ${(p) => (p.h === 999 ? '100%' : `${p.h ?? 16}px`)};
    width: ${(p) => p.w ?? '100%'};
    border-radius: ${(p) => p.radius ?? 8}px;
    background: linear-gradient(100deg, var(--yt-surface-2) 40%, var(--yt-hover) 50%, var(--yt-surface-2) 60%);
    background-size: 200% 100%;
    animation: ${shimmer} 1.4s infinite linear;
    @media (prefers-reduced-motion: reduce) { animation: none; }
`;

const Grid = styled.div`
    display: grid; gap: 28px 16px; padding: 16px;
    grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
`;
const Card = styled.div`
    display: grid; gap: 10px;
    .row { display: flex; gap: 10px; align-items: flex-start; }
`;

/** Skeleton kartu video ala YouTube (tanpa layout shift). */
export function VideoGridSkeleton({ count = 8 }: { count?: number }) {
    return (
        <Grid aria-busy="true" aria-label="Memuat video">
            {Array.from({ length: count }).map((_, i) => (
                <Card key={i}>
                    <div style={{ aspectRatio: '16/9' }}><Skel h={999} radius={12} /></div>
                    <div className="row">
                        <Skel h={36} w="36px" radius={18} />
                        <div style={{ flex: 1, display: 'grid', gap: 6 }}>
                            <Skel h={15} w="92%" />
                            <Skel h={13} w="58%" />
                        </div>
                    </div>
                </Card>
            ))}
        </Grid>
    );
}

export function CommentSkeleton({ count = 3 }: { count?: number }) {
    return (
        <div aria-busy="true" aria-label="Memuat komentar" style={{ display: 'grid', gap: 16, padding: '8px 0' }}>
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} style={{ display: 'flex', gap: 12 }}>
                    <Skel h={32} w="32px" radius={16} />
                    <div style={{ flex: 1, display: 'grid', gap: 6 }}>
                        <Skel h={12} w="34%" />
                        <Skel h={14} w="88%" />
                        <Skel h={14} w="62%" />
                    </div>
                </div>
            ))}
        </div>
    );
}

const Bar = styled.div`
    position: fixed; top: 0; left: 0; height: 3px; z-index: 200; background: var(--yt-red);
    transition: width .25s ease, opacity .3s ease;
`;

/** Progress bar navigasi halaman ala YouTube. */
export function NavProgress({ active }: { active: boolean }) {
    return <Bar style={{ width: active ? '78%' : '100%', opacity: active ? 1 : 0 }} aria-hidden="true" />;
}
