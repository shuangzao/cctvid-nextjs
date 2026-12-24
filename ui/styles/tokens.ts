/** Token desain CCTVID (satu sumber): spacing ala YouTube, radius, warna
 *  semantik. CSS global (app/globals.css) memakai variabel --yt-* yang sama;
 *  komponen Emotion memakai token ini agar tidak ada angka ajaib tersebar. */
export const spacing = { gutterDesktop: 24, gutterMobile: 16, chipGap: 8, gridColumnGap: 16, gridRowGap: 40, cardTextTop: 12 } as const;
export const radius = { chip: 8, thumb: 12, pill: 18, sheet: 16 } as const;
export const color = {
  live: '#ff0033', online: '#2ba640', offline: '#ff6b61',
  muted: 'var(--yt-muted)', text: 'var(--yt-text)', surface: 'var(--yt-surface-2)',
} as const;
/** Skala tipografi ala YouTube (Roboto 400/500/700 saja, tanpa 600
 *  sintetis): [ukuran, line-height, bobot]. CSS global memakai angka sama. */
export const typography = {
  pageTitle: [20, 28, 700],
  watchTitle: [20, 28, 700],
  watchTitleMobile: [18, 24, 700],
  cardTitle: [16, 22, 500],
  cardTitleMobile: [15, 20, 500],
  rowTitle: [14, 20, 500],
  body: [14, 20, 400],
  meta: [14, 20, 400],
  metaMobile: [12, 17, 400],
  chip: [14, 20, 500],
  navLabel: [10, 14, 400],
} as const;
export const fontSize = { title: 16, meta: 14, small: 12 } as const;
