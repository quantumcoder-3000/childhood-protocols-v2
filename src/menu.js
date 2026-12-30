import { readSave, clearSave } from './save.js';
import { CHAPTER_INFO } from './state.js';

const $ = id => document.getElementById(id);
const button = $('btn-start-game');
const dialog = $('options');
const saved = readSave();
let playing = false;
if (saved) {
  $('playlabel').textContent = 'Continue';
  $('chapter').textContent = CHAPTER_INFO[saved.state.questState].title.toUpperCase();
}
$('screen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { $('loading').textContent = 'Use F11 for full screen in this browser.'; }
};
$('settings').onclick = () => dialog.showModal();
$('resume').onclick = () => dialog.close();
$('restart').hidden = !saved;
$('restart').onclick = () => {
  if (confirm('Erase this story checkpoint and start again?')) {
    clearSave();
    location.reload();
  }
};
for (const id of ['quality','weather']) {
  const picker = $(id);
  try { picker.value = localStorage.getItem('cp2.'+id) || picker.value; } catch {}
  picker.onchange = () => {
    try { localStorage.setItem('cp2.'+id,picker.value); } catch {}
  };
}
window.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !playing && !dialog.open && e.target === document.body) button.click();
});
$('drive').onclick = () => launch(true);
button.onclick = () => launch(false);
async function launch(drive) {
  if (button.disabled) return;
  button.disabled = $('drive').disabled = true;
  $('playlabel').textContent = 'Loading…';
  $('loading').textContent = 'Preparing the valley…';
  try {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const {loadPeople}=await import('./characters.js');
    await loadPeople();
    const { start } = await import('./main.js');
    await start(saved,drive);
    playing = true;
    $('resume').textContent = 'Resume';
    $('restart').hidden = false;
  } catch (err) {
    console.error(err);
    $('loading').textContent = 'Could not start the game. '+err.message+' • Reload to try again.';
    $('playlabel').textContent = 'Reload';
    button.disabled = $('drive').disabled = false;
    button.onclick = () => location.reload();
  }
};
