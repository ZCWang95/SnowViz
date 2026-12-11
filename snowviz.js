
var active_layers = {};
var dft,imagery,topographic,terrain,ps_daily;
var SWE, DEPTH, asu_snow;
var ps_daily_url;
// var cogs;
// var legend;





var circle;
// var olayers = {};

var SNOTELCustomID = 'SNOTEL';
var roads;
var init = false;
var init_snow = false;
var SNOTEL;
var WB_HU2,WB_HU6,WB_HU4,WB_HU8,bvc_region,elevation_contour;
var currentDate = new Date();
// var svr_region;

// Get the current day (0-6, where 0 represents Sunday)
var currentDay = currentDate.getDate();

// Get the current month (0-11, where 0 represents January)
var currentMonth = currentDate.getMonth() + 1; // Adding 1 to get 1-12 format

// Get the current year (4 digits)
var currentYear = currentDate.getFullYear();

define_basemaps(new Date().toISOString().split('T')[0]);
define_snowmaps(new Date().toISOString().split('T')[0]);
var base_layer;
// Default basemap mosaic; its legend is built from these dates so the two can't drift apart.
var BASE_MOSAIC_START = '2025-08-04', BASE_MOSAIC_END = '2025-08-18';
function fmt_mosaic_day(s) { return new Date(s + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }); }
var BASE_MOSAIC_LABEL = fmt_mosaic_day(BASE_MOSAIC_START) + ' to ' + fmt_mosaic_day(BASE_MOSAIC_END);

// base_layer = L.tileLayer(PLANET_TILES_URL + '/global_monthly_'+currentYear+'_'+(currentDate.getMonth()).toString().padStart(2, '0')+'_mosaic/gmap/{z}/{x}/{y}.png', {
//   minNativeZoom: 0,
//   maxNativeZoom: 23,
//   attribution: 'Imagery &copy; <a href="https://www.planet.com/">2023 Planet Labs PBC</a> contributors',
//   className: 'blurred-tile' // Add the CSS class here

// });
base_layer = L.tileLayer(PLANET_TILES_URL + '/ps_biweekly_visual_subscription_' + BASE_MOSAIC_START + '_' + BASE_MOSAIC_END + '_mosaic/gmap/{z}/{x}/{y}.png', {
  minNativeZoom: 0,
  maxNativeZoom: 23,
  attribution: 'Imagery &copy; <a href="https://www.planet.com/">Planet Labs PBC</a>',
  className: 'blurred-tile' // Add the CSS class here

});
// Grey shaded-relief basemap used under PS Daily, so the snow imagery stands out against terrain
// instead of a blurred colour mosaic.
var hillshade_layer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}', {
  maxNativeZoom: 16,
  zIndex: 0,
  className: 'ps-hillshade',   // darkened in index.html so white snow stands out
  attribution: 'Hillshade &copy; <a href="https://www.esri.com/">Esri</a>, USGS, NOAA'
});

// Swap the basemap: grey hillshade while PS Daily is shown, the Planet mosaic otherwise.
function set_ps_daily_basemap(on) {
  if (on) {
    if (map.hasLayer(base_layer)) map.removeLayer(base_layer);
    if (!map.hasLayer(hillshade_layer)) hillshade_layer.addTo(map);
    hillshade_layer.bringToBack();
  } else {
    if (map.hasLayer(hillshade_layer)) map.removeLayer(hillshade_layer);
    if (!map.hasLayer(base_layer)) base_layer.addTo(map);
  }
}

// Create map instance
var map = L.map('map', {
  layers: [base_layer],
  zoomControl: false, // Default basemap layer
  maxZoom: 15               // Restrict maximum zoom level to 18

}).setView([34.9133, -111.5589], 7);
L.control.scale({ position: 'bottomleft' }).addTo(map);


L.control.zoom({
  position: 'topright'
}).addTo(map);
// 34.0489° N, 111.0937° W
map.createPane('points');
map.getPane('points').style.zIndex = 10000;
map.createPane('bubbles');
map.getPane('bubbles').style.zIndex = 20000;
define_overlays();
roads.addTo(map);
SNOTEL.addTo(map);

// legends();
var legend_swe = legends(map,'SWE');
var legend_depth = legends(map,'DEPTH');
var legend_asu_snow = legends(map,'asu_snow');
var legend_contour = legends(map,'elevation_contour');
var legend_ps = legends2(map,biweekly_label,'biweekly');
var legend_ps_daily = legends2(map,daily_label,'daily');

const monthName = (monthNumber) => new Date(currentYear, monthNumber - 1).toLocaleString('en-US', { month: 'long' });
const monthNameFor = monthName(currentMonth); // Output: "Aug"
console.log(monthNameFor);
// var base_layer_legend =legends2(map,monthNameFor+' '+currentYear,'monthly');
var base_layer_legend =legends2(map,BASE_MOSAIC_LABEL,'biweekly');

base_layer_legend.addTo(map);



var baseMaps = [
  { 
    groupName : "True Color Imagery",
    expanded : true  ,
    layers    : {
      "Dynamic": dft,
    "PS Bi-Weekly: Bi-weekly seamless mosaic of PS imagery": imagery,
    // "cogs":cogs,
    "PS Daily: PlanetScope (PS) daily imagery at 3-meter": ps_daily,
    
    }
  }							
];	


var options = {
  container_width 	: "250px",
  container_maxHeight : "300px", 
  group_maxHeight     : "80px",
  exclusive       	: false,
};




// console.log(olayers);
var SnowMaps = [
    { 
      groupName : "Dynamic Snow Product",
      expanded : true,
      exclusive: true,
      layers    : {
        "No Layer":L.tileLayer(''),
        // "SNODAS DEPTH": DEPTH,
      "SWE (1-km) from SWANN": SWE,
      "Snow Cover (3-m): Daily snow cover derived - PS imagery": asu_snow,
     
      }
    },
    { 
      groupName : "Vector Data",
      expanded : true,
      exclusive: false,
      layers    : {
        "SNOTELs":SNOTEL,
        "Snow Pole Cameras (Grand Mesa, CO)":POLECAST,
        // "WB_HU2":WB_HU2,
        // "WB_HU4":WB_HU4,
        "Watersheds HUC8":WB_HU8,
        "Elevation Contour":elevation_contour,
        "Roads and Borders": roads,
        
      }
    }									
  ];
var tileLayerContainer;
tileLayerContainer = document.querySelector('.blurred-tile');
console.log(document.querySelector('.blurred-tile'));
if (tileLayerContainer) {
  // console.log('xw');
  tileLayerContainer.style.filter = `blur(0px)`;
}
var control = L.Control.styledLayerControl(baseMaps, SnowMaps, options).addTo(map);
var aboundary = aboundary('az_county.geojson','arizona');
aboundary.addTo(map);
// displayGeoJsonText('cities_points_8858038672257363236.geojson');
  // Function to update the SWE and Depth layers based on the selected date
function updateSnowLayers(date) {
  console.log('map',map);
  var active_layers_copy = {...active_layers};
  map.eachLayer(function(layer_1) {
    
    map.removeLayer(layer_1);
    
});

base_layer.addTo(map);
aboundary.addTo(map);

tileLayerContainer = document.querySelector('.blurred-tile');
console.log(document.querySelector('.blurred-tile'));
if (tileLayerContainer) {
  // console.log('xw');
  tileLayerContainer.style.filter = `blur(0px)`;
}
// console.log('a',legend);
  // Remove existing layers from SnowMaps array
  map.removeControl(control);
  map.removeControl(legend_ps);
  map.removeControl(legend_ps_daily);
  map.removeControl(base_layer_legend);
  // base_layer_legend =legends2(map,monthNameFor+' '+currentYear,'monthly');
  base_layer_legend =legends2(map,BASE_MOSAIC_LABEL,'biweekly');

  

  update_basemaps(date);
  define_snowmaps(date);
  // define_overlays();
  legend_ps = legends2(map,biweekly_label,'biweekly');
  legend_ps_daily = legends2(map,daily_label,'daily');
  

  baseMaps = [
    { 
      groupName : "True Color Imagery",
      expanded : true  ,
      layers    : {
        "Dynamic": dft,
      "PS Bi-Weekly: Bi-weekly seamless mosaic of PS imagery": imagery,
      // "cogs":cogs,
      "PS Daily: PlanetScope (PS) daily imagery at 3-meter": ps_daily,
   
      }
    }							
  ];	
  SnowMaps = [
    { 
      groupName : "Dynamic Snow Product",
      expanded : true,
      exclusive: true,
      layers    : {
        "No Layer":L.tileLayer(''),
        // "SNODAS DEPTH": DEPTH,
      "SWE (1-km) from SWANN": SWE,
      "Snow Cover (3-m): Daily snow cover derived - PS imagery": asu_snow,
     
      }
    },
    { 
      groupName : "Vector Data",
      expanded : true,
      exclusive: false,
      layers    : {
        
        "SNOTELs":SNOTEL,
        "Snow Pole Cameras (Grand Mesa, CO)":POLECAST,
        // "WB_HU2":WB_HU2,
        // "WB_HU4":WB_HU4,
        // "WB_HU6":WB_HU6,
        "Watersheds HUC8":WB_HU8,
        "Elevation Contour":elevation_contour,
        "Roads and Borders": roads,
        
      }
    }									
  ];	
  // The layer control lists each group by Leaflet layer id. Give the new layers their ids in menu
  // order before re-adding the active ones, or the active layer (e.g. Snow Cover) gets the lowest id
  // and jumps above "No Layer" in the menu.
  [baseMaps, SnowMaps].forEach(function(groups) {
    groups.forEach(function(g) { Object.values(g.layers).forEach(function(l) { L.Util.stamp(l); }); });
  });
  for (const [key, value] of Object.entries(baseMaps[0].layers)) {
    if(active_layers_copy[value.name]==true){
    value.addTo(map);  
    if(value.name=='Imagery'){
        map.removeLayer(base_layer);
        legend_ps.addTo(map);
      }
    else if(value.name=='PlanetScope'){
        set_ps_daily_basemap(true);
        // Always outline the whole Salt-Verde basin for PS Daily, whatever the date.
        if (bvc_region) map.removeLayer(bvc_region);
        bvc_region = addWatershedBoundary('data/svr_entire.geojson','BVC');
        bvc_region.addTo(map);
        legend_ps_daily.addTo(map);
      }
    else{
      base_layer_legend.addTo(map);
    }
    }
  }
  for (const [key, value] of Object.entries(SnowMaps[0].layers)) {
    if(active_layers_copy[value.name]==true){
      console.log(value.name);
      value.addTo(map);
      if(value.name=='SWE'){
        legend_swe.addTo(map);
      }
      if(value.name=='DEPTH'){
        legend_depth.addTo(map);
      }
      if(value.name=='asu_snow'){
        legend_asu_snow.addTo(map);
      }
    }
  }
  for (const [key, value] of Object.entries(SnowMaps[1].layers)) {
    console.log(key,value);
    if(active_layers_copy[value.name]==true){
      console.log('xreac',value);
      value.addTo(map);
      if(value.name=='elevation_contour'){
        legend_contour.addTo(map);
      }
    }
  }
  
  active_layers = active_layers_copy;
  control = L.Control.styledLayerControl(baseMaps, SnowMaps, options).addTo(map);
  split_date_changed(date);   // js/split_view.js

}
console.log('av',map);
map.on('baselayerchange', function(e) {
  

  for (const [key, value] of Object.entries(baseMaps[0].layers)) {
    active_layers[value.name] = false;
    }

  
  active_layers[e.layer.name] = true;
  if(e.layer.name=='PlanetScope'){
    if(init==false && init_snow==false){
      // init = true;
      // update_basemaps("2024-01-08");
      // define_snowmaps("2024-01-08");
      // $("#datepicker").datepicker("setDate", new Date(2024,0,8));
      // legend_ps_daily = legends2(map,"Jan 08, 2024",'daily');
      // map.setZoom(8);
      init = true;
      var latest = latest_date(ps_date);
      if (latest) {
        // Rebuild the layers after the layer control has finished handling this click;
        // rebuilding it from inside its own click handler leaves the handler with no map.
        setTimeout(function() {
          updateSnowLayers(latest);
          $("#datepicker").datepicker("setDate", latest);
          show_ps_daily_area(latest);
        }, 0);
      } else {
        console.warn('No processed PS Daily dates yet');
      }

    }
  }
  if(e.layer.name=='Imagery'){
    set_ps_daily_basemap(false);
    legend_ps.addTo(map);
    map.removeControl(legend_ps_daily);
    map.removeControl(bvc_region);
    map.removeControl(base_layer_legend);
    if (tileLayerContainer) {
      // console.log('xw');
      tileLayerContainer.style.filter = `blur(0px)`;
    }
  }
  else if(e.layer.name=='PlanetScope'){
    set_ps_daily_basemap(true);
    bvc_region.addTo(map);
    legend_ps_daily.addTo(map);
    map.removeControl(legend_ps);
    map.removeControl(base_layer_legend);
    // if(init==false){
    //   init = true;
    //   $("#datepicker").datepicker("setDate", new Date(2024,0,8));
    //   map.setZoom(8);

    // }
  }
  else{
    set_ps_daily_basemap(false);
    map.removeControl(legend_ps);
    map.removeControl(legend_ps_daily);
    map.removeControl(bvc_region);
    base_layer_legend.addTo(map);
    legend_ps = legends2(map,biweekly_label,'biweekly');
    legend_ps_daily = legends2(map,daily_label,'daily');
    if (tileLayerContainer) {
      // console.log('xw');
      tileLayerContainer.style.filter = `blur(0px)`;
    }
    
  }
});

map.on('overlayadd', function(e) {
  console.log('added',e);
  active_layers[e.layer.name] = true;
  if(e.layer.name=='asu_snow'){
    if(init_snow==false){
      init_snow = true;
      // Stay on the selected day if it has snow cover; otherwise go to the latest day that does
      // and fly to the AOIs it covers. Deferred like PS Daily: rebuilding the layers inside the
      // layer control's own click handler leaves the handler with no map.
      var picked = $("#datepicker").datepicker("getDate");
      var picked_str = picked ? local_date_str(picked) : null;
      var target = (picked_str && asu_snow_sources[picked_str]) ? picked_str : latest_date(asu_snow_date);
      if (target) {
        setTimeout(function() {
          updateSnowLayers(target);
          $("#datepicker").datepicker("setDate", target);
          show_asu_snow_area(target);
        }, 0);
      } else {
        console.warn('No snow cover dates yet');
      }
    }
  }
  if(e.layer.name=='SWE'){
    legend_swe.addTo(map);
  }
  if(e.layer.name=='DEPTH'){
    legend_depth.addTo(map);
  }
  if(e.layer.name=='asu_snow'){
    legend_asu_snow.addTo(map);
  }
  if(e.layer.name=='elevation_contour'){
    legend_contour.addTo(map);
  }
  console.log(active_layers);

  
});
map.on('overlayremove', function(e) {
  console.log('remove',e);
  active_layers[e.layer.name] = false;
  // if(e.layer.name=='asu_snow'){
  //   if(init_snow==false){
  //     init_snow = true;
      
  //     $("#datepicker").datepicker("setDate", new Date(2022,11,15));
  //     map.setZoom(10);
  //     updateSnowLayers("2022-12-15");
  //   }
  // }

  if(e.layer.name=='SWE'){
    map.removeControl(legend_swe);
    legend_swe = legends(map,'SWE');
  }
  if(e.layer.name=='DEPTH'){
    map.removeControl(legend_depth);
    legend_depth = legends(map,'DEPTH');
  }
  if(e.layer.name=='asu_snow'){
    map.removeControl(legend_asu_snow);
    legend_asu_snow = legends(map,'asu_snow');
  }
  if(e.layer.name=='elevation_contour'){
    map.removeControl(legend_contour);
    legend_contour = legends(map,'elevation_contour');
  }
});


var availDates;
var availDatesPlanet, ps_date, asu_snow_date;

$(document).ready(function() {
    // Function to fetch and process the list of dates
    function fetchDatesList() {
        $.ajax({
            url: 'dates_list.txt',
            dataType: 'text',
            success: function(data) {
                // Split the data into an array of dates
                availDates = data.split('\n').filter(Boolean); // Remove empty elements
                // console.log(availDates);

                // Print the list of dates
                // console.log("Dates List:");
                // availDates.forEach(function(date) {
                //     console.log(date);
                // });

                // You can now use availDates as needed in your JavaScript code
            },
            error: function(xhr, status, error) {
                console.error('Error loading file:', error);
            }
        });
    }

    // Call the fetchDatesList function on page load
    fetchDatesList();

    
});



function unavailable(date) {
  
  // console.log('reac');
  if(active_layers['asu_snow']==true){
    const formattedDateStr = local_date_str(date);
    if ($.inArray(formattedDateStr, asu_snow_date) != -1) {
        return [true, ""];
    } else {
        return [false, "", "Unavailable"];
    }

  }
  if(active_layers['PlanetScope']==true){
    const formattedDateStr = local_date_str(date);
    if ($.inArray(formattedDateStr, ps_date) != -1) {
        return [true, ""];
    } else {
        return [false, "", "Unavailable"];
    }

  }
  if(active_layers['DEPTH']==true){
    
    dmy = date.getDate() + "-" + (date.getMonth() + 1) + "-" + date.getFullYear();
    if ($.inArray(dmy, availDates) != -1) {
        return [true, ""];
    } else {
        return [false, "", "Unavailable"];
    }

  }
  else{

    dmy = date.getDate() + "-" + (date.getMonth() + 1) + "-" + date.getFullYear();
  // console.log(dmy);
  if ( date.getFullYear() < 2023 ) {
    return [false, "", "Unavailable"];
}
else{
  return [true, ""];
}
  }
  
}

// var unavailableDates = ["24-3-2024", "23-3-2024", "22-3-2024"];
//old
    // function unavailable(date) {
    //     dmy = date.getDate() + "-" + (date.getMonth() + 1) + "-" + date.getFullYear();
    //     // console.log(dmy);
    //     if ( date.getFullYear() < 2023) {
    //       return [false, "", "Unavailable"];
    //   }
    //     if ($.inArray(dmy, availDates) != -1) {
    //         return [true, ""];
    //     } else {
    //         return [false, "", "Unavailable"];
    //     }
    // }
// Initialize jQuery UI Datepicker widget
// let today = new Date();
// today.setDate(today.getDate() -40);

$(function() {
  setup_zoom_tools();
  setup_split_view();
  $("#datepicker").datepicker({
    dateFormat: 'yy-mm-dd',
    changeMonth: true,
      changeYear: true,
      maxDate: new Date(),
      // Open on the month of the latest processed PS Daily date.
      defaultDate: latest_date(ps_date) ? new Date(latest_date(ps_date) + 'T00:00:00') : null,
      
    beforeShowDay: unavailable,
    onSelect: function(dateText) {
      // Call the function to update SWE and Depth layers based on the selected date
      // console.log('asdas',dateText);
      updateSnowLayers(dateText);
      setTimeout(() => {
        // $("#datepicker").datepicker("setDate", today);
        $(this).datepicker("show");
      }, 0); 
    }
  });
  $("#datepicker").datepicker("show");
  
});

// legend.addTo(map);




// Move the map to the named AOIs that have PS Daily tiles for a date. Only used once, when PS Daily
// is first chosen; picking another date leaves the map where it is. Dates of the main AOI keep the
// old zoom-8 view.
function show_ps_daily_area(date) {
  var bounds = ps_daily_bounds(date);
  if (!bounds) {
    map.setZoom(8);
    return;
  }
  map.flyToBounds(bounds, { padding: [40, 40], maxZoom: 14, duration: 1.2 });
}

function show_asu_snow_area(date) {
  var bounds = null;
  (asu_snow_sources[date] || []).forEach(function(src) {
    if (src.bounds) bounds = bounds ? bounds.extend(src.bounds) : L.latLngBounds(src.bounds.getSouthWest(), src.bounds.getNorthEast());
  });
  if (!bounds) {
    map.setZoom(10);
    return;
  }
  map.flyToBounds(bounds, { padding: [40, 40], maxZoom: 14, duration: 1.2 });
}

// Redraw the calendar when the active layer changes, so its available days match the layer.
map.on('baselayerchange overlayadd overlayremove', function() {
  setTimeout(function() { $("#datepicker").datepicker("refresh"); }, 0);
});


// ---- Zoom shortcuts beside the calendar --------------------------------------------------------
var AZ_VIEW = { center: [34.9133, -111.5589], zoom: 7 };            // the page's opening view
var UPPER_BLACK_BOUNDS = [[33.5761, -109.5733], [33.9983, -109.1580]]; // aoi/upper_black_buffer

function layout_zoom_tools() {
  var tools = document.getElementById('zoom-tools');
  var cal = document.querySelector('.ui-datepicker');
  var ctrl = document.querySelector('.leaflet-control-layers');
  if (!tools || !cal || !ctrl) return;
  var c = cal.getBoundingClientRect(), k = ctrl.getBoundingClientRect(), gap = 8;
  tools.style.top = (c.top + window.scrollY) + 'px';
  tools.style.left = (c.right + gap) + 'px';
  tools.style.width = Math.max(110, k.right - c.right - gap) + 'px';
  tools.style.height = c.height + 'px';
}

function fill_snotel_select() {
  var sel = document.getElementById('zoom-snotel');
  var entries = Object.values(snotel_stations || {});
  if (!sel || !entries.length || sel.options.length > 1) return !!entries.length;
  entries.sort(function(a, b) { return a.station.name.localeCompare(b.station.name); })
    .forEach(function(e) {
      var o = document.createElement('option');
      o.value = e.station.triplet;
      o.textContent = e.station.name;
      sel.appendChild(o);
    });
  return true;
}

function setup_zoom_tools() {
  var tools = document.createElement('div');
  tools.id = 'zoom-tools';
  tools.innerHTML =
      '<button type="button" id="split-toggle" aria-pressed="false" title="Compare two dates side by side">Split view</button>'
    + '<button type="button" id="zoom-az">Zoom to Arizona</button>'
    + '<button type="button" id="zoom-upper-black">Zoom to Upper Black</button>'
    + '<button type="button" id="zoom-grand-mesa">Zoom to Grand Mesa</button>'
    + '<select id="zoom-snotel" aria-label="Zoom to a SNOTEL site"><option value="">Zoom to SNOTEL…</option></select>';
  document.body.appendChild(tools);

  document.getElementById('zoom-az').addEventListener('click', function() {
    map.flyTo(AZ_VIEW.center, AZ_VIEW.zoom, { duration: 1 });
  });
  document.getElementById('zoom-upper-black').addEventListener('click', function() {
    map.flyToBounds(UPPER_BLACK_BOUNDS, { padding: [30, 30], duration: 1 });
  });
  document.getElementById('zoom-grand-mesa').addEventListener('click', zoom_to_grand_mesa);
  var sel = document.getElementById('zoom-snotel');
  sel.addEventListener('change', function() {
    var entry = snotel_stations[sel.value];
    if (!entry) return;
    if (!map.hasLayer(SNOTEL)) SNOTEL.addTo(map);
    map.flyTo(entry.circle.getLatLng(), 13, { duration: 1 });
    map.once('moveend', function() {
      entry.circle.openTooltip();
      // Close it again on the next pan or zoom, since no mouse-out will.
      setTimeout(function() { map.once('movestart', function() { entry.circle.closeTooltip(); }); }, 0);
    });
    sel.value = '';   // back to the prompt, so the same site can be picked again
  });

  // Stations arrive asynchronously from the CSV.
  var tries = 0, timer = setInterval(function() {
    if (fill_snotel_select() || ++tries > 60) clearInterval(timer);
  }, 500);

  // Follow the calendar's position and height (5 or 6 week rows, window resizes).
  var observe = function() {
    var cal = document.querySelector('.ui-datepicker');
    if (!cal) return setTimeout(observe, 200);
    new MutationObserver(layout_zoom_tools).observe(cal, { attributes: true, childList: true, subtree: true });
    layout_zoom_tools();
  };
  observe();
  window.addEventListener('resize', layout_zoom_tools);
}
