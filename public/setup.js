import { $, AUDIO_KINDS, api, el } from './common.js';
import { openEditor } from './editor.js';
import { resumeId, startGame } from './game.js';

let tracks = [];
let pendingSave = Promise.resolve();
let draggedRow = null;

const missingAudio = (track) => AUDIO_KINDS.filter((kind) => !track.files[kind]);
const isPlayable = (track) => !track.off && !missingAudio(track).length;
const playlist = () => tracks.filter(isPlayable);

export async function showSetup() {
  $('game').hidden = true;
  $('setup').hidden = false;
  try {
    tracks = await api('GET', '/tracks');
    render();
  } catch (e) {
    $('setup-error').textContent = `Could not load tracks: ${e.message}`;
  }
}

// Falls through to the next playable song if the saved one has been turned off.
function resumeIndex() {
  const saved = tracks.findIndex((t) => t.id === resumeId());
  return saved < 0 ? -1 : playlist().indexOf(tracks.slice(saved).find(isPlayable));
}

function render() {
  const songs = playlist();
  const resumeAt = resumeIndex();
  const canResume = resumeAt > 0;
  $('library').replaceChildren(...tracks.map((track, i) => trackRow(track, i, songs.indexOf(track) + 1)));
  $('count').textContent = `${songs.length} ${songs.length === 1 ? 'track' : 'tracks'} to play`;
  $('all-on').disabled = !tracks.some((t) => t.off);
  $('all-off').disabled = tracks.every((t) => t.off);
  $('play').disabled = !songs.length;
  $('play').textContent = canResume ? 'Start from song 1' : 'Start game';
  $('play').className = canResume ? 'quiet' : 'primary';
  $('continue').hidden = !canResume;
  $('continue').textContent = `Continue from song ${resumeAt + 1}`;
}

// The list may be on a TV, so it must not show the artist or title.
function trackRow(track, index, number) {
  const missing = missingAudio(track);
  const button = (label, name, onclick, props) =>
    el('button', { className: 'quiet', ariaLabel: `${name} ${track.cue}`, onclick, ...props }, label);
  const moveButton = (label, direction, step) => button(label, `Move ${direction}`, () => move(index, step, direction),
    { className: `quiet move ${direction}`, disabled: !tracks[index + step] });

  return el('li', { track, draggable: true, className: track.off ? 'is-off' : '' },
    el('span', { className: number ? 'bulb' : 'bulb off' }, number || '–'),
    el('span', { className: 'name' },
      el('b', {}, track.cue),
      missing.length ? el('small', {}, `Skipped, needs audio: ${missing.join(' and ')}`) : ''),
    moveButton('↑', 'up', -1),
    moveButton('↓', 'down', 1),
    button(track.off ? 'Turn on' : 'Turn off', track.off ? 'Turn on' : 'Turn off', () => {
      setOff(track, !track.off);
      $('library').children[index].querySelector('.toggle').focus();
    }, { className: 'quiet toggle' }),
    button(missing.length ? 'Add audio' : 'Edit', 'Edit', () => openEditor(track, showSetup)));
}

// Saves run one after another so that the latest change always wins.
function save(path, data) {
  render();
  $('setup-error').textContent = '';
  pendingSave = pendingSave
    .then(() => api('PUT', path, JSON.stringify(data)))
    .catch((e) => { $('setup-error').textContent = `Change not saved: ${e.message}`; });
}

function setOff(track, off) {
  track.off = off;
  save(`/tracks/${track.id}`, track);
}

function setAll(off) {
  for (const track of tracks) if (Boolean(track.off) !== off) setOff(track, off);
}

function reorder(newOrder) {
  tracks = newOrder;
  save('/order', tracks.map((t) => t.id));
}

function move(index, step, direction) {
  const newOrder = [...tracks];
  newOrder.splice(index + step, 0, ...newOrder.splice(index, 1));
  reorder(newOrder);
  const row = $('library').children[index + step];
  (row.querySelector(`.${direction}:enabled`) || row.querySelector('.move:enabled')).focus();
}

$('library').addEventListener('dragstart', (e) => {
  draggedRow = e.target.closest?.('li');
  if (!draggedRow) return;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', ''); // Firefox won't start a drag without data
  draggedRow.classList.add('dragged');
});

$('setup').addEventListener('dragover', (e) => {
  if (!draggedRow) return;
  e.preventDefault();
  const row = e.target.closest?.('#library li');
  if (!row || row === draggedRow) return;
  const { top, height } = row.getBoundingClientRect();
  row[e.clientY < top + height / 2 ? 'before' : 'after'](draggedRow);
});

$('setup').addEventListener('drop', (e) => {
  if (!draggedRow) return;
  e.preventDefault();
  draggedRow = null;
  reorder([...$('library').children].map((row) => row.track));
});

// Fires after drop, so a row that is still set here means the drag was cancelled.
$('library').addEventListener('dragend', () => {
  if (!draggedRow) return;
  draggedRow = null;
  render();
});

$('all-on').onclick = () => setAll(false);
$('all-off').onclick = () => setAll(true);
$('add').onclick = () => openEditor(null, showSetup);
$('play').onclick = () => startGame(playlist(), 0, showSetup);
$('continue').onclick = () => startGame(playlist(), resumeIndex(), showSetup);
