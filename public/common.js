export const AUDIO_KINDS = ['instrumental', 'original'];

export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export async function api(method, path, body) {
  const res = await fetch('/api' + path, { method, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const fullName = (track) => [track.artist, track.title].filter(Boolean).join(' – ');
