export const COLORS = ['#0B6E6E', '#C2410C', '#1D4ED8', '#7C3AED', '#B45309', '#BE185D'];

export const STATUS_LABEL = {
  sample: 'Data contoh',
  unverified: 'Perlu verifikasi sumber',
  verified: 'Terverifikasi'
};

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

export const fmt = (n, d = 2) => Number.isFinite(n)
  ? n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d })
  : '–';

export function badge(status) {
  const cls = status === 'verified' || status === 'sample' ? '' : 'unverified';
  return `<span class="badge ${cls}">${esc(STATUS_LABEL[status] || status)}</span>`;
}

/** Statistik deskriptif dasar. */
export function describe(arr) {
  const v = arr.filter(Number.isFinite);
  const n = v.length;
  if (!n) return null;
  const s = [...v].sort((a, b) => a - b);
  const mean = v.reduce((p, c) => p + c, 0) / n;
  const median = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  const sd = n > 1 ? Math.sqrt(v.reduce((p, c) => p + (c - mean) ** 2, 0) / (n - 1)) : 0;
  return { n, mean, median, sd, min: s[0], max: s[n - 1] };
}

/** Pantau perubahan ukuran elemen; mengembalikan fungsi pembersih. */
export function watch(el, fn) {
  if (!window.ResizeObserver) {
    window.addEventListener('resize', fn);
    return () => window.removeEventListener('resize', fn);
  }
  const ro = new ResizeObserver(fn);
  ro.observe(el);
  return () => ro.disconnect();
}
