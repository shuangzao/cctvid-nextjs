'use client';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * Sheet bawah konsisten ala sheet komentar: drag handle, header satu baris,
 * isi scroll, footer opsional. Dipakai Studio (menu Lainnya) dan sheet lain;
 * dialog Astryx di mobile juga dipaksa tampil sebagai sheet lewat CSS.
 * Nempel bottom: 0 menutup bottom nav ala YouTube — jangan digantung
 * 56px di atas nav: tinggi nav asli lebih pendek dari 56px sehingga
 * tersisa celah abu-abu antara sheet dan nav (laporan HP 2026-12-23).
 * Safe-area gesture-nav ditangani padding-bottom .yt-sheet di CSS.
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
                        drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
                        onDragEnd={(_, info) => { if (info.offset.y > 90) onClose(); }}
                    >
                        <div className="yt-sheet-handle" aria-hidden="true" />
                        <div className="yt-sheet-head">
                            <strong>{title}</strong>
                            <button type="button" className="yt-icon-btn" aria-label="Tutup" onClick={onClose}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="yt-sheet-body">{children}</div>
                        {footer && <div className="yt-sheet-footer">{footer}</div>}
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
