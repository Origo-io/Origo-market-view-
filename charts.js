import { esc, fmt, badge, describe, watch, COLORS } from './util.js';

let lc = null, ec = null, stops = [], offClick = null;

const monthKey = (start, i) => {
  const [y, m] = start.split('-').map(Number);
  const t = y * 12 + (m - 1) + i;
  return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}-01`;
};
const toBars = ins => ins.bars.map((b, i) => ({
  time: monthKey(ins.start, i), open: b[0], high: b[1], low: b[2], close: b[3]
}));

export function render(root, { data }) {
  const list = data.market.instruments || [];
  if (!list.length) {
    root.innerHTML = '<h1>Charts</h1><p class="empty">Data pasar tidak tersedia. Periksa <code>data/sample-market.json</code>.</p>';
    return;
  }
  if (!window.LightweightCharts || !window.echarts) {
    root.innerHTML = '<h1>Charts</h1><p class="empty">Library grafik gagal dimuat dari CDN. Periksa koneksi internet lalu muat ulang.</p>';
    return;
  }

  const st = { id: list[0].id, type: 'candle', range: 12, cmp: new Set(list.map(i => i.id)) };
  const byId = id => list.find(i => i.id === id);

  root.innerHTML = `
    <h1>Visualization Center</h1>
    <p class="lead">Jelajahi histori harga dan bandingkan beberapa instrumen. ${esc(data.market.meta.label)}</p>
    <section class="panel">
      <div class="controls">
        <label>Instrumen
          <select id="ins">${list.map(i => `<option value="${esc(i.id)}">${esc(i.name)} — ${esc(i.category)}</option>`).join('')}</select>
        </label>
        <div class="seg" role="group" aria-label="Jenis grafik" id="types">
          <button data-type="candle" aria-pressed="true">Candlestick</button>
          <button data-type="line" aria-pressed="false">Garis</button>
          <button data-type="area" aria-pressed="false">Area</button>
        </div>
        <div class="seg" role="group" aria-label="Rentang waktu" id="ranges">
          <button data-range="3" aria-pressed="false">3B</button>
          <button data-range="6" aria-pressed="false">6B</button>
          <button data-range="12" aria-pressed="true">12B</button>
        </div>
      </div>
      <div id="main" class="chart" role="img" aria-label="Grafik harga historis"></div>
      <p class="src" id="meta"></p>
    </section>
    <section class="panel">
      <h2>Statistik deskriptif</h2>
      <div class="tablewrap"><table id="stats"></table></div>
      <p class="src">Statistik dihitung dari data pada rentang terpilih. Bersifat deskriptif dan tidak memprediksi pergerakan harga.</p>
    </section>
    <section class="panel">
      <h2>Perbandingan kinerja (basis 100)</h2>
      <div class="chips" id="cmpChips">${list.map((i, k) => `
        <label class="chip"><input type="checkbox" value="${esc(i.id)}" checked><i style="background:${COLORS[k % COLORS.length]}"></i>${esc(i.symbol)}</label>`).join('')}
      </div>
      <div id="cmp" class="chart short" role="img" aria-label="Grafik perbandingan ternormalisasi"></div>
      <p class="src">Setiap seri dinormalisasi ke 100 pada awal rentang agar instrumen berbeda satuan dapat dibandingkan secara visual.</p>
    </section>`;

  const $ = s => root.querySelector(s);
  const slice = ins => toBars(ins).slice(-st.range);

  function drawMain() {
    const ins = byId(st.id), bars = slice(ins), el = $('#main');
    if (lc) { lc.remove(); lc = null; }
    lc = LightweightCharts.createChart(el, {
      width: el.clientWidth, height: el.clientHeight,
      layout: { background: { color: '#ffffff' }, textColor: '#172B3A' },
      grid: { vertLines: { color: '#eef2f1' }, horzLines: { color: '#eef2f1' } },
      rightPriceScale: { borderColor: '#d3dcd9' }, timeScale: { borderColor: '#d3dcd9' }
    });
    let s;
    if (st.type === 'candle') {
      s = lc.addCandlestickSeries({ upColor: '#0B6E6E', downColor: '#C2410C', borderVisible: false, wickUpColor: '#0B6E6E', wickDownColor: '#C2410C' });
      s.setData(bars);
    } else if (st.type === 'area') {
      s = lc.addAreaSeries({ lineColor: '#0B6E6E', topColor: 'rgba(11,110,110,.35)', bottomColor: 'rgba(11,110,110,.02)' });
      s.setData(bars.map(b => ({ time: b.time, value: b.close })));
    } else {
      s = lc.addLineSeries({ color: '#0B6E6E', lineWidth: 2 });
      s.setData(bars.map(b => ({ time: b.time, value: b.close })));
    }
    lc.timeScale().fitContent();
    $('#meta').innerHTML = `${badge(ins.status)} ${esc(ins.symbol)} · ${esc(ins.category)} · satuan ${esc(ins.currency)} · bar bulanan. ${esc(ins.source_note || '')}`;

    const closes = bars.map(b => b.close);
    const rets = closes.slice(1).map((c, i) => (c / closes[i] - 1) * 100);
    const d = describe(closes), r = describe(rets);
    const row = (label, v, dg = 2) => `<tr><td>${label}</td><td>${fmt(v, dg)}</td></tr>`;
    $('#stats').innerHTML = d ? `<tbody>
      ${row('Jumlah observasi', d.n, 0)}${row('Rata-rata penutupan', d.mean)}${row('Median', d.median)}
      ${row('Simpangan baku', d.sd)}${row('Minimum', d.min)}${row('Maksimum', d.max)}
      ${row('Perubahan periode (%)', (closes[closes.length - 1] / closes[0] - 1) * 100)}
      ${r ? row('Rata-rata return bulanan (%)', r.mean) + row('Volatilitas bulanan (simpangan baku %)', r.sd) : ''}
    </tbody>` : '<tbody><tr><td>Data tidak cukup</td></tr></tbody>';
  }

  function drawCompare() {
    const el = $('#cmp');
    if (!ec) ec = echarts.init(el);
    const ids = list.filter(i => st.cmp.has(i.id));
    const series = ids.map(ins => {
      const bars = slice(ins), base = bars[0].close;
      return {
        name: ins.symbol, type: 'line', showSymbol: false, smooth: false,
        color: COLORS[list.indexOf(ins) % COLORS.length],
        data: bars.map(b => +(b.close / base * 100).toFixed(2))
      };
    });
    const xs = ids.length ? slice(ids[0]).map(b => b.time.slice(0, 7)) : [];
    ec.setOption({
      tooltip: { trigger: 'axis' }, legend: { top: 0 },
      grid: { left: 44, right: 16, top: 36, bottom: 56 },
      xAxis: { type: 'category', data: xs },
      yAxis: { type: 'value', scale: true },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8 }],
      series
    }, true);
  }

  function redraw() { drawMain(); drawCompare(); }

  $('#ins').addEventListener('change', e => { st.id = e.target.value; drawMain(); });
  $('#types').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    st.type = b.dataset.type;
    $('#types').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    drawMain();
  });
  $('#ranges').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    st.range = +b.dataset.range;
    $('#ranges').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    redraw();
  });
  $('#cmpChips').addEventListener('change', e => {
    e.target.checked ? st.cmp.add(e.target.value) : st.cmp.delete(e.target.value);
    drawCompare();
  });

  stops.push(watch($('#main'), () => { if (lc) lc.applyOptions({ width: $('#main').clientWidth }); }));
  stops.push(watch($('#cmp'), () => { if (ec) ec.resize(); }));
  redraw();
}

export function destroy() {
  stops.forEach(fn => fn()); stops = [];
  if (lc) { lc.remove(); lc = null; }
  if (ec) { ec.dispose(); ec = null; }
  if (offClick) offClick();
}
