import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { json as readJson } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const DB = path.join(DATA, 'tracks.json');
const PORT = Number(process.env.PORT) || 3000;

const PAGE_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};
const AUDIO_TYPES = {
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav',
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.flac': 'audio/flac', '.webm': 'audio/webm',
};
const IMAGE_TYPES = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
};
const TYPES = { ...PAGE_TYPES, ...AUDIO_TYPES, ...IMAGE_TYPES };

const KINDS = {
  instrumental: { folder: 'audio', types: AUDIO_TYPES },
  original: { folder: 'audio', types: AUDIO_TYPES },
  cover: { folder: 'covers', types: IMAGE_TYPES },
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* ---------- Storage ---------- */

for (const { folder } of Object.values(KINDS)) fs.mkdirSync(path.join(DATA, folder), { recursive: true });
if (!fs.existsSync(DB)) saveTracks([]);

function loadTracks() {
  return JSON.parse(fs.readFileSync(DB, 'utf8'));
}

// Written to a temporary file first, so a crash can't leave a half-written playlist.
function saveTracks(tracks) {
  fs.writeFileSync(DB + '.tmp', JSON.stringify(tracks, null, 2) + '\n');
  fs.renameSync(DB + '.tmp', DB);
}

function findTrack(tracks, id) {
  const track = tracks.find((t) => t.id === id);
  if (!track) throw new HttpError(404, 'No such track');
  return track;
}

const filePath = (kind, name) => path.join(DATA, KINDS[kind].folder, path.basename(name));

function fileUrl(track, kind) {
  const name = track[kind];
  return name && fs.existsSync(filePath(kind, name)) ? `/${KINDS[kind].folder}/${encodeURIComponent(name)}` : null;
}

function withFiles(track) {
  return { ...track, files: Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, fileUrl(track, kind)])) };
}

// Files that were put in the folder by hand don't have this prefix and are never deleted.
const uploadPrefix = (id, kind) => `${id}-${kind}-`;

function removeUpload(id, kind, name) {
  if (name?.startsWith(uploadPrefix(id, kind))) fs.rmSync(filePath(kind, name), { force: true });
}

function setFile(id, kind, name) {
  const tracks = loadTracks();
  const track = findTrack(tracks, id);
  const oldName = track[kind];
  track[kind] = name;
  saveTracks(tracks);
  removeUpload(id, kind, oldName);
  return withFiles(track);
}

/* ---------- API ---------- */

function putTrack(id, body) {
  const text = (key) => String(body[key] ?? '').trim();
  const seconds = (key) => Math.max(0, Number(body[key]) || 0);
  const fields = {
    artist: text('artist'), title: text('title'), cue: text('cue'), answer: text('answer'),
    instrumentalStart: seconds('instrumentalStart'), originalStart: seconds('originalStart'),
  };
  if (!fields.title || !fields.cue || !fields.answer) {
    throw new HttpError(400, 'Title, your line and the answer are required');
  }
  if ('off' in body) fields.off = Boolean(body.off);

  const tracks = loadTracks();
  let track = tracks.find((t) => t.id === id);
  if (!track) tracks.push(track = { id });
  Object.assign(track, fields);
  saveTracks(tracks);
  return withFiles(track);
}

function deleteTrack(id) {
  const tracks = loadTracks();
  const track = findTrack(tracks, id);
  saveTracks(tracks.filter((t) => t !== track));
  for (const kind of Object.keys(KINDS)) removeUpload(id, kind, track[kind]);
  return {};
}

// The order of the tracks in the file is the playing order.
function putOrder(ids) {
  const position = new Map(ids.map((id, i) => [id, i]));
  const rank = (track) => position.get(track.id) ?? ids.length;
  saveTracks(loadTracks().sort((a, b) => rank(a) - rank(b)));
  return {};
}

async function putFile(req, id, kind, originalName) {
  const extension = path.extname(originalName).toLowerCase();
  const allowed = Object.keys(KINDS[kind].types);
  if (!allowed.includes(extension)) {
    throw new HttpError(415, `Cannot use this ${kind} file. Use one of: ${allowed.join(' ')}`);
  }
  findTrack(loadTracks(), id);
  const name = `${uploadPrefix(id, kind)}${Date.now()}${extension}`;
  try {
    await pipeline(req, fs.createWriteStream(filePath(kind, name)));
    return setFile(id, kind, name);
  } catch (e) {
    fs.rmSync(filePath(kind, name), { force: true });
    throw e;
  }
}

async function handleApi(req, url) {
  const [, , resource, id, kind, ...rest] = url.pathname.split('/');
  const route = [req.method, resource, id && ':id', kind && ':kind'].filter(Boolean).join(' ');
  const valid = (!id || /^[a-z0-9-]{1,64}$/.test(id)) && (!kind || Object.hasOwn(KINDS, kind)) && !rest.length;
  switch (valid && route) {
    case 'GET tracks': return loadTracks().map(withFiles);
    case 'PUT order': return putOrder(await readJson(req));
    case 'PUT tracks :id': return putTrack(id, await readJson(req));
    case 'DELETE tracks :id': return deleteTrack(id);
    case 'PUT tracks :id :kind': return putFile(req, id, kind, url.searchParams.get('name') ?? '');
    case 'DELETE tracks :id :kind': return setFile(id, kind, null);
    default: throw new HttpError(404, 'Not found');
  }
}

/* ---------- Server ---------- */

function staticPath(pathname) {
  const [, folder, name] = /^\/(?:(audio|covers)\/)?([^/]*)$/.exec(pathname) ?? [];
  if (name === undefined) throw new HttpError(404, 'Not found');
  return folder ? path.join(DATA, folder, name) : path.join(PUBLIC, name || 'index.html');
}

function sendFile(req, res, file) {
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type || !fs.existsSync(file)) throw new HttpError(404, 'Not found');
  const { size } = fs.statSync(file);
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };

  // Browsers can't seek in audio unless the server supports ranges.
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (range && start > end) {
    res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
    return;
  }
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  res.writeHead(range ? 206 : 200, { ...headers, 'Content-Length': end - start + 1 });
  if (!size) {
    res.end();
    return;
  }
  // Browsers drop the connection on every seek, so a failed send is normal.
  pipeline(fs.createReadStream(file, { start, end }), res).catch(() => {});
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function sendError(res, error) {
  if (res.headersSent || res.destroyed) {
    res.destroy();
  } else if (error instanceof HttpError) {
    sendJson(res, error.status, { error: error.message });
  } else if (error instanceof SyntaxError || error instanceof URIError) {
    sendJson(res, 400, { error: 'Bad request' });
  } else {
    console.error(error);
    sendJson(res, 500, { error: 'Server error' });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) sendJson(res, 200, await handleApi(req, url));
    else if (req.method === 'GET') sendFile(req, res, staticPath(decodeURIComponent(url.pathname)));
    else throw new HttpError(404, 'Not found');
  } catch (error) {
    sendError(res, error);
  }
});

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Try: PORT=3001 npm start` : error);
  process.exit(1);
});

// There is no login, so only this computer may connect.
server.listen(PORT, '127.0.0.1', () => console.log(`FINISH THE LYRIC  →  http://localhost:${PORT}`));
