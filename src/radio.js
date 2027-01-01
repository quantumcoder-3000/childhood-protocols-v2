import './radio.css';
import { Playlist, clock, presets, openShelf } from './playlist.js';

const $ = id => document.getElementById(id);
const message = text => { $('music-info').textContent = text; };

export function setupRadio() {
  const panel = $('radio');
  const switches = [$('menu-radio'), $('game-radio')];
  const queue = new Playlist();
  const feature = {title:'Valley mixtape', artist:'Choose music from your device'};
  const requests = presets.map((preset,i) => {
    const button = document.createElement('button');
    const meta = document.createElement('span');
    const artist = document.createElement('small');
    const choose = document.createElement('strong');
    artist.textContent = preset.artist;
    choose.textContent = 'Choose file';
    meta.append(preset.title, artist);
    button.append(meta, choose);
    button.dataset.slot = String(i+1).padStart(2,'0');
    button.onclick = () => {
      $('preset-file').onchange = e => add(e.target, preset);
      $('preset-file').click();
    };
    $('requests').append(button);
    return {button, preset};
  });
  const audio = new Audio();
  const keep = $('keep-music');
  const volume = $('radio-volume');
  const scrub = $('scrub');
  let url, shelf, saving = 0, initialized = false;

  function toggle() {
    if (panel.open) return panel.close();
    if ($('options').open || !$('modal-backdrop').classList.contains('hidden')) return;
    panel.showModal();
    panel.dispatchEvent(new Event('tuning'));
    if (!initialized) restore();
    progress();
  }
  for (const button of switches) button.onclick = toggle;
  $('radio-close').onclick = toggle;
  panel.addEventListener('close', () => {
    if (switches.includes(document.activeElement)) document.activeElement.blur();
  });
  panel.addEventListener('click', e => {
    if (e.target !== panel) return;
    const b = panel.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) panel.close();
  });
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.key.toLowerCase() !== 'i' ||
        e.target.isContentEditable || e.target.matches?.('textarea,select,input:not([type=range]):not([type=checkbox])')) return;
    if (!panel.open && ($('options').open || !$('modal-backdrop').classList.contains('hidden'))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) toggle();
  });

  async function restore() {
    initialized = true;
    keep.disabled = $('add-music').disabled = true;
    for (const {button} of requests) button.disabled = true;
    try {
      shelf = await openShelf();
      const songs = await shelf.read();
      if (Array.isArray(songs)) {
        keep.checked = true;
        queue.items = songs.filter(item => item?.file instanceof Blob);
        if (queue.items.length) {
          queue.select(0);
          tune(false);
          message('Saved in this browser. Press play to listen.');
        }
      }
      keep.disabled = false;
    } catch {
      message('Storage unavailable. You can still play files for this session.');
    } finally {
      $('add-music').disabled = false;
      for (const {button} of requests) button.disabled = false;
    }
  }

  async function persist() {
    if (!shelf || keep.disabled) return;
    const token = ++saving;
    const enabled = keep.checked;
    message(enabled ? 'Saving in this browser…' : 'Removing saved copies…');
    try {
      if (enabled) await shelf.write(queue.items);
      else await shelf.clear();
      if (token === saving) message(enabled ? 'Saved only in this browser. Uncheck to erase saved copies.' : 'Saved copies erased. Loaded songs will stay until you reload.');
    } catch {
      if (token !== saving) return;
      keep.checked = true;
      message(enabled ? 'Could not update the saved playlist. Uncheck to clear old copies.' : 'Could not erase saved songs. Try again or clear site data.');
    }
  }
  keep.onchange = persist;

  function add(input, featured) {
    const files = Array.from(input.files);
    input.value = '';
    if (!files.length) return;
    const empty = !queue.current;
    if (queue.add(files, featured) < 0) return message('Already on your playlist.');
    if (empty || featured) tune(true);
    else renderTracks();
    if (keep.checked) persist();
    else message('Playing locally. No audio is uploaded.');
  }
  $('add-music').onclick = () => $('song-files').click();
  $('song-files').onchange = e => add(e.target, false);

  function remove(index) {
    const active = queue.index === index;
    const playing = !audio.paused;
    queue.remove(index);
    if (active) tune(playing);
    else renderTracks();
    if (keep.checked) persist();
    else message('Removed from this playlist. Your original file is unchanged.');
  }

  function renderTracks() {
    const list = $('tracks');
    list.replaceChildren();
    for (const {button,preset} of requests) button.hidden = queue.items.some(item => item.id === preset.id);
    queue.items.forEach((item, index) => {
      const row = document.createElement('div');
      const pick = document.createElement('button');
      const drop = document.createElement('button');
      pick.textContent = item.title;
      pick.title = item.title;
      pick.setAttribute('aria-current', String(queue.index === index));
      pick.onclick = () => {
        if (queue.index === index) return playPause();
        queue.select(index);
        tune(true);
      };
      drop.textContent = '×';
      drop.title = 'Remove ' + item.title;
      drop.setAttribute('aria-label', drop.title);
      drop.onclick = () => remove(index);
      row.append(pick, drop);
      list.append(row);
      if (queue.index === index) list.scrollTop = row.offsetTop;
    });
    $('previous').disabled = $('next').disabled = queue.items.length < 2;
    $('listen').disabled = !queue.current;
  }

  function progress() {
    if (!panel.open) return;
    scrub.disabled = !Number.isFinite(audio.duration) || !audio.duration;
    scrub.max = scrub.disabled ? 1 : audio.duration;
    scrub.value = audio.currentTime || 0;
    $('elapsed').textContent = clock(audio.currentTime);
    $('duration').textContent = clock(audio.duration);
  }
  scrub.oninput = () => {
    if (!scrub.disabled) audio.currentTime = Number(scrub.value);
    progress();
  };
  audio.ontimeupdate = audio.ondurationchange = progress;

  function status() {
    const playing = !audio.paused && !audio.error;
    const title = playing ? 'Pause' : 'Play';
    $('listen').title = title;
    $('listen').setAttribute('aria-label', title);
    $('play-icon').setAttribute('d', playing ? 'M5 4h5v16H5ZM14 4h5v16h-5Z' : 'M6 3 21 12 6 21Z');
    $('signal').textContent = playing ? 'ON AIR' : queue.current ? 'PAUSED' : 'OFF AIR';
    panel.classList.toggle('on-air', playing);
    for (const button of switches) {
      button.classList.toggle('on-air', playing);
      button.title = playing ? 'Now playing · ' + queue.current.title : 'Valley Radio (I)';
    }
  }

  async function play() {
    const request = url;
    try {
      await audio.play();
    } catch (err) {
      if (url !== request || err.name === 'AbortError') return;
      message(err.name === 'NotAllowedError' ? 'Press play to start listening.' : 'This file cannot play here. Try an MP3 or WAV file.');
      status();
    }
  }
  function playPause() {
    if (!audio.paused) audio.pause();
    else if (queue.current) play();
  }

  function tune(start) {
    audio.pause();
    if (url) URL.revokeObjectURL(url);
    url = null;
    if (queue.current) {
      url = URL.createObjectURL(queue.current.file);
      audio.src = url;
    } else {
      audio.removeAttribute('src');
    }
    audio.load();
    $('track-title').textContent = (queue.current || feature).title;
    $('track-credit').textContent = (queue.current || feature).artist;
    renderTracks();
    status();
    progress();
    if (start && url) play();
  }

  function advance(direction) {
    queue.step(direction);
    tune(true);
  }
  $('listen').onclick = playPause;
  $('previous').onclick = () => advance(-1);
  $('next').onclick = () => advance(1);
  $('shuffle').onclick = e => {
    queue.shuffled = !queue.shuffled;
    queue.select(queue.index);
    e.currentTarget.setAttribute('aria-pressed', String(queue.shuffled));
  };
  $('repeat').onclick = e => {
    audio.loop = !audio.loop;
    e.currentTarget.setAttribute('aria-pressed', String(audio.loop));
  };
  audio.onplay = audio.onpause = status;
  audio.onerror = () => {
    if (!url || !audio.error) return;
    status();
    message('This file cannot play here. Try an MP3 or WAV file.');
  };
  audio.onended = () => {
    if (queue.items.length > 1) advance(1);
    else if (queue.current) {
      audio.currentTime = 0;
      play();
    }
  };
  function setLevel() {
    audio.volume = Number(volume.value) / 100;
    $('radio-level').textContent = volume.value + '%';
  }
  try { volume.value = localStorage.getItem('cp2.radio.volume') ?? '40'; } catch {}
  volume.oninput = setLevel;
  volume.onchange = () => {
    try { localStorage.setItem('cp2.radio.volume', volume.value); } catch {}
  };
  setLevel();
  renderTracks();
  if (new URLSearchParams(location.search).get('radio') === '1') toggle();
  return panel;
}
