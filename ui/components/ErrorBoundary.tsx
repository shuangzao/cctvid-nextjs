'use client';
import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { failed: boolean };

export default class ErrorBoundary extends Component<Props, State> {
    state: State = { failed: false };

    static getDerivedStateFromError(): State {
        return { failed: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('CCTVID render error', error, info);
    }

    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--yt-bg)', color: 'var(--yt-text)', fontFamily: 'Roboto, Arial, sans-serif', padding: 24, textAlign: 'center' }}>
                <div>
                    <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Ada yang salah</h1>
                    <p style={{ color: 'var(--yt-muted)', margin: '0 0 20px' }}>Halaman gagal dimuat. Muat ulang untuk mengambil versi terbaru.</p>
                    <button type="button" onClick={() => window.location.reload()} style={{ border: 0, borderRadius: 999, padding: '10px 20px', background: 'var(--yt-text)', color: 'var(--yt-bg)', fontWeight: 600, cursor: 'pointer' }}>
                        Muat ulang
                    </button>
                </div>
            </main>
        );
    }
}
