'use client';
import { X } from 'lucide-react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { useEffect, type PointerEvent, type ReactNode } from 'react';

/**
 * Sheet bawah konsisten ala sheet komentar: drag handle, header satu baris,
 * isi scroll, footer opsional.
 * Nempel bottom: 0 menutup bottom nav ala YouTube — jangan digantung
 * 56px di atas nav: tinggi nav asli lebih pendek dari 56px sehingga
 * tersisa celah abu-abu antara sheet dan nav (laporan HP 2026-12-23).
 * Safe-area gesture-nav ditangani padding-bottom .yt-sheet di CSS.
 *
 * Gerak (laporan HP 2026-12-24 "sheet mobile gerak"): drag HANYA dari
 * handle + header. Sebelumnya drag terpasang di seluruh sheet, jadi
 * scroll isi (filter/dekatmu yang panjang) ikut menyeret sheet naik-
 * turun dan bertabrakan dengan scroll native — sheet terasa gerak-
 * gerak/jitter dan tombol susah diketuk. Isi sekarang scroll murni
 * (touch-action: pan-y di CSS), sheet diam; menyeret handle/header
 * ke bawah >90px atau flick cepat menutup, selain itu snap balik.
 * Scroll halaman di belakang dikunci selama sheet terbuka supaya
 * latar tidak ikut bergerak.
 */
export default function Sheet({
    open, title, onClose, children, footer,
}: {
    open: boolean;
    title: string;
    onClose: () => void;
    children: ReactNode;
    footer?: ReactNode;
}) {
    const dragControls = useDragControls();

    // Kunci scroll latar selama sheet terbuka; pulihkan persis seperti semula.
    useEffect(() => {
        if (!open) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener('keydown', onKey);
        };
    }, [open, onClose]);

    const startDrag = (e: PointerEvent) => {
        // Tombol tutup (dan kontrol lain di header) bukan pegangan drag.
        if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
        dragControls.start(e);
    };

    return (
        <AnimatePresence>
            {open && (
                <>
                    <motion.div
                        className="yt-sheet-backdrop"
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        onClick={onClose}
                    />
                    <motion.div
                        className="yt-sheet"
                        role="dialog" aria-modal="true" aria-label={title}
                        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                        transition={{ type: 'spring', damping: 32, stiffness: 340 }}
                        drag="y"
                        dragListener={false}
                        dragControls={dragControls}
                        dragConstraints={{ top: 0, bottom: 0 }}
                        dragElastic={{ top: 0, bottom: 0.6 }}
                        dragMomentum={false}
                        onDragEnd={(_, info) => {
                            if (info.offset.y > 90 || info.velocity.y > 500) onClose();
                        }}
                    >
                        <div
                            className="yt-sheet-drag-zone"
                            onPointerDown={startDrag}
                        >
                            <div className="yt-sheet-handle" aria-hidden="true" />
                            <div className="yt-sheet-head">
                                <strong>{title}</strong>
                                <button type="button" className="yt-icon-btn" aria-label="Tutup" onClick={onClose}>
                                    <X size={20} />
                                </button>
                            </div>
                        </div>
                        <div className="yt-sheet-body">{children}</div>
                        {footer && <div className="yt-sheet-footer">{footer}</div>}
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
