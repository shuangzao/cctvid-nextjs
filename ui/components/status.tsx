'use client';
import { Badge } from '@astryxdesign/core/Badge';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { useEffect, useState } from 'react';
import type { Camera, CameraStatus, StatusEntry } from '../lib/types';

let cache: Record<string, StatusEntry> | null = null;
let cacheAt = 0;

export function useStatusMap(): Record<string, StatusEntry> {
    const [map, setMap] = useState<Record<string, StatusEntry>>(cache ?? {});
    useEffect(() => {
        let alive = true;
        const load = async () => {
            if (cache && Date.now() - cacheAt < 5 * 60 * 1000) {
                setMap(cache);
                return;
            }
            try {
                const res = await fetch('/status.json');
                const data = await res.json();
                if (data && data.cameras) {
                    cache = data.cameras;
                    cacheAt = Date.now();
                    if (alive && cache) setMap(cache);
                }
            } catch { /* status belum tersedia */ }
        };
        void load();
        const timer = setInterval(load, 5 * 60 * 1000);
        return () => { alive = false; clearInterval(timer); };
    }, []);
    return map;
}

export function statusOf(camera: Camera, map: Record<string, StatusEntry>): CameraStatus {
    const entry = map[camera.url];
    if (!entry || entry.online === null || !entry.checked_at) return 'unknown';
    const checkedMs = typeof entry.checked_at === 'number' ? entry.checked_at : new Date(entry.checked_at).getTime();
    const age = Date.now() - checkedMs;
    if (age > 45 * 60 * 1000) return 'stale';
    return entry.online ? 'online' : 'offline';
}

export function StatusBadge({ status }: { status: CameraStatus }) {
    const config = {
        online: { label: 'Online', variant: 'success' as const, badge: 'success' as const },
        offline: { label: 'Offline', variant: 'error' as const, badge: 'error' as const },
        unknown: { label: 'Belum dicek', variant: 'neutral' as const, badge: 'neutral' as const },
        stale: { label: 'Data lama', variant: 'warning' as const, badge: 'warning' as const },
    }[status];
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <StatusDot variant={config.variant} label={config.label} isPulsing={status === 'online'} />
            <Badge variant={config.badge} label={config.label} />
        </span>
    );
}
