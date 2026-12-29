import { $, AUDIO_KINDS, api, el, fullName } from './common.js';

const FIELDS = ['artist', 'title', 'cue', 'answer', 'instrumentalStart', 'originalStart'];

const form = $('editor').querySelector('form');
const pickers = { cover: filePicker($('cover-file'), $('cover-preview'), [$('cover-remove')]) };
for (const kind of AUDIO_KINDS) pickers[kind] = audioPicker(kind);

let editing = null;
let onChange = null;

// A file input with a preview. Nothing is uploaded until the form is saved.
function filePicker(input, preview, buttons) {
  let savedUrl = null;
  let blobUrl = null;

  function show(url) {
    if (url) preview.src = url;
    else preview.removeAttribute('src');
    if (!url) preview.load?.(); // stops audio that is still playing
    preview.hidden = !url;
    for (const button of buttons) button.disabled = !url;
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = null;
  }

  input.onchange = () => {
    const file = input.files[0];
    show(file ? null : savedUrl);
    if (file) {
      const url = URL.createObjectURL(file);
      show(url);
      blobUrl = url;
    }
  };

  return {
    preview,
    reset(url = null) { savedUrl = url; show(url); },
    clear() { input.value = ''; show(null); },
    get file() { return input.files[0]; },
    get isEmpty() { return preview.hidden; },
  };
}

function audioPicker(kind) {
  const input = el('input', { type: 'file', accept: 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,.webm' });
  const player = el('audio', { controls: true });
  const start = el('input', { type: 'number', min: 0, step: 'any', name: `${kind}Start`, defaultValue: 0 });
  const mark = el('button', { type: 'button' }, 'Use player position');
  const test = el('button', { type: 'button', className: 'quiet' }, 'Test start');

  mark.onclick = () => { start.value = player.currentTime.toFixed(1); };
  test.onclick = () => {
    player.currentTime = Number(start.value);
    player.play().catch(() => showError('This audio file cannot be played.'));
  };
  player.onplay = () => {
    for (const other of AUDIO_KINDS) if (other !== kind) pickers[other].preview.pause();
  };

  form.querySelector(`[data-kind=${kind}]`).append(
    el('label', {}, 'Audio file', input),
    player,
    el('div', { className: 'start' }, el('label', {}, 'Starts at (seconds)', start), mark, test));
  return filePicker(input, player, [mark, test]);
}

function showError(message) {
  $('editor-error').textContent = message;
}

export function openEditor(track, changed) {
  editing = track;
  onChange = changed;
  form.reset();
  showError('');
  $('editor-title').textContent = track ? 'Edit track' : 'Add a track';
  $('delete').hidden = !track;
  if (track) for (const field of FIELDS) form.elements[field].value = track[field];
  for (const [kind, picker] of Object.entries(pickers)) picker.reset(track?.files[kind]);
  $('editor').showModal();
}

async function saveTrack() {
  const id = editing?.id ?? crypto.randomUUID();
  const fields = JSON.stringify(Object.fromEntries(new FormData(form)));
  // Kept so that retrying after a failed upload updates this track instead of adding another.
  editing = await api('PUT', `/tracks/${id}`, fields);
  for (const [kind, { file }] of Object.entries(pickers)) {
    if (file) await api('PUT', `/tracks/${id}/${kind}?name=${encodeURIComponent(file.name)}`, file);
  }
  if (editing.files.cover && pickers.cover.isEmpty) await api('DELETE', `/tracks/${id}/cover`);
}

form.onsubmit = async (e) => {
  e.preventDefault();
  $('save').disabled = true;
  $('save').textContent = 'Saving…';
  showError('');
  try {
    await saveTrack();
    $('editor').close();
    onChange();
  } catch (error) {
    showError(error.message);
  } finally {
    $('save').disabled = false;
    $('save').textContent = 'Save track';
  }
};

$('delete').onclick = async () => {
  if (!confirm(`Delete "${fullName(editing)}" and its uploaded files?`)) return;
  try {
    await api('DELETE', `/tracks/${editing.id}`);
    $('editor').close();
    onChange();
  } catch (error) {
    showError(error.message);
  }
};

$('cover-remove').onclick = () => pickers.cover.clear();
$('cancel').onclick = () => $('editor').close();
$('editor').onclose = () => Object.values(pickers).forEach((picker) => picker.reset());
