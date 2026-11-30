import { esc } from './modules/util.js';

const DATA_PATHS = {
  economic: 'data/sample-economic.json',
  market: 'data/sample-market.json'
};

// Cadangan aman bila JSON gagal dimuat: UI tetap tampil dengan pesan kosong yang jelas.
const FALLBACK = {
  economic: { meta: { label: 'Data tidak tersedia', sources: [] }, years: [], countries: {}, indicators: {} },
  market: { meta: { label: 'Data tidak tersedia' }, instruments: [] }
};

const ROUTES = {
  dashboard: { title: 'Dashboard', load: () => import('./modules/dashboard.js') },
  charts: { title: 'Charts', load: () => import('./modules/charts.js') },
  assets: { title: 'Asset Explorer', load: () => import('./modules/asset-explorer.js') },
  learning: { title: 'Learning Center', load: () => import('./modules/learning.js') }
};

/* ---------- State global ringan ---------- */
export const state = { route: 'dashboard', data: { ...FALLBACK }, errors: [] };
const listeners = new Set();
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export function setState(patch) {
  Object.assign(state, patch);
  listeners.forEach(fn => fn(state));
}

/* ---------- Pemuat data ---------- */
async function loadJSON(key) {
  try {
    const res = await fetch(DATA_PATHS[key], { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } catch (err) {
    state.errors.push(`${DATA_PATHS[key]}: ${err.message}`);
    return FALLBACK[key];
  }
}

function renderStatus() {
  const el = document.getElementById('data-status');
  const { economic, market } = state.data;
  const sources = (economic.meta.sources || [])
    .map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a> (${esc(s.status === 'unverified' ? 'belum diverifikasi' : s.status)})</li>`)
    .join('');
  if (state.errors.length) {
    el.className = 'status error';
    el.innerHTML = `Sebagian data gagal dimuat (${esc(state.errors.join('; '))}). Jika membuka file langsung dari penyimpanan, jalankan lewat server lokal atau GitHub Pages.`;
    return;
  }
  el.className = 'status';
  el.innerHTML = `${esc(economic.meta.label)} · ${Object.keys(economic.indicators).length} indikator, ${market.instruments.length} instrumen.
    <details><summary>Daftar sumber acuan</summary><ul>${sources}</ul></details>`;
}

/* ---------- Router berbasis hash ---------- */
let current = null;

async function navigate() {
  const name = (location.hash.replace(/^#\/?/, '') || 'dashboard');
  const key = ROUTES[name] ? name : 'dashboard';
  const view = document.getElementById('view');

  if (current && typeof current.destroy === 'function') current.destroy();
  current = null;
  setState({ route: key });

  document.querySelectorAll('#nav a').forEach(a => {
    if (a.dataset.route === key) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.title = `${ROUTES[key].title} — ORIGO MARKET VIEW`;

  try {
    const mod = await ROUTES[key].load();
    if (state.route !== key) return;
    view.innerHTML = '';
    mod.render(view, { state, data: state.data });
    current = mod;
  } catch (err) {
    // Modul Tahap 2 belum ada → tampilkan placeholder, bukan error.
    view.innerHTML = `<h1>${esc(ROUTES[key].title)}</h1>
      <p class="placeholder">Modul ini belum tersedia di versi ini dan dijadwalkan pada tahap berikutnya.</p>`;
    console.info('Modul belum dimuat:', key, err.message);
  }
  view.focus({ preventScroll: true });
}

async function init() {
  const [economic, market] = await Promise.all([loadJSON('economic'), loadJSON('market')]);
  setState({ data: { economic, market } });
  renderStatus();
  window.addEventListener('hashchange', navigate);
  navigate();
}

init();
