// Map data (tiles, date lists) lives under /data on the CloudFront distribution, and Planet
// basemaps go through its /planet-tiles proxy, which adds the API key server-side.
// See https://github.com/ZCWang95/cloud-tile-service#web-app-snowviz
// On CloudFront itself the paths stay relative. Anywhere else (the public S3 copy at
// https://asu-chi-snowviz.s3.us-west-2.amazonaws.com/app/index.html, or a local file) they point
// at the distribution, which allows cross-origin requests.
var CLOUDFRONT_ORIGIN = 'https://dcg3uylmxdaod.cloudfront.net';
var API_ORIGIN = location.origin === CLOUDFRONT_ORIGIN ? '' : CLOUDFRONT_ORIGIN;
var DATA_BASE_URL = API_ORIGIN + '/data';
var PLANET_TILES_URL = API_ORIGIN + '/planet-tiles';

function formatDateShort(date) {
  const options = { year: 'numeric', month: 'short', day: 'numeric' };
  return date.toLocaleDateString('en-US', options);
}
function formatDateRange(startDateStr, endDateStr) {
  // Convert string inputs to Date objects
  const startDate = new Date(startDateStr+ 'T00:00:00-07:00');
  const endDate = endDateStr ? new Date(endDateStr+ 'T00:00:00-07:00') : null;

  if (endDate) {
      // Format both start and end dates and combine them into a range
      const startStr = formatDateShort(startDate);
      const endStr = formatDateShort(endDate);
      return `${startStr} to ${endStr}`;
  } else {
      // Format only the start date
      return formatDateShort(startDate);
  }
}

function generateBiweeklyEndDates() {
  const startDate = new Date('2022-12-26'); // Initial start date
  const currentDate = new Date();
  const startDates = [];

  let date = new Date(startDate);

  while (date <= currentDate) {
      // Add the start date to the list
      startDates.push(date.toISOString().split('T')[0]);

      // Move to the next biweekly period
      date.setDate(date.getDate() + 14); // Increment by 14 days
  }
  startDates.reverse();

  // Print all the start dates
  console.log('Biweekly Start Dates:');
  startDates.forEach(date => console.log(date));
  

  return startDates;
}

// Call the function
availDatesPlanet = generateBiweeklyEndDates();
console.log(availDatesPlanet);
// PS Daily tiles come from the main AOI (data/planet_daily/<YYYYMMDD>/, dates in data/ps_daily.txt)
// and from each named AOI listed in data/aoi/index.json
// (data/planet_daily/<name>/<YYYYMMDD>/, dates in data/planet_daily/<name>/ps_daily.txt).
// See https://github.com/ZCWang95/cloud-tile-service#running-a-date-for-any-aoi
var ps_daily_sources = {};   // 'YYYY-MM-DD' -> [{name, prefix, bounds}]
function fetchText(url) {
  var text = null;
  $.ajax({ url: url, dataType: 'text', async: false, cache: false,
    success: function(data) { text = data; },
    error: function(xhr) { console.warn('Not loaded (' + xhr.status + '): ' + url); } });
  return text;
}
function fetchDatesList_ps_daily() {
  var sources = [{ name: 'main', prefix: DATA_BASE_URL + '/planet_daily', bounds: null,
                   dates_url: DATA_BASE_URL + '/ps_daily.txt' }];
  var index = fetchText(DATA_BASE_URL + '/aoi/index.json');
  if (index) {
    try {
      JSON.parse(index).forEach(function(aoi) {
        var b = aoi.bbox;   // [west, south, east, north]
        sources.push({ name: aoi.name, prefix: DATA_BASE_URL + '/planet_daily/' + aoi.name,
                       bounds: b ? L.latLngBounds([b[1], b[0]], [b[3], b[2]]) : null,
                       dates_url: DATA_BASE_URL + '/planet_daily/' + aoi.name + '/ps_daily.txt' });
      });
    } catch (e) { console.warn('Bad AOI index', e); }
  }
  ps_daily_sources = {};
  sources.forEach(function(src) {
    var text = fetchText(src.dates_url);
    if (!text) return;
    text.split('\n').map(function(d) { return d.trim(); }).filter(Boolean).forEach(function(d) {
      (ps_daily_sources[d] = ps_daily_sources[d] || []).push(src);
    });
  });
  ps_date = Object.keys(ps_daily_sources).sort();
  console.log('PS Daily dates:', ps_date.length, 'latest:', ps_date[ps_date.length - 1]);
}
fetchDatesList_ps_daily();

// Latest date in a list of 'YYYY-MM-DD' strings, or null.
function latest_date(dates) {
  return dates && dates.length ? dates.slice().sort()[dates.length - 1] : null;
}
// 'YYYY-MM-DD' in local time (toISOString() would shift the day for timezones east of UTC).
function local_date_str(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
// Extent of the named AOIs that have tiles for a date (null if none, or only the main AOI).
function ps_daily_bounds(date) {
  var bounds = null;
  (ps_daily_sources[date] || []).forEach(function(src) {
    if (src.bounds) bounds = bounds ? bounds.extend(src.bounds) : L.latLngBounds(src.bounds.getSouthWest(), src.bounds.getNorthEast());
  });
  return bounds;
}
// One PS Daily tile layer per AOI that has tiles for the date.
function ps_daily_tiles(date) {
  var yyyymmdd = date.replace(/-/g, '');
  return (ps_daily_sources[date] || []).map(function(src) {
    var options = { tms: true, minNativeZoom: 8, maxNativeZoom: 15, maxZoom: 22 };
    if (src.bounds) options.bounds = src.bounds.pad(0.05);
    return L.tileLayer(src.prefix + '/' + yyyymmdd + '/{z}/{x}/{y}.png', options);
  });
}
function set_ps_daily_date(date) {
  ps_daily.clearLayers();
  ps_daily_tiles(date).forEach(function(l) { ps_daily.addLayer(l); });
}
// console.log(ps_daily_map);

// Snow cover (SnowSeg UNet, written by cloud-tile-service) follows the PS Daily layout:
// main AOI in data/asu_snow/<YYYYMMDD>/ (dates in data/asu_snow_dates.txt), each named AOI in
// data/asu_snow/<name>/<YYYYMMDD>/ (dates in data/asu_snow/<name>/asu_snow_dates.txt).
var asu_snow_sources = {};   // 'YYYY-MM-DD' -> [{name, prefix, bounds}]
function fetchDatesList_asu_snow() {
  var sources = [{ name: 'main', prefix: DATA_BASE_URL + '/asu_snow', bounds: null,
                   dates_url: DATA_BASE_URL + '/asu_snow_dates.txt' }];
  var index = fetchText(DATA_BASE_URL + '/aoi/index.json');
  if (index) {
    try {
      JSON.parse(index).forEach(function(aoi) {
        var b = aoi.bbox;   // [west, south, east, north]
        sources.push({ name: aoi.name, prefix: DATA_BASE_URL + '/asu_snow/' + aoi.name,
                       bounds: b ? L.latLngBounds([b[1], b[0]], [b[3], b[2]]) : null,
                       dates_url: DATA_BASE_URL + '/asu_snow/' + aoi.name + '/asu_snow_dates.txt' });
      });
    } catch (e) { console.warn('Bad AOI index', e); }
  }
  asu_snow_sources = {};
  sources.forEach(function(src) {
    var text = fetchText(src.dates_url);
    if (!text) return;
    text.split('\n').map(function(d) { return d.trim(); }).filter(Boolean).forEach(function(d) {
      (asu_snow_sources[d] = asu_snow_sources[d] || []).push(src);
    });
  });
  asu_snow_date = Object.keys(asu_snow_sources).sort();
  console.log('Snow cover dates:', asu_snow_date.length, 'latest:', asu_snow_date[asu_snow_date.length - 1]);
}
// One snow cover tile layer per AOI that has snow cover for the date.
function asu_snow_tiles(date) {
  var yyyymmdd = date.replace(/-/g, '');
  return (asu_snow_sources[date] || []).map(function(src) {
    var options = { tms: true, opacity: 0.6, minNativeZoom: 8, maxNativeZoom: 15, maxZoom: 22 };
    if (src.bounds) options.bounds = src.bounds.pad(0.05);
    return L.tileLayer(src.prefix + '/' + yyyymmdd + '/{z}/{x}/{y}.png', options);
  });
}
function set_asu_snow_date(date) {
  asu_snow.clearLayers();
  asu_snow_tiles(date).forEach(function(l) { asu_snow.addLayer(l); });
}
fetchDatesList_asu_snow();
// console.log('asu_snow',asu_snow_date);

// Call the fetchDatesList function on page load
// fetchDatesListP();
function get_date(referenceDateString){
  
  // const referenceDateString = '2024-04-05';
// console.log('x',availDatesPlanet);
// Convert date strings to Date objects
const dates = availDatesPlanet.map(dateStr => new Date(dateStr));
const referenceDate = new Date(referenceDateString);

// Filter dates smaller than the reference date
const pastDates = dates.filter(date => date < referenceDate);

// Find the greatest date smaller than the reference date
let greatestDate = pastDates.reduce((prev, curr) => {
    return prev > curr ? prev : curr;
});

var index = availDatesPlanet.findIndex(dateStr => dateStr === greatestDate.toISOString().split('T')[0]);

if(index==0){
  index = 1;
}
// Get the index of the greatest date in the original array
console.log(availDatesPlanet[index],availDatesPlanet[index-1]);
return availDatesPlanet[index]+'_'+availDatesPlanet[index-1];
}

var biweekly_label,daily_label;
var planet_url;
biweekly_label = 'Not found';
daily_label = 'Not found';
async function define_basemaps(date){

  dft = L.tileLayer('');
    dft.name = 'dft';
    if(!('dft' in active_layers))
      active_layers['dft'] = true;
    
    if(date==null){
      planet_url = PLANET_TILES_URL + '/ps_biweekly_visual_subscription_2024-03-18_2024-04-01_mosaic/gmap/{z}/{x}/{y}.png';
  }else{
    try{
    var new_date  = get_date(date);
    const [startDateStr, endDateStr] = new_date.split('_');
    planet_url = PLANET_TILES_URL + '/ps_biweekly_visual_subscription_'+new_date+'_mosaic/gmap/{z}/{x}/{y}.png';
    biweekly_label = formatDateRange(startDateStr,endDateStr);
    imagery = L.tileLayer(planet_url, {
      maxZoom: 19,
      // attribution: 'Imagery &copy; <a href="https://www.planet.com/">2023 Planet Labs PBC</a> contributors'
    });
    imagery.name = 'Imagery';
    if(!('Imagery' in active_layers))
      active_layers['Imagery'] = false;
    // console.log('valid bik');
    }
    catch (error) {
      // Handle any errors that occur in the try block
      imagery.name = 'Imagery';
      console.error("date not found for ps bi-weekly");
      
      active_layers['Imagery'] = false;
  }
  }
  



  
    console.log('date',date);
    // ps_daily_url = ps_daily_map[date];
    // date = "2024-01-08";
    daily_label = formatDateRange(date);
    ps_daily = L.layerGroup();
    set_ps_daily_date(date);
    ps_daily.name = 'PlanetScope';
    if(!('PlanetScope' in active_layers))
      active_layers['PlanetScope'] = false;
    
  }
  
  function swe_tiles(date) {
    var url = date ? DATA_BASE_URL + '/SWANN/SWANN_SWE_' + date.replace(/-/g, '') + '/{z}/{x}/{y}.png'
                   : 'data/SNODAS/img100_swe_2/{z}/{x}/{y}.png';
    return L.tileLayer(url, {
      tms: true,
      attribution: 'Shrey Malvi',
      // maxZoom: 12
      maxNativeZoom: 10,   // SWANN tiles go to z10 (nearest), so 1-km cells stay crisp
      // nativeZooms: [2, 7]
    });
  }

  function define_snowmaps(date){
    var date_iso = date;   // 'YYYY-MM-DD' (date itself loses its dashes below)
    
    if(date ==null){
      depth_url = 'data/SNODAS/img100/{z}/{x}/{y}.png';
    }
    else{
    //   console.log(date.replace(/-/g, ''));
      date = date.replace(/-/g, '');
      // date = '2021'+date.slice(4);
      // console.log()    
      depth_url = DATA_BASE_URL + '/SNODAS/SNODAS_DEPTH_'+'2021'+date.slice(4)+'/{z}/{x}/{y}.png';
    }
    SWE = swe_tiles(date_iso);
    SWE.name = 'SWE';
    if(!('SWE' in active_layers))
      active_layers['SWE'] = false;
    
    DEPTH = L.tileLayer(depth_url, {
      tms: true,
      attribution: 'Shrey Malvi',
      maxNativeZoom: 7,
      // nativeZooms: [2, 7]
    });
    DEPTH.name = 'DEPTH';
    if(!('DEPTH' in active_layers))
      active_layers['DEPTH'] = false;

    asu_snow = L.layerGroup();
    if (date_iso) set_asu_snow_date(date_iso);
    asu_snow.name = 'asu_snow';
    if(!('asu_snow' in active_layers))
      active_layers['asu_snow'] = false;


  }

  function displayGeoJsonText(filename) {
    // var map = L.map('map').setView([51.505, -0.09], 13);

    // L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    //     attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    // }).addTo(map);

    var geojsonLayer = new L.geoJson();

    $.ajax({
        url: filename,
        beforeSend: function(xhr) {
            if (xhr.overrideMimeType) {
                xhr.overrideMimeType("application/json");
            }
        },
        dataType: "json",
        success: function(data) {
            var markers = [];

            $(data.features).each(function(key, feature) {
                var layer = L.geoJson(feature);
                var coords;

                if (layer.getLayers()[0] instanceof L.Marker) {
                    coords = layer.getLayers()[0].getLatLng();
                } else if (layer.getLayers()[0] instanceof L.Polygon || layer.getLayers()[0] instanceof L.Polyline) {
                    coords = layer.getLayers()[0].getBounds().getCenter();
                } else {
                    coords = layer.getLayers()[0].getLatLng();
                }

                var marker = L.marker(coords, {
                    icon: L.divIcon({
                        className: 'geojson-label',
                        html: feature.properties.NAME,
                        iconSize: [100, 40] // Default size, will be overridden dynamically
                    })
                }).addTo(map);

                markers.push(marker);
            });

            // Function to handle zoom changes
            function updateLabelFontSize() {
                var zoom = map.getZoom();
                var fontSize = Math.max(0, zoom * 0.2) + 'px'; // Adjust font size calculation as needed
                markers.forEach(function(marker) {
                    var icon = marker.getIcon();
                    icon.options.html = '<div class="geojson-label" style="font-size: ' + fontSize + ';">' + marker.options.icon.options.html + '</div>';
                    marker.setIcon(icon);
                });
            }

            map.on('zoomend', updateLabelFontSize);
            updateLabelFontSize(); // Initial check
        }
    });
}

function aboundary(watershedGeoJSONFile,ws) {
  var watershed_boundary = new L.geoJson();
  $.ajax({
      url: watershedGeoJSONFile,
      beforeSend: function(xhr) {
          if (xhr.overrideMimeType) {
              xhr.overrideMimeType("application/json");
          }
      },
      dataType: "json",
      success: function(data) {
          $(data.features).each(function(key, data) {
              watershed_boundary.addData(data);
              watershed_boundary.setStyle({
                  "fillOpacity": 0.0,
                  "weight":1,
                  
                  "color":"white"
              });
          });
      }
  });
  return watershed_boundary;
} 
// var aboundary
  function addWatershedBoundary(watershedGeoJSONFile,ws) {
    var watershed_boundary = new L.geoJson();
    $.ajax({
        url: watershedGeoJSONFile,
        beforeSend: function(xhr) {
            if (xhr.overrideMimeType) {
                xhr.overrideMimeType("application/json");
            }
        },
        dataType: "json",
        success: function(data) {
            $(data.features).each(function(key, data) {
                watershed_boundary.addData(data);
                watershed_boundary.setStyle({
                    "fillOpacity": 0.0
                });
            });
        }
    });
    watershed_boundary._leaflet_id = ws;
    return watershed_boundary
}  

function addContour(watershedGeoJSONFile, ws) {
  // Define the elevation-to-color dictionary (hex values from your Python output)
  var elevationColorMap = {
    3000: '#543005',
    4000: '#a16518',
    5000: '#dbb972',
    6000: '#f6ecd1',
    7000: '#d4ede9',
    8000: '#76c6ba',
    9000: '#167a72',
    10000: '#003c30'
  };

  // Function to define the style for each feature based on its elevation
  function style(feature) {
    // Convert elevation to an integer
    var elevation = parseInt(feature.properties.ELEV, 10);

    // Default color (if elevation doesn't match exactly in the dictionary)
    var color = '#000000'; // black for undefined elevations

    // Check if the elevation exists in the color dictionary
    if (elevationColorMap[elevation]) {
      color = elevationColorMap[elevation];
    }

    // Return the style for this feature
    return {
      color: color,      // Set the line color based on elevation
      weight: 4,         // Line width
      opacity: 1.0,      // Line opacity
      fillOpacity: 0.0   // No fill opacity (as required)
    };
  }

  // Create the GeoJSON layer with a per-feature style
  var contour = new L.geoJson(null, {
    style: style // Set the style function to apply the color per feature
  });

  // Load the GeoJSON data via AJAX
  $.ajax({
    url: watershedGeoJSONFile,
    beforeSend: function(xhr) {
      if (xhr.overrideMimeType) {
        xhr.overrideMimeType("application/json");
      }
    },
    dataType: "json",
    success: function(data) {
      // Add the GeoJSON data to the contour layer
      contour.addData(data);
    }
  });

  // Assign a unique leaflet ID
  contour._leaflet_id = ws;
  return contour;
}


  // ---- SNOTEL hover tooltips --------------------------------------------------------------
  // Latest daily readings come straight from the NRCS AWDB REST API (CORS-enabled), fetched once
  // per page load for all stations: snow water equivalent with its 1991-2020 daily median, and
  // snow depth (NRCS publishes no normal for depth).
  var AWDB_DATA_URL = 'https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data';
  var snotel_stations = {};   // triplet -> {station, circle}
  var snotel_readings;        // undefined: loading, null: failed, else triplet -> {WTEQ, SNWD}

  function snotel_fmt_date(iso) {
    var d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function snotel_tooltip_html(station, readings) {
    var ft = station.elevationFt;
    var elev = isNaN(ft) ? '' : ' · ' + Math.round(ft).toLocaleString('en-US') + ' ft ('
      + Math.round(ft * 0.3048).toLocaleString('en-US') + ' m)';
    var html = '<div class="snotel-tip"><div class="snotel-tip-name">' + station.name + '</div>'
      + '<div class="snotel-tip-id">' + station.triplet + elev + '</div>';
    if (readings === undefined) return html + '<div class="snotel-tip-note">Loading latest reading…</div></div>';
    var r = readings && readings[station.triplet];
    if (!r || (!r.WTEQ && !r.SNWD)) return html + '<div class="snotel-tip-note">No recent reading</div></div>';
    html += '<div class="snotel-tip-date">' + snotel_fmt_date((r.WTEQ || r.SNWD).date) + '</div>';
    if (r.WTEQ) {
      var swe = r.WTEQ, pct = '';
      if (swe.median != null && swe.median > 0) pct = ' (' + Math.round(100 * swe.value / swe.median) + '% of normal)';
      else if (swe.median === 0) pct = ' (normal 0 ' + swe.unit + ')';
      html += '<div>SWE <b>' + swe.value.toFixed(1) + ' ' + swe.unit + '</b>' + pct + '</div>';
    }
    if (r.SNWD) html += '<div>Snow depth <b>' + Math.round(r.SNWD.value) + ' ' + r.SNWD.unit + '</b></div>';
    return html + '</div>';
  }

  function fetch_snotel_readings() {
    var triplets = Object.keys(snotel_stations);
    if (!triplets.length) return;
    var end = new Date(), begin = new Date();
    begin.setDate(begin.getDate() - 10);
    var url = AWDB_DATA_URL + '?stationTriplets=' + triplets.join(',')
      + '&elements=WTEQ,SNWD&duration=DAILY&centralTendencyType=MEDIAN'
      + '&beginDate=' + local_date_str(begin) + '&endDate=' + local_date_str(end);
    fetch(url).then(function(res) {
      if (!res.ok) throw new Error('AWDB HTTP ' + res.status);
      return res.json();
    }).then(function(stations) {
      var readings = {};
      stations.forEach(function(st) {
        var latest = {};
        (st.data || []).forEach(function(series) {
          var code = series.stationElement.elementCode;
          var values = (series.values || []).filter(function(v) { return v.value != null; });
          if (!values.length) return;
          var v = values[values.length - 1];
          latest[code] = { value: v.value, median: v.median, date: v.date,
                           unit: series.stationElement.storedUnitCode || '' };
        });
        readings[st.stationTriplet] = latest;
      });
      snotel_readings = readings;
    }).catch(function(err) {
      console.warn('SNOTEL readings unavailable:', err);
      snotel_readings = null;
    }).finally(function() {
      // Update any tooltip that is open right now.
      Object.values(snotel_stations).forEach(function(s) {
        if (s.circle.isTooltipOpen()) s.circle.setTooltipContent(snotel_tooltip_html(s.station, snotel_readings));
      });
    });
  }

  function define_overlays(){
    SNOTEL = L.layerGroup();
    SNOTEL._leaflet_id = SNOTELCustomID; 

    Papa.parse('data/SNOTEL/az_snotel.csv', {
        download: true,
        header: true,
        complete: function(results) {
        var data = results.data;
        data.forEach(function(row) {
            if (!row['Station Id']) return;   // trailing blank line
            // Extract latitude, longitude, and station ID
            var lat = parseFloat(row.Latitude);
            var lng = parseFloat(row.Longitude);
            var stationId = row['Station Id'];
    
            // Create circle options
            var circleOptions = {
            color: 'red',
            fillColor: '#f03',
            fillOpacity: 0.5,
            radius: 500, // Initial radius in meters
            pane: 'points'
            };
    
            // Create circle
            var circle = L.circle([lat, lng], circleOptions);
            
    
    
            var station = {
              id: row['Station Id'],
              triplet: row['Station Id'] + ':AZ:SNTL',
              name: row['Station Name'],
              elevationFt: parseFloat(row['Elevation'])
            };
            snotel_stations[station.triplet] = { station: station, circle: circle };
            circle.bindTooltip(snotel_tooltip_html(station, null), {
                pane: 'bubbles',
                autoPan: false,
                className: 'snotel-tooltip'
            });
            // Refresh with the latest readings each time the tooltip opens (they arrive asynchronously).
            circle.on('tooltipopen', function() {
              circle.setTooltipContent(snotel_tooltip_html(station, snotel_readings));
            });

            circle.addTo(SNOTEL);
        
    
            // Function to update circle radius based on zoom level
            function updateCircleRadius() {
            var zoom = map.getZoom();
            var newRadius = 500 / Math.pow(2, zoom - 10); // Adjust the division factor as needed
            circle.setRadius(newRadius);
            }
    
            // Event listener to update circle radius when map zoom changes
            map.on('zoomend', updateCircleRadius);
    
            // Initial update of circle radius
            updateCircleRadius();
    
            // Add station ID to hashmap
            // stationHashMap[stationId] = circle;
        });
        fetch_snotel_readings();
        }
    });
  
    SNOTEL.name = 'SNOTEL';
    // SNOTEL.setZIndex(1000);
    if(!('SNOTEL' in active_layers))
      active_layers['SNOTEL'] = true;   // shown by default
  
//   olayers['SNOTEL'] = SNOTEL;
  
//   // Function to retrieve circle by station ID
//   function getCircleByStationId(stationId) {
//     return stationHashMap[stationId];
//   }
  
  
    WB_HU2 = addWatershedBoundary('data/WBD/output2.geojson','WB_HU2');
    WB_HU2.name = 'WB_HU2';
    
    if(!('WB_HU2' in active_layers))
        active_layers['WB_HU2'] = false;
  
    WB_HU4 = addWatershedBoundary('data/WBD/output4.geojson','WB_HU4');
    WB_HU4.name = 'WB_HU4';
    if(!('WB_HU4' in active_layers))
        active_layers['WB_HU4'] = false;

    WB_HU6 = addWatershedBoundary('data/WBD/output6.geojson','WB_HU6');
    WB_HU6.name = 'WB_HU6';
    if(!('WB_HU6' in active_layers))
        active_layers['WB_HU6'] = false;

    WB_HU8 = addWatershedBoundary('data/WBD/output8.geojson','WB_HU8');
    WB_HU8.name = 'WB_HU8';
    if(!('WB_HU8' in active_layers))
        active_layers['WB_HU8'] = false;

    elevation_contour = addContour('data/elevation_contour.geojson','elevation_contour');
    elevation_contour.name = 'elevation_contour';
    if(!('elevation_contour' in active_layers))
        active_layers['elevation_contour'] = false;

    bvc_region = addWatershedBoundary('data/svr_entire.geojson','BVC');
    bvc_region.name = 'BVC';

    roads = L.tileLayer('https://mt{s}.google.com/vt/lyrs=h&x={x}&y={y}&z={z}', {
      // tms: true,
      attribution: 'Roads and Borders from <a href="https://www.google.com">Google</a>',
      minNativeZoom: 0,
      maxNativeZoom: 23,
      subdomains: '123',
      // hq: L.Browser.retina,
  
      // hq: L.Browser.retina,
      // nativeZooms: [2, 7]
    });
    roads.name = 'roads';
    if(!('roads' in active_layers))
        active_layers['roads'] = true;

//     var arizonaCitiesLayer = addArizonaCity('cities_points_8858038672257363236.geojson', 'arizonaCityLayer',map);
// arizonaCitiesLayer.addTo(map);  // Add the layer to the Leaflet map instance

  //   bvc_region.setStyle({
  //     "fillOpacity": 0.0
  // });
    // if(!('BVC' in active_layers))
    //     active_layers['BVC'] = false;

}