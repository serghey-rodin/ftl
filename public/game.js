import { $, AUDIO_KINDS, el, fullName } from './common.js';

const DOUBLE_PRESS_MS = 1000;
const RESUME_KEY = 'resume';

const sound = { instrumental: new Audio(), original: new Audio() };

let songs = [];
let index = 0;
let phase = 'ready'; // ready → singing → revealed → (next song | finished)
let phaseStartedAt = 0;
let paused = false;
let onQuit = null;

const song = () => songs[index];
const isLast = () => index === songs.length - 1;

export const resumeId = () => localStorage.getItem(RESUME_KEY);

function saveProgress(track) {
  if (track) localStorage.setItem(RESUME_KEY, track.id);
  else localStorage.removeItem(RESUME_KEY);
}

export function startGame(playlist, startIndex, quit) {
  songs = playlist;
  onQuit = quit;
  $('setup').hidden = true;
  $('game').hidden = false;
  loadSong(startIndex);
}

function loadSong(newIndex) {
  stopMusic();
  index = newIndex;
  saveProgress(song());
  for (const kind of AUDIO_KINDS) sound[kind].src = song().files[kind];
  enterPhase('ready');
}

function enterPhase(newPhase) {
  phase = newPhase;
  phaseStartedAt = performance.now();
  paused = false;
  render();
}

function stopMusic() {
  for (const kind of AUDIO_KINDS) sound[kind].pause();
}

function rewind(kind) {
  sound[kind].currentTime = song()[`${kind}Start`];
}

function play(kind) {
  stopMusic();
  const audio = sound[kind];
  if (audio.error) audio.load();
  audio.play().catch((e) => {
    // AbortError only means the host stopped or skipped the song before it had loaded.
    if (e.name !== 'AbortError') $('error').textContent = `Could not play the ${kind}: ${e.message}`;
  });
}

function playFromStart(kind) {
  rewind(kind);
  play(kind);
}

for (const kind of AUDIO_KINDS) {
  sound[kind].preload = 'auto';
  sound[kind].onloadedmetadata = () => rewind(kind);
  sound[kind].onended = () => { rewind(kind); setPaused(true); };
}

function setPaused(value) {
  paused = value;
  render();
}

const actions = {
  start() { enterPhase('singing'); playFromStart('instrumental'); },
  stop() { stopMusic(); setPaused(true); },
  resume() { setPaused(false); play('original'); },
  reveal() {
    saveProgress(songs[index + 1]);
    enterPhase('revealed');
    playFromStart('original');
  },
  replay() { setPaused(false); playFromStart('original'); },
  next() { loadSong(index + 1); },
  finish() { stopMusic(); enterPhase('finished'); },
  playAgain() { loadSong(0); },
  quit() { stopMusic(); onQuit(); },
};

// Space controls the music and Enter moves the game forward.
function controls() {
  switch (phase) {
    case 'ready': return [
      { action: 'start', label: 'Start music', key: 'Space', primary: true },
    ];
    case 'singing': return [
      { action: 'reveal', label: 'Show answer', key: 'Enter', primary: true },
      paused ? { action: 'start', label: 'Start again', key: 'Space' } : { action: 'stop', label: 'Stop music', key: 'Space' },
    ];
    case 'revealed': return [
      { action: isLast() ? 'finish' : 'next', label: isLast() ? 'Finish' : 'Next song', key: 'Enter', primary: true, guarded: true },
      paused ? { action: 'resume', label: 'Continue', key: 'Space' } : { action: 'stop', label: 'Pause', key: 'Space' },
      { action: 'replay', label: 'Replay original', key: 'KeyR' },
    ];
    case 'finished': return [
      { action: 'quit', label: 'Back to tracks', key: 'Enter', primary: true, guarded: true },
      { action: 'playAgain', label: 'Play again', key: 'KeyR' },
    ];
  }
}

// Guarded controls ignore an accidental double press that would skip a whole screen.
function run({ action, guarded }) {
  if (guarded && performance.now() - phaseStartedAt < DOUBLE_PRESS_MS) return;
  actions[action]();
}

// The game may be on a TV, so the answer, artist and title must stay out of the page until revealed.
function screenText() {
  const { cue, answer } = song();
  switch (phase) {
    case 'ready': return { cue: `${cue}…`, status: 'Host takes the mic' };
    case 'singing': return { cue: `${cue}…`, status: paused ? 'Music stopped' : 'Sing your line, then hand over the mic' };
    case 'revealed': return { name: fullName(song()), cue: `${cue}…`, answer, status: paused ? 'Paused' : 'Here is the original' };
    case 'finished': return { cue: 'Thanks for singing!', answer: 'That was the last song.' };
  }
}

function render() {
  const { name = '', cue, answer, status = '' } = screenText();
  const cover = phase !== 'finished' && song().files.cover;
  const songsDone = index + (phase === 'revealed' || phase === 'finished' ? 1 : 0);

  $('error').textContent = '';
  $('song').textContent = name;
  $('cue').textContent = cue;
  $('answer').textContent = answer ?? '— — — — —';
  $('answer').className = answer ? '' : 'blank';
  $('status').textContent = status;
  $('backdrop').style.backgroundImage = cover ? `url("${cover}")` : '';
  $('progress').textContent = `${index + 1} / ${songs.length}`;
  $('garland').replaceChildren(...songs.map((_, i) =>
    el('li', { className: i < songsDone ? 'done' : i === index ? 'now' : '' })));
  $('controls').replaceChildren(...controls().map((control) =>
    el('button', { className: control.primary ? 'primary' : '', onclick: () => run(control) },
      control.label, el('kbd', {}, control.key.replace('Key', '')))));
}

$('quit').onclick = actions.quit;

document.addEventListener('keydown', (e) => {
  if ($('game').hidden || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const pressesFocusedButton = e.target.closest?.('button') && ['Enter', 'Space'].includes(e.code);
  if (pressesFocusedButton) return;
  // e.code is the physical key, so shortcuts work with any keyboard layout, such as Cyrillic.
  const control = controls().find(({ key }) => key === e.code);
  if (!control) return;
  e.preventDefault();
  run(control);
});
