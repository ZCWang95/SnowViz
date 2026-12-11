// PoleCast camera snow depth sites (NASA SnowEx20, Grand Mesa, CO).
// Points: data/polecast/grand_mesa_sites.geojson. Season series and image lists:
// data/polecast/grand_mesa_timeseries.json. Images and per-site pages are served by PoleCast.
// Clicking a site opens a right-side panel: step through the camera images with Prev / Next
// (or the arrow keys) and a marker follows on the full-season snow depth chart.
var POLECAST_ORIGIN = 'https://polecast-zhaochengs-projects-9e36da95.vercel.app';
var GRAND_MESA_BOUNDS = [[38.98, -108.25], [39.13, -107.85]];

var POLECAST = L.layerGroup();
POLECAST.name = 'polecast';   // key in active_layers, so a date change keeps it on
var polecast_bounds = null;
var polecast_series = null;    // { site: { series: [[t, obs, pred]], images: [{f, t, q, c, obs, pred}] } }
var polecast_state = null;     // { props, data, idx }

// While the camera panel is open, the map shows only our own PlanetScope daily scenes (below) over the
// grey hillshade: Planet's own basemaps (PS Bi-Weekly, global monthly) are taken off, because their
// dates don't match the camera image. The previous basemap and its legend come back on close.
var polecast_sat_on = true;
var polecast_saved_base = null;
var polecast_legend = null;

// PlanetScope daily scenes (3 m) for chosen sites and dates, processed by cloud-tile-service for a
// named AOI (data/planet_daily/<aoi>/<YYYYMMDD>/, TMS). data/polecast/ps_daily_matches.json maps each
// camera date to the scene date picked for it: same day if clear, else within +/-2 days, or null when
// there is no clear scene in that window.
var polecast_psd_info = null;
var polecast_psd = L.tileLayer('', { tms: true, minNativeZoom: 8, maxNativeZoom: 15, maxZoom: 22, zIndex: 6,
  attribution: 'PlanetScope &copy; <a href="https://www.planet.com/">Planet Labs PBC</a>' });
var polecast_psd_date = null;
fetch('data/polecast/ps_daily_matches.json')
  .then(function(r) { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(function(d) {
    polecast_psd_info = d;
    polecast_psd.options.bounds = L.latLngBounds(d.bounds);
  })
  .catch(function(e) { console.warn('PlanetScope daily matches not loaded', e); });

function polecast_psd_match(site, day) {
  var m = polecast_psd_info && polecast_psd_info.match[site];
  return m && (day in m) ? m[day] : undefined;   // undefined: not covered; null: no clear scene
}

function fmt_day(day) {
  var d = new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
}

function set_polecast_legend(text) {
  if (polecast_legend) map.removeControl(polecast_legend);
  polecast_legend = legends2(map, text, 'daily');
  polecast_legend.addTo(map);
}

// Take Planet's basemaps and their legends off and put the hillshade under the panel's imagery.
function polecast_basemap_on() {
  if (polecast_saved_base) return;
  var legends = [base_layer_legend, legend_ps, legend_ps_daily].filter(function(c) { return c && c._map; });
  polecast_saved_base = { base: map.hasLayer(base_layer), hill: map.hasLayer(hillshade_layer), legends: legends,
                          hillZ: hillshade_layer.options.zIndex };
  legends.forEach(function(c) { map.removeControl(c); });
  if (map.hasLayer(base_layer)) map.removeLayer(base_layer);
  if (!map.hasLayer(hillshade_layer)) hillshade_layer.addTo(map);
  // The hillshade can carry a higher zIndex than our scenes (it sat at 10, over the scenes at 6);
  // keep it underneath them, and under the roads.
  hillshade_layer.setZIndex(1);
}

function polecast_basemap_off() {
  var s = polecast_saved_base;
  if (!s) return;
  if (polecast_legend) { map.removeControl(polecast_legend); polecast_legend = null; }
  if (s.hillZ !== undefined) hillshade_layer.setZIndex(s.hillZ);
  if (!s.hill && map.hasLayer(hillshade_layer)) map.removeLayer(hillshade_layer);
  if (s.base && !map.hasLayer(base_layer)) base_layer.addTo(map);
  s.legends.forEach(function(c) { if (!c._map) c.addTo(map); });
  polecast_saved_base = null;
}

function update_polecast_sat(t) {
  var el = polecast_panel();
  var day = t.slice(0, 10);
  var m = polecast_state ? polecast_psd_match(polecast_state.props.site, day) : undefined;
  var when = el.querySelector('.pcp-sat-when');
  var off = m ? Math.round((new Date(m.date) - new Date(day)) / 86400000) : 0;
  var rel = off === 0 ? 'same day as camera' : 'camera ' + (off > 0 ? '+' : '') + off + ' day' + (Math.abs(off) > 1 ? 's' : '');
  if (m) {
    when.textContent = 'PlanetScope daily (3 m), ' + fmt_day(m.date) + ' · ' + rel
      + (m.cloud > 0.1 ? ' · some cloud' : '');
  } else if (m === null) {
    when.textContent = 'no clear PlanetScope scene within ±' + (polecast_psd_info.window_days || 2) + ' days of the camera';
  } else {
    when.textContent = 'no PlanetScope daily imagery processed for this site and date';
  }
  polecast_basemap_on();
  var show = polecast_sat_on && m;
  set_polecast_legend(show ? fmt_day(m.date) + '<br>' + rel : 'None for ' + fmt_day(day));
  if (!show) {
    if (map.hasLayer(polecast_psd)) map.removeLayer(polecast_psd);
    return;
  }
  if (m.date !== polecast_psd_date) {
    polecast_psd.setUrl(DATA_BASE_URL + '/planet_daily/' + polecast_psd_info.aoi + '/'
      + m.date.replace(/-/g, '') + '/{z}/{x}/{y}.png');
    polecast_psd_date = m.date;
  }
  if (!map.hasLayer(polecast_psd)) polecast_psd.addTo(map);
}

var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function pc_time(s) { return new Date(s.replace(' ', 'T')).getTime(); }
function pc_fmt_date(s) {
  var d = new Date(s.replace(' ', 'T'));
  return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear() + ' ' + s.slice(11, 16);
}
// Display in US customary units; the data stay in cm.
var CM_PER_IN = 2.54, FT_PER_M = 3.28084;
function cm_to_in(v) { return v / CM_PER_IN; }
function pc_in(v) { return v === null || v === undefined ? '--' : cm_to_in(+v).toFixed(1) + ' in'; }

// ---- Panel ---------------------------------------------------------------------------------------
function polecast_panel() {
  var el = document.getElementById('polecast-panel');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'polecast-panel';
  el.innerHTML = ''
    + '<div class="pcp-head"><div><div class="pcp-site"></div><div class="pcp-sub"></div></div>'
    + '<button type="button" class="pcp-close" aria-label="Close">×</button></div>'
    + '<div class="pcp-imgbox"><img class="pcp-img" alt="">'
    + '<span class="pcp-q"></span><span class="pcp-obs"></span><span class="pcp-pred"></span></div>'
    + '<div class="pcp-nav"><button type="button" class="pcp-prev">‹ Prev</button>'
    + '<div class="pcp-when"><div class="pcp-date"></div><div class="pcp-count"></div></div>'
    + '<button type="button" class="pcp-next">Next ›</button></div>'
    + '<label class="pcp-sat"><input type="checkbox" class="pcp-sat-toggle" checked> '
    + 'Satellite for this date: <b class="pcp-sat-when"></b></label>'
    + '<div class="pcp-chart-title">Snow depth, full season <span>click the chart to jump</span></div>'
    + '<svg class="pcp-chart" viewBox="0 0 340 170" preserveAspectRatio="none"></svg>'
    + '<div class="pcp-legend"><span class="pcp-l-obs"></span>Observed'
    + '<span class="pcp-l-pred"></span>SAM3<span class="pcp-l-mark"></span>Current image</div>'
    + '<div class="pcp-stats"></div>'
    + '<div class="pcp-basis"></div>'
    + '<div class="pcp-credit">Imagery and reference depths: NASA SnowEx20 via NSIDC '
    + '(<a href="https://doi.org/10.5067/P3D1QRH7O8X5" target="_blank" rel="noopener">imagery</a>, '
    + '<a href="https://doi.org/10.5067/14EU7OLF051V" target="_blank" rel="noopener">depths</a>). '
    + 'Not endorsed by NASA.</div>';
  document.body.appendChild(el);
  L.DomEvent.disableClickPropagation(el);
  L.DomEvent.disableScrollPropagation(el);
  el.querySelector('.pcp-close').addEventListener('click', close_polecast_panel);
  el.querySelector('.pcp-prev').addEventListener('click', function() { polecast_step(-1); });
  el.querySelector('.pcp-next').addEventListener('click', function() { polecast_step(1); });
  el.querySelector('.pcp-chart').addEventListener('click', polecast_chart_click);
  el.querySelector('.pcp-sat-toggle').addEventListener('change', function(e) {
    polecast_sat_on = e.target.checked;
    if (polecast_state) update_polecast_sat(polecast_state.data.images[polecast_state.idx].t);
  });
  return el;
}

function open_polecast_panel(props) {
  set_split_view(false);   // the panel puts its own imagery on the map
  var data = polecast_series && polecast_series[props.site];
  if (!data) return;
  var el = polecast_panel();
  // Start on the sample image (deep snow), so the first view shows the pole in use.
  var start = data.images.findIndex(function(i) { return props.sample_image.endsWith('/' + i.f); });
  polecast_state = { props: props, data: data, idx: start >= 0 ? start : 0 };
  el.querySelector('.pcp-site').textContent = props.site;
  el.querySelector('.pcp-sub').textContent = props.study_area + ', ' + props.state
    + (props.elevation_m ? ' · ' + Math.round(props.elevation_m * FT_PER_M).toLocaleString('en-US') + ' ft' : '')
    + (props.land_cover ? ' · ' + props.land_cover : '');
  el.querySelector('.pcp-stats').innerHTML = ''
    + '<div><b>' + props.n_images + '</b>Images</div>'
    + '<div><b>' + cm_to_in(props.mae_cm).toFixed(2) + ' in</b>MAE</div>'
    + '<div><b>' + props.r2.toFixed(4) + '</b>R²</div>';
  el.querySelector('.pcp-basis').textContent = props.metrics_basis
    ? 'MAE and R² over ' + props.n_eval + ' images: ' + props.metrics_basis + '.' : '';
  draw_polecast_chart();
  show_polecast_image();
  el.classList.add('open');
  // Keep the selected site in view, left of the panel and right of the layer panel.
  var latlng = L.latLng(props_latlng(props));
  map.panInside(latlng, { paddingTopLeft: [340, 40], paddingBottomRight: [el.offsetWidth + 40, 40] });
  POLECAST.eachLayer(function(m) {
    m.setStyle(m.feature.properties.site === props.site
      ? { radius: 11, fillColor: '#f59e0b' } : { radius: 8, fillColor: '#7c3aed' });
  });
}

function props_latlng(props) {
  var ll = null;
  POLECAST.eachLayer(function(m) { if (m.feature.properties.site === props.site) ll = m.getLatLng(); });
  return ll;
}

function close_polecast_panel() {
  var el = document.getElementById('polecast-panel');
  if (el) el.classList.remove('open');
  polecast_state = null;
  if (map.hasLayer(polecast_psd)) map.removeLayer(polecast_psd);
  polecast_basemap_off();
  POLECAST.eachLayer(function(m) { m.setStyle({ radius: 8, fillColor: '#7c3aed' }); });
}

function polecast_step(d) {
  if (!polecast_state) return;
  var n = polecast_state.data.images.length;
  polecast_state.idx = Math.max(0, Math.min(n - 1, polecast_state.idx + d));
  show_polecast_image();
}

function show_polecast_image() {
  var s = polecast_state, el = polecast_panel();
  var imgs = s.data.images, im = imgs[s.idx];
  var img = el.querySelector('.pcp-img');
  img.src = POLECAST_ORIGIN + '/images/snex20/' + s.props.site + '/' + im.f;
  img.alt = s.props.site + ' pole camera, ' + im.t;
  var q = el.querySelector('.pcp-q');
  q.textContent = (im.q === 'unknown' ? 'NOT RATED' : im.q.toUpperCase()) + (im.c && im.c !== 'normal' ? ': ' + im.c : '');
  q.className = 'pcp-q pcp-q-' + im.q;
  el.querySelector('.pcp-imgbox').className = 'pcp-imgbox pcp-b-' + im.q;
  el.querySelector('.pcp-obs').textContent = 'Observed: ' + pc_in(im.obs);
  el.querySelector('.pcp-pred').textContent = 'SAM3: ' + pc_in(im.pred);
  el.querySelector('.pcp-date').textContent = pc_fmt_date(im.t);
  el.querySelector('.pcp-count').textContent = (s.idx + 1) + ' / ' + imgs.length;
  el.querySelector('.pcp-prev').disabled = s.idx === 0;
  el.querySelector('.pcp-next').disabled = s.idx === imgs.length - 1;
  move_polecast_marker();
  update_polecast_sat(im.t);
  // Warm the cache for the neighbours, so stepping feels instant.
  [s.idx - 1, s.idx + 1].forEach(function(i) {
    if (i >= 0 && i < imgs.length) (new Image()).src = POLECAST_ORIGIN + '/images/snex20/' + s.props.site + '/' + imgs[i].f;
  });
}

// ---- Chart ---------------------------------------------------------------------------------------
var PC_CHART = { w: 340, h: 170, l: 32, r: 8, t: 8, b: 20 };

function polecast_scales() {
  var s = polecast_state, C = PC_CHART;
  var times = s.data.series.map(function(p) { return pc_time(p[0]); })
    .concat(s.data.images.map(function(i) { return pc_time(i.t); }));
  var t0 = Math.min.apply(null, times), t1 = Math.max.apply(null, times);
  var ymax = 0;   // inches
  s.data.series.forEach(function(p) { ymax = Math.max(ymax, cm_to_in(p[1] || 0), cm_to_in(p[2] || 0)); });
  ymax = Math.max(20, Math.ceil(ymax * 1.1 / 20) * 20);
  return {
    t0: t0, t1: t1, ymax: ymax,
    x: function(t) { return C.l + (t - t0) / (t1 - t0) * (C.w - C.l - C.r); },
    y: function(v) { return C.h - C.b - v / ymax * (C.h - C.t - C.b); },   // v in inches
    ycm: function(v) { return C.h - C.b - cm_to_in(v) / ymax * (C.h - C.t - C.b); },
    t: function(px) { return t0 + (px - C.l) / (C.w - C.l - C.r) * (t1 - t0); }
  };
}

function draw_polecast_chart() {
  var s = polecast_state, C = PC_CHART, sc = polecast_scales();
  var svg = polecast_panel().querySelector('.pcp-chart');
  var parts = [];
  // y grid and labels
  for (var v = 0; v <= sc.ymax; v += sc.ymax <= 40 ? 10 : 20) {
    parts.push('<line class="pcp-grid" x1="' + C.l + '" x2="' + (C.w - C.r) + '" y1="' + sc.y(v) + '" y2="' + sc.y(v) + '"/>');
    parts.push('<text class="pcp-axis" x="' + (C.l - 4) + '" y="' + (sc.y(v) + 3) + '" text-anchor="end">' + v + '</text>');
  }
  parts.push('<text class="pcp-axis" x="2" y="' + (C.t + 6) + '">in</text>');
  // month ticks (label every other month to keep it readable)
  var d = new Date(sc.t0); d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  for (var k = 0; d.getTime() <= sc.t1; k++, d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    var x = sc.x(d.getTime());
    parts.push('<line class="pcp-tick" x1="' + x + '" x2="' + x + '" y1="' + (C.h - C.b) + '" y2="' + (C.h - C.b + 3) + '"/>');
    if (k % 2 === 0) parts.push('<text class="pcp-axis" x="' + x + '" y="' + (C.h - 6) + '" text-anchor="middle">' + MONTHS[d.getMonth()] + '</text>');
  }
  function path(col) {
    return s.data.series.filter(function(p) { return p[col] !== null; })
      .map(function(p, i) { return (i ? 'L' : 'M') + sc.x(pc_time(p[0])).toFixed(1) + ' ' + sc.ycm(p[col]).toFixed(1); }).join('');
  }
  parts.push('<path class="pcp-line-obs" d="' + path(1) + '"/>');
  parts.push('<path class="pcp-line-pred" d="' + path(2) + '"/>');
  // small ticks where the 50 browsable images fall
  s.data.images.forEach(function(im) {
    var x = sc.x(pc_time(im.t));
    parts.push('<line class="pcp-imgtick" x1="' + x + '" x2="' + x + '" y1="' + (C.h - C.b - 4) + '" y2="' + (C.h - C.b) + '"/>');
  });
  parts.push('<line class="pcp-marker" x1="0" x2="0" y1="' + C.t + '" y2="' + (C.h - C.b) + '"/>');
  parts.push('<circle class="pcp-dot" r="4" cx="-10" cy="-10"/>');
  svg.innerHTML = parts.join('');
  polecast_state.scales = sc;
}

function move_polecast_marker() {
  var s = polecast_state, sc = s.scales, im = s.data.images[s.idx];
  var svg = polecast_panel().querySelector('.pcp-chart');
  var x = sc.x(pc_time(im.t));
  var m = svg.querySelector('.pcp-marker');
  m.setAttribute('x1', x); m.setAttribute('x2', x);
  var dot = svg.querySelector('.pcp-dot');
  var v = im.pred !== null ? im.pred : im.obs;
  if (v === null || v === undefined) {   // no depth for this image: show the marker line only
    dot.setAttribute('cx', -10); dot.setAttribute('cy', -10);
  } else {
    dot.setAttribute('cx', x); dot.setAttribute('cy', sc.ycm(v));
  }
}

function polecast_chart_click(e) {
  if (!polecast_state) return;
  var svg = e.currentTarget, r = svg.getBoundingClientRect();
  var px = (e.clientX - r.left) / r.width * PC_CHART.w;
  var t = polecast_state.scales.t(px), best = 0, bd = Infinity;
  polecast_state.data.images.forEach(function(im, i) {
    var dd = Math.abs(pc_time(im.t) - t);
    if (dd < bd) { bd = dd; best = i; }
  });
  polecast_state.idx = best;
  show_polecast_image();
}

document.addEventListener('keydown', function(e) {
  if (!polecast_state) return;
  var tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  if (e.key === 'ArrowLeft') { polecast_step(-1); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { polecast_step(1); e.preventDefault(); }
  else if (e.key === 'Escape') close_polecast_panel();
});

// ---- Layer ---------------------------------------------------------------------------------------
function load_polecast_sites() {
  fetch('data/polecast/grand_mesa_timeseries.json')
    .then(function(res) { if (!res.ok) throw new Error(res.status); return res.json(); })
    .then(function(d) { polecast_series = d; })
    .catch(function(e) { console.warn('PoleCast series not loaded', e); });

  fetch('data/polecast/grand_mesa_sites.geojson')
    .then(function(res) { if (!res.ok) throw new Error(res.status); return res.json(); })
    .then(function(gj) {
      var layer = L.geoJSON(gj, {
        pointToLayer: function(feature, latlng) {
          return L.circleMarker(latlng, {
            pane: 'points', radius: 8, color: '#fff', weight: 2,
            fillColor: '#7c3aed', fillOpacity: 0.95
          });
        },
        onEachFeature: function(feature, marker) {
          var p = feature.properties;
          marker.bindTooltip(p.site + ' · MAE ' + cm_to_in(p.mae_cm).toFixed(2) + ' in · click for images', { direction: 'top' });
          marker.on('click', function() { open_polecast_panel(p); });
        }
      });
      layer.eachLayer(function(m) { POLECAST.addLayer(m); });
      polecast_bounds = layer.getBounds();
    })
    .catch(function(e) { console.warn('PoleCast sites not loaded', e); });
}

function zoom_to_grand_mesa() {
  if (!map.hasLayer(POLECAST)) POLECAST.addTo(map);
  active_layers['polecast'] = true;   // added outside the layer control, so record it here
  map.flyToBounds(polecast_bounds || GRAND_MESA_BOUNDS, { padding: [60, 60], maxZoom: 12, duration: 1.2 });
}

// Closing the layer hides the panel too. This script runs before snowviz.js creates the map
// (until then the global `map` is the #map element), so wait for the Leaflet map.
function map_ready_polecast() {
  if (!(window.map instanceof L.Map)) return setTimeout(map_ready_polecast, 200);
  map.on('overlayremove', function(e) { if (e.layer === POLECAST) close_polecast_panel(); });
}

load_polecast_sites();
map_ready_polecast();
