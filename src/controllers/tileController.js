const https = require('https');
const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const TILE_CACHE_DIR = path.join(__dirname, '..', '..', 'tile-cache');
if (!fs.existsSync(TILE_CACHE_DIR)) fs.mkdirSync(TILE_CACHE_DIR, { recursive: true });

const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const SAT_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

const FALLBACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
<rect width="256" height="256" fill="#e8e4df"/>
<rect x="0" y="120" width="256" height="16" fill="#c8d8c0" rx="2"/>
<rect x="40" y="100" width="60" height="36" fill="#b8a898" rx="3"/>
<rect x="120" y="108" width="40" height="28" fill="#c8b8a8" rx="3"/>
<rect x="180" y="104" width="30" height="32" fill="#a89888" rx="3"/>
<text x="128" y="180" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#888">MANOA TRANO</text>
</svg>`;

function getTilePath(type, z, x, y) {
  const sub = type === 'sat' ? 'sat' : 'osm';
  const dir = path.join(TILE_CACHE_DIR, sub, String(z));
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${x}_${y}.png`);
}

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client.get(url, { headers: { 'User-Agent': 'MANOA-TRANO/1.0 (contact@manoa.mg)' } }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        return fetchUrl(res.headers.location).then(resolve).catch(reject);
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

async function serveTile(type, z, x, y, res) {
  const tilePath = getTilePath(type, z, x, y);

  try {
    const data = await fsp.readFile(tilePath);
    res.set({
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=604800',
      'Access-Control-Allow-Origin': '*'
    });
    return res.send(data);
  } catch(e) {
  }

  const urlTemplate = type === 'sat' ? SAT_URL : OSM_URL;
  const url = urlTemplate.replace('{z}', z).replace('{x}', x).replace('{y}', y);

  try {
    const data = await fetchUrl(url);
    fs.writeFile(tilePath, data, () => {});
    res.set({
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=604800',
      'Access-Control-Allow-Origin': '*'
    });
    res.send(data);
  } catch (e) {
    res.set({
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=300',
      'Access-Control-Allow-Origin': '*'
    });
    res.send(FALLBACK_SVG);
  }
}

exports.serveOsmTile = (req, res) => {
  const { z, x, y } = req.params;
  serveTile('osm', parseInt(z), parseInt(x), parseInt(y), res);
};

exports.serveSatTile = (req, res) => {
  const { z, y, x } = req.params;
  serveTile('sat', parseInt(z), parseInt(x), parseInt(y), res);
};

exports.precacheMdg = async (req, res) => {
  const MDG = { north: -11, south: -21, west: 43, east: 51 };

  function latLngToTile(lat, lng, zoom) {
    const n = Math.pow(2, zoom);
    const x = Math.floor((lng + 180) / 360 * n);
    const y = Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * n);
    return { x, y };
  }

  function tilesInBounds(north, south, west, east, zoom) {
    const tl = latLngToTile(north, west, zoom);
    const br = latLngToTile(south, east, zoom);
    const tiles = [];
    for (let x = tl.x; x <= br.x; x++) {
      for (let y = tl.y; y <= br.y; y++) {
        tiles.push({ x, y, z: zoom });
      }
    }
    return tiles;
  }

  let count = 0;
  const tasks = [];

  for (let z = 5; z <= 12; z++) {
    const tiles = tilesInBounds(MDG.north, MDG.south, MDG.west, MDG.east, z);
    for (const t of tiles) {
      const tilePath = getTilePath('osm', t.z, t.x, t.y);
      if (!fs.existsSync(tilePath)) {
        tasks.push({ type: 'osm', z: t.z, x: t.x, y: t.y, tilePath });
      }
    }
  }

  const PROPS = [
    { lat: -18.91699, lng: 47.50317 },
    { lat: -18.1443, lng: 49.3962 },
    { lat: -15.7167, lng: 46.3167 },
    { lat: -21.4500, lng: 47.0950 },
    { lat: -19.8667, lng: 47.0333 },
    { lat: -18.9333, lng: 47.5167 },
    { lat: -25.0333, lng: 46.9833 },
    { lat: -16.1167, lng: 49.8667 },
    { lat: -12.2333, lng: 49.1000 },
    { lat: -23.3500, lng: 43.6667 },
    { lat: -17.8333, lng: 48.4500 },
    { lat: -14.2667, lng: 49.8333 },
    { lat: -20.2833, lng: 44.2833 },
    { lat: -19.8333, lng: 44.5500 },
    { lat: -22.1500, lng: 47.8000 }
  ];
  const RADIUS = 0.08;
  for (const prop of PROPS) {
    for (let z = 13; z <= 15; z++) {
      const tiles = tilesInBounds(prop.lat + RADIUS, prop.lat - RADIUS, prop.lng - RADIUS, prop.lng + RADIUS, z);
      for (const t of tiles) {
        const tilePath = getTilePath('osm', t.z, t.x, t.y);
        if (!fs.existsSync(tilePath)) {
          tasks.push({ type: 'osm', z: t.z, x: t.x, y: t.y, tilePath });
        }
      }
    }
  }

  for (let z = 5; z <= 10; z++) {
    const tiles = tilesInBounds(MDG.north, MDG.south, MDG.west, MDG.east, z);
    for (const t of tiles) {
      const tilePath = getTilePath('sat', t.z, t.x, t.y);
      if (!fs.existsSync(tilePath)) {
        tasks.push({ type: 'sat', z: t.z, x: t.x, y: t.y, tilePath });
      }
    }
  }

  for (const prop of PROPS) {
    for (let z = 11; z <= 15; z++) {
      const tiles = tilesInBounds(prop.lat + RADIUS, prop.lat - RADIUS, prop.lng - RADIUS, prop.lng + RADIUS, z);
      for (const t of tiles) {
        const tilePath = getTilePath('sat', t.z, t.x, t.y);
        if (!fs.existsSync(tilePath)) {
          tasks.push({ type: 'sat', z: t.z, x: t.x, y: t.y, tilePath });
        }
      }
    }
  }

  const CONCURRENT = 4;
  let idx = 0;

  await new Promise((resolve) => {
    function next() {
      let n = CONCURRENT;
      while (n-- && idx < tasks.length) {
        const t = tasks[idx++];
        const urlTemplate = t.type === 'sat' ? SAT_URL : OSM_URL;
        const url = urlTemplate.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y);
        fetchUrl(url).then(data => {
          fs.writeFile(t.tilePath, data, () => {});
          count++;
        }).catch(() => {});
      }
      if (idx < tasks.length) setTimeout(next, 30);
      else setTimeout(resolve, 2000);
    }
    next();
  });

  res.json({ ok: true, cached: count, total: tasks.length });
};
