'use client';
import { Cloud, CloudLightning, CloudRain, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { WeatherSkeleton } from './Skeletons';

interface WeatherData {
    wilayah: string;
    suhu: number;
    kelembapan: number;
    hujanMm: number;
    anginKmh: number;
    kondisi: string;
    peringatan: string | null;
    sumber: string;
}

export default function Weather({ wilayah }: { wilayah: string }) {
    const [weather, setWeather] = useState<WeatherData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;
        fetch(`/api/weather?wilayah=${encodeURIComponent(wilayah)}`)
            .then((r) => r.json())
            .then((data) => {
                if (alive && data.ok) setWeather(data.weather);
            })
            .catch(() => undefined)
            .finally(() => { if (alive) setLoading(false); });
        return () => { alive = false; };
    }, [wilayah]);

    if (!weather) return loading ? <WeatherSkeleton /> : null;
    const Icon = weather.kondisi.includes('petir')
        ? CloudLightning
        : weather.kondisi.includes('Hujan') || weather.kondisi.includes('Gerimis')
            ? CloudRain
            : weather.kondisi.includes('Cerah')
                ? Sun
                : Cloud;

    return (
        <div style={{
            display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap',
            marginTop: 8, fontSize: 14,
        }}>
            <Icon size={20} color="var(--yt-amber)" />
            <span>
                <strong>{Math.round(weather.suhu)}°C</strong> {weather.kondisi} di {weather.wilayah}
                <span style={{ color: 'var(--yt-muted)' }}>
                    {' '}· Hujan {weather.hujanMm} mm · Angin {Math.round(weather.anginKmh)} km/jam · Kelembapan {weather.kelembapan}%
                </span>
                {weather.peringatan && (
                    <span style={{ display: 'block', color: 'var(--yt-error)' }}>{weather.peringatan}</span>
                )}
            </span>
            <span style={{ fontSize: 11, color: 'var(--yt-muted)' }}>{weather.sumber}</span>
        </div>
    );
}
