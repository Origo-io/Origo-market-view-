import { esc, fmt, badge, describe, watch, COLORS } from './util.js';

let ec = null, stops = [];

export function render(root, { data }) {
  const eco = data.economic;
  const codes = Object.keys(eco.indicators || {});
  const cKeys = Object.keys(eco.countries || {});
  if (!codes.length || !cKeys.length) {
    root.innerHTML = '<h1>Global Economic Dashboard</h1><p class="empty">Data ekonomi tidak tersedia. Periksa <code>data/sample-economic.json</code>.</p>';
    return;
  }
  if (!window.echarts) {
    root.innerHTML = '<h1>Global Economic Dashboard</h1><p class="empty">Apache ECharts gagal dimuat dari CDN. Periksa koneksi lalu muat ulang.</p>';
    return;
  }

  const st = { code: codes[0], view: 'trend', sel: new Set(cKeys) };
  const color = k => COLORS[cKeys.indexOf(k) % COLORS.length];

  root.innerHTML = `
    <h1>Global Economic Dashboard</h1>
    <p class="lead">Bandingkan indikator ekonomi lintas negara. ${esc(eco.meta.label)}</p>
    <section class="panel">
      <div class="controls">
        <label>Indikator
          <select id="ind">${codes.map(c => `<option value="${esc(c)}">${esc(eco.indicators[c].name)}</option>`).join('')}</select>
        </label>
        <div class="seg" id="views" role="group" aria-label="Tampilan grafik">
          <button data-view="trend" aria-pressed="true">Tren</button>
          <button data-view="latest" aria-pressed="false">Tahun terakhir</button>
        </div>
      </div>
      <div class="chips" id="chips">${cKeys.map(k => `
        <label class="chip"><input type="checkbox" value="${esc(k)}" checked><i style="background:${color(k)}"></i>${esc(eco.countries[k].name)}</label>`).join('')}
      </div>
      <div id="chart" class="chart" role="img" aria-label="Grafik indikator ekonomi"></div>
      <p class="src" id="desc"></p>
    </section>
    <div class="cards" id="cards"></div>
    <section class="panel">
      <h2>Statistik deskriptif per negara</h2>
      <div class="tablewrap"><table id="stats"></table></div>
      <p class="src">Dihitung dari seluruh tahun pada data contoh. Rata-rata dan simpangan baku merangkum data historis, bukan prediksi.</p>
    </section>`;

  const $ = s => root.querySelector(s);
  const years = eco.years;

  function draw() {
    const ind = eco.indicators[st.code];
    const keys = cKeys.filter(k => st.sel.has(k));
    const last = years.length - 1;
    if (!ec) ec = echarts.init($('#chart'));

    const common = { tooltip: { trigger: 'axis' }, grid: { left: 48, right: 16, top: 40, bottom: 28 }, yAxis: { type: 'value', name: ind.unit, nameTextStyle: { align: 'left' } } };
    if (st.view === 'trend') {
      ec.setOption({
        ...common, legend: { top: 0 },
        xAxis: { type: 'category', data: years.map(String) },
        series: keys.map(k => ({ name: eco.countries[k].name, type: 'line', color: color(k), symbolSize: 6, data: ind.data[k] }))
      }, true);
    } else {
      ec.setOption({
        ...common, legend: { show: false },
        xAxis: { type: 'category', data: keys.map(k => eco.countries[k].name) },
        series: [{ type: 'bar', data: keys.map(k => ({ value: ind.data[k][last], itemStyle: { color: color(k) } })) }]
      }, true);
    }

    $('#desc').innerHTML = `${esc(ind.description)} Satuan: ${esc(ind.unit)}. Periode: ${years[0]}–${years[last]}. ` +
      `Status: ${[...new Set(keys.map(k => eco.countries[k].verification))].map(badge).join(' ')}`;

    $('#cards').innerHTML = keys.map(k => {
      const v = ind.data[k], now = v[last], prev = v[last - 1], diff = now - prev;
      return `<div class="card"><small>${esc(eco.countries[k].name)} (${years[last]})</small>
        <b>${fmt(now)}</b><span>${diff >= 0 ? '+' : ''}${fmt(diff)} vs ${years[last - 1]}</span></div>`;
    }).join('');

    $('#stats').innerHTML = `<thead><tr><th>Negara</th><th>Rata-rata</th><th>Median</th><th>Simp. baku</th><th>Min</th><th>Maks</th><th>Status</th></tr></thead><tbody>` +
      keys.map(k => {
        const d = describe(ind.data[k]);
        return `<tr><td>${esc(eco.countries[k].name)}</td><td>${fmt(d.mean)}</td><td>${fmt(d.median)}</td><td>${fmt(d.sd)}</td><td>${fmt(d.min)}</td><td>${fmt(d.max)}</td><td>${badge(eco.countries[k].verification)}</td></tr>`;
      }).join('') + '</tbody>';
  }

  $('#ind').addEventListener('change', e => { st.code = e.target.value; draw(); });
  $('#views').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    st.view = b.dataset.view;
    $('#views').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    draw();
  });
  $('#chips').addEventListener('change', e => {
    e.target.checked ? st.sel.add(e.target.value) : st.sel.delete(e.target.value);
    draw();
  });

  stops.push(watch($('#chart'), () => { if (ec) ec.resize(); }));
  draw();
}

export function destroy() {
  stops.forEach(fn => fn()); stops = [];
  if (ec) { ec.dispose(); ec = null; }
}
