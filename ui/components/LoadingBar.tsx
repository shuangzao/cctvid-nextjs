'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/** Event untuk navigasi programatik (router.push) agar bar ikut jalan. */
export const NAV_START_EVENT = 'cctvid-nav-start';
export function startLoadingBar() {
    window.dispatchEvent(new Event(NAV_START_EVENT));
}

/**
 * Loading indicator bar ala YouTube: garis merah di paling atas.
 * Jalan saat klik tautan internal / tombol back-forward / router.push,
 * merayap sampai 90% selama halaman berikutnya dimuat, lalu penuh dan
 * memudar begitu URL (path + query) berubah. Terpasang di root layout
 * sehingga tidak ikut ter-unmount saat pindah halaman.
 */
export default function LoadingBar() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const url = `${pathname ?? ''}?${searchParams?.toString() ?? ''}`;
    const [width, setWidth] = useState(0);
    const [visible, setVisible] = useState(false);
    const activeRef = useRef(false);
    const timersRef = useRef<number[]>([]);
    const firstUrlRef = useRef(true);
    const startRef = useRef<() => void>(() => undefined);
    const finishRef = useRef<() => void>(() => undefined);


    useEffect(() => {
        const clearTimers = () => {
            timersRef.current.forEach((t) => window.clearInterval(t));
            timersRef.current = [];
        };
        const start = () => {
            if (activeRef.current) return;
            activeRef.current = true;
            clearTimers();
            setVisible(true);
            setWidth(12);
            // Merayap melambat mendekati 90%: terasa jalan, tidak pernah
            // mengklaim selesai sebelum halaman benar-benar berganti.
            const trickle = window.setInterval(() => {
                setWidth((w) => (w >= 90 ? w : w + Math.max(0.6, (90 - w) * 0.09)));
            }, 160);
            timersRef.current.push(trickle);
            // Pengaman: navigasi yang batal/gagal tidak boleh menggantung bar.
            const guard = window.setTimeout(() => finishRef.current(), 15000);
            timersRef.current.push(guard);
        };
        const finish = () => {
            if (!activeRef.current) return;
            activeRef.current = false;
            clearTimers();
            setWidth(100);
            const fade = window.setTimeout(() => {
                setVisible(false);
                setWidth(0);
            }, 280);
            timersRef.current.push(fade);
        };
        finishRef.current = finish;
        startRef.current = start;

        const onClick = (event: MouseEvent) => {
            if (event.defaultPrevented || event.button !== 0) return;
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
            if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
            const href = anchor.getAttribute('href') ?? '';
            if (!href.startsWith('/') || href.startsWith('//')) return;
            const next = new URL(href, window.location.href);
            if (next.pathname === window.location.pathname && next.search === window.location.search) return;
            start();
        };
        const onPopState = () => start();
        const onCustom = () => start();
        document.addEventListener('click', onClick, true);
        window.addEventListener('popstate', onPopState);
        window.addEventListener(NAV_START_EVENT, onCustom);
        return () => {
            document.removeEventListener('click', onClick, true);
            window.removeEventListener('popstate', onPopState);
            window.removeEventListener(NAV_START_EVENT, onCustom);
            clearTimers();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // URL berubah = halaman baru tampil: bar penuh lalu memudar.
    // Render pertama dilewati (bukan hasil navigasi).
    useEffect(() => {
        if (firstUrlRef.current) {
            firstUrlRef.current = false;
            return;
        }
        finishRef.current();
    }, [url]);

    return (
        <div
            role="progressbar"
            aria-label="Memuat halaman"
            aria-hidden={!visible}
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                height: 3,
                width: `${width}%`,
                background: 'var(--yt-red, #ff0033)',
                zIndex: 300,
                opacity: visible ? 1 : 0,
                transition: 'width .22s ease, opacity .28s ease',
                pointerEvents: 'none',
            }}
        />
    );
}
