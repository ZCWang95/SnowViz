// Split view: compare two dates on one map. The left side of a draggable divider shows one date and
// the right side the other. The right date is the map's normal date (the one picked on the calendar),
// so turning split view off simply goes back to that single day.
//
// It covers the layers that depend on the date: PS Daily, Snow Cover and SWE. The right side is the
// normal layer and the left side is a second copy for the other date, each clipped at the divider.

var split = {
  on: false,
  left: null,        // 'YYYY-MM-DD' shown left of the divider
  right: null,       // date the map shows; kept up to date while split view is off too
  pos: null,         // divider position as a fraction of the map width
  layers: null       // L.layerGroup of the left side's tile layers
};
var SPLIT_PANEL_WIDTH = 343;   // the calendar/layer panel covers this much of the map's left edge

// ---- Dates ---------------------------------------------------------------------------------------
function split_sources(date) {
  var list = [];
  if (active_layers['PlanetScope'] == true) list = list.concat(ps_daily_sources[date] || []);
  if (active_layers['asu_snow'] == true) list = list.concat(asu_snow_sources[date] || []);
  return list;
}
function split_in_view(date) {
  var view = map.getBounds();
  return split_sources(date).some(function(src) { return !src.bounds || src.bounds.intersects(view); });
}
// Dates with imagery for the layers that are on, oldest first; only those in the current view if asked.
function split_dates(in_view) {
  var all = Object.assign({}, ps_daily_sources, asu_snow_sources);
  return Object.keys(all).sort().filter(function(d) {
    return split_sources(d).length > 0 && (!in_view || split_in_view(d));
  });
}
// The date to compare with: the closest earlier one that covers the same area, or else a later one.
function split_default_left(right) {
  var areas = split_sources(right).map(function(s) { return s.name; });
  var same = split_dates(false).filter(function(d) {
    return d !== right && split_sources(d).some(function(s) { return areas.indexOf(s.name) !== -1; });
  });
  var earlier = same.filter(function(d) { return d < right; });
  return earlier[earlier.length - 1] || same[0] || null;
}

// ---- Turning it on and off -----------------------------------------------------------------------
function set_split_view(on) {
  if (on === split.on) return;
  if (!on) {
    split.on = false;
    split_clear_layers();
    split_legend();
    split_update_ui();
    return;
  }
  var panel = document.getElementById('polecast-panel');
  if (panel && panel.classList.contains('open')) close_polecast_panel();

  // Split view needs dated imagery: show PS Daily unless it or Snow Cover is already on.
  if (active_layers['PlanetScope'] != true && active_layers['asu_snow'] != true) {
    Object.values(baseMaps[0].layers).forEach(function(l) { active_layers[l.name] = false; });
    active_layers['PlanetScope'] = true;
    init = true;   // PS Daily is set up here, so choosing it later must not jump to the latest date
  }
  var right = split_sources(split.right).length ? split.right
            : latest_date(split_dates(true)) || latest_date(split_dates(false));
  if (!right) { console.warn('Split view: no dates to show'); return; }
  split.on = true;
  split.right = right;
  split.left = split_default_left(right);
  if (split.pos === null) split.pos = (SPLIT_PANEL_WIDTH / map.getSize().x + 1) / 2;
  split_show_right(right);
  // Go to the scene if it is off screen, or too small to compare in a statewide view.
  if (!split_in_view(right) || map.getZoom() < 9) {
    if (active_layers['PlanetScope'] == true) show_ps_daily_area(right);
    else show_asu_snow_area(right);
  }
}

function split_show_right(date) {
  updateSnowLayers(date);   // calls split_date_changed
  $('#datepicker').datepicker('setDate', date);
}

// Called by updateSnowLayers whenever the map's date changes (it also removes every layer first).
function split_date_changed(date) {
  // Picking the date that is already on the left swaps the sides.
  if (split.on && date === split.left) split.left = split.right !== date ? split.right : split_default_left(date);
  split.right = date;
  if (split.on) split_refresh();
}

function split_set_left(date) {
  if (date === split.right) {
    split_show_right(split.left);
    return;
  }
  split.left = date;
  split_refresh();
}

// ---- Layers --------------------------------------------------------------------------------------
function split_clip_layer(layer, clip) {
  if (layer.eachLayer) layer.eachLayer(function(l) { split_clip_layer(l, clip); });
  else if (layer.getContainer && layer.getContainer()) layer.getContainer().style.clip = clip;
}
function split_right_layers() { return [ps_daily, SWE, asu_snow]; }

function split_clear_layers() {
  if (split.layers) split.layers.remove();
  split.layers = null;
  split_right_layers().forEach(function(l) { split_clip_layer(l, ''); });
  if (roads.options.zIndex !== 1) roads.setZIndex(1);
}

// Rebuild the left side from the layers that are on now.
function split_refresh() {
  split_clear_layers();
  if (split.left) {
    var tiles = [];
    if (active_layers['PlanetScope'] == true) tiles = tiles.concat(ps_daily_tiles(split.left));
    if (active_layers['SWE'] == true) tiles.push(swe_tiles(split.left));
    if (active_layers['asu_snow'] == true) tiles = tiles.concat(asu_snow_tiles(split.left));
    split.layers = L.layerGroup(tiles).addTo(map);
    roads.setZIndex(2);   // keep road and place names above the left side too
  }
  split_legend();
  split_update_ui();
}

// The PS Daily legend names both dates while split view is on.
function split_legend() {
  var shown = !!legend_ps_daily._map;
  daily_label = split.on && split.left
    ? formatDateRange(split.left) + ' (left) | ' + formatDateRange(split.right) + ' (right)'
    : formatDateRange(split.right);
  map.removeControl(legend_ps_daily);
  legend_ps_daily = legends2(map, daily_label, 'daily');
  if (shown) legend_ps_daily.addTo(map);
}

// ---- Divider -------------------------------------------------------------------------------------
function split_x() {
  var w = map.getSize().x, min = w > 700 ? SPLIT_PANEL_WIDTH + 12 : 20;
  return Math.round(Math.max(min, Math.min(w - 20, split.pos * w)));
}
function split_clip() {
  if (!split.on) return;
  var size = map.getSize(), x = split_x();
  var nw = map.containerPointToLayerPoint([0, 0]), se = map.containerPointToLayerPoint(size);
  var mid = nw.x + x;
  var rect = function(left, right) { return 'rect(' + [nw.y, right, se.y, left].join('px,') + 'px)'; };
  if (split.layers) split_clip_layer(split.layers, rect(nw.x, mid));
  split_right_layers().forEach(function(l) { split_clip_layer(l, split.layers ? rect(mid, se.x) : ''); });
  var divider = document.getElementById('split-divider');
  divider.style.left = x + 'px';
  divider.setAttribute('aria-valuenow', Math.round(100 * x / size.x));
}

// ---- Controls ------------------------------------------------------------------------------------
function split_fill_select(sel, value) {
  var dates = split_dates(true);
  if (value && dates.indexOf(value) === -1) dates.push(value);
  sel.innerHTML = '';
  dates.sort().reverse().forEach(function(d) {
    var missing = [];
    if (active_layers['PlanetScope'] == true && !ps_daily_sources[d]) missing.push('no imagery');
    if (active_layers['asu_snow'] == true && !asu_snow_sources[d]) missing.push('no snow cover');
    sel.add(new Option(formatDateRange(d) + (missing.length ? ' (' + missing.join(', ') + ')' : ''), d));
  });
  if (value) sel.value = value;
  else sel.add(new Option('No other date', '', true, true), 0);
}
function split_update_ui() {
  document.getElementById('split-toggle').setAttribute('aria-pressed', split.on);
  document.getElementById('split-bar').hidden = !split.on;
  document.getElementById('split-divider').hidden = !split.on;
  if (!split.on) return;
  split_fill_select(document.getElementById('split-left'), split.left);
  split_fill_select(document.getElementById('split-right'), split.right);
  split_clip();
}

function setup_split_view() {
  var box = map.getContainer();
  box.insertAdjacentHTML('beforeend',
      '<div id="split-divider" role="slider" tabindex="0" aria-label="Split view divider"'
    + ' aria-valuemin="0" aria-valuemax="100" hidden><span></span></div>'
    + '<div id="split-bar" role="group" aria-label="Split view dates" hidden>'
    + '<label>Left <select id="split-left"></select></label>'
    + '<label>Right <select id="split-right"></select></label>'
    + '<button type="button" id="split-off">Turn off</button></div>');
  var divider = document.getElementById('split-divider'), bar = document.getElementById('split-bar');
  // Dragging, clicking or scrolling on these must not move the map underneath.
  [divider, bar].forEach(function(el) {
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
    L.DomEvent.on(el, 'keydown', L.DomEvent.stopPropagation);
  });

  document.getElementById('split-toggle').addEventListener('click', function() { set_split_view(!split.on); });
  document.getElementById('split-off').addEventListener('click', function() { set_split_view(false); });
  document.getElementById('split-left').addEventListener('change', function() { split_set_left(this.value); });
  document.getElementById('split-right').addEventListener('change', function() { split_show_right(this.value); });

  var move_to = function(x) { split.pos = x / map.getSize().x; split_clip(); split.pos = split_x() / map.getSize().x; };
  divider.addEventListener('pointerdown', function(e) {
    divider.setPointerCapture(e.pointerId);
    e.preventDefault();
    divider.focus({ preventScroll: true });
  });
  divider.addEventListener('pointermove', function(e) {
    if (divider.hasPointerCapture(e.pointerId)) move_to(e.clientX - box.getBoundingClientRect().left);
  });
  divider.addEventListener('keydown', function(e) {
    var step = { ArrowLeft: -20, ArrowRight: 20 }[e.key];
    if (!step) return;
    e.preventDefault();
    move_to(split_x() + step);
  });

  map.on('move resize viewreset layeradd', split_clip);
  map.on('moveend', function() { if (split.on) split_update_ui(); });   // the date lists follow the view
  // Layers switched in the layer panel: match the left side, or leave split view once nothing is left to
  // compare. Deferred so that updateSnowLayers, which removes and re-adds everything, has finished.
  var timer = null;
  map.on('baselayerchange overlayadd overlayremove', function() {
    clearTimeout(timer);
    timer = setTimeout(function() {
      if (!split.on) return;
      if (active_layers['PlanetScope'] == true || active_layers['asu_snow'] == true) split_refresh();
      else set_split_view(false);
    }, 0);
  });
}
