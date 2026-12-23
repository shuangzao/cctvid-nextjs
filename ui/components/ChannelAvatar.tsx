'use client';
import { useState } from 'react';

const COLORS = ['#c62828', '#1565c0', '#2e7d32', '#6a1b9a', '#bf360c', '#00838f', '#ad1457', '#4527a0', '#00695c', '#283593'];

export function channelColor(name: string): string {
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    return COLORS[hash % COLORS.length];
}

export function channelInitials(name: string): string {
    const clean = name.replace(/^(Kab\.|Kota|Tol)\s+/i, '').trim();
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    if (words.length === 1) return words[0].slice(0, 1).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
}

export default function ChannelAvatar({ name, size = 36, src, className }: { name: string; size?: number; src?: string | null; className?: string }) {
    const [broken, setBroken] = useState(false);
    if (src && !broken) {
        return (
            <img src={src} alt="" width={size} height={size} loading="lazy" onError={() => setBroken(true)} className={className}
                style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, background: 'var(--yt-surface-2)' }} />
        );
    }
    return (
        <span
            aria-hidden
            className={className}
            style={{
                width: size, height: size, borderRadius: '50%', flexShrink: 0,
                background: channelColor(name), color: '#fff',
                display: 'grid', placeItems: 'center',
                fontSize: Math.round(size * 0.42), fontWeight: 500, lineHeight: 1,
            }}
        >
            {channelInitials(name)}
        </span>
    );
}
