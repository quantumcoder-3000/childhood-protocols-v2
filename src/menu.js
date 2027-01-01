import { setupRadio } from './radio.js';
import { unlock } from './soundscape.js';
import { readSave, clearSave } from './save.js';
import { CHAPTER_INFO } from './state.js';

const $ = id => document.getElementById(id);
const button = $('btn-start-game');
const radio = setupRadio();
const dialog = $('options');
const stop=new URLSearchParams(location.search).get('visit');
const visit=['coast','mill','shore','apron','works','hangars','line','sonapur','tractors','fields','market','cycle','freight','depot','highway','bus'].includes(stop)||/^gaon(?:[1-9]|1[0-9]|2[0-4])$/.test(stop)?stop:null;
const saved=visit?null:readSave();
if(visit){
  $('playlabel').textContent='Visit '+({highway:'highway',bus:'bus stop',cycle:'cycle stand',market:'high street',freight:'freight yard',depot:'depot',mill:'factory',works:'steel works',shore:'beach',hangars:'Starbase',line:'workshop',sonapur:'Sonapur',fields:'fields',tractors:'farms',coast:'base',apron:'base'}[visit]||'village');
  $('chapter').textContent='FREE EXPLORE    /    STORY SAVE PAUSED';
}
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
for (const id of ['quality','weather','intensity','sfx','rays','blur']) {
  const picker = $(id);
  const check=picker.type==='checkbox';
  try {
    const value=localStorage.getItem('cp2.'+id);
    if(value!==null){if(check)picker.checked=value==='true';else picker.value=value;}
  }catch{}
  picker.onchange = () => {
    try { localStorage.setItem('cp2.'+id,check?String(picker.checked):picker.value); } catch {}
  };
}
const climate=$('weather');
function describe(){ $('climateOpen').textContent='Weather   ·   '+climate.selectedOptions[0].textContent; }
describe();climate.addEventListener('change',describe);
$('climateOpen').onclick=()=>{dialog.showModal();climate.focus();};
window.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !radio.open && !playing && !dialog.open && e.target === document.body) button.click();
});
$('drive').onclick = () => launch(true);
button.onclick = () => launch(false);
async function launch(drive) {
  if (button.disabled) return;
  try {unlock();}catch{}
  button.disabled = $('drive').disabled = true;
  $('playlabel').textContent = 'Loading…';
  $('loading').textContent = 'Preparing the valley…';
  try {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const {loadPeople}=await import('./characters.js');
    await loadPeople();
    const { start } = await import('./main.js');
    await start(saved,drive,visit);
    playing = true;
    $('resume').textContent = 'Resume';
    $('restart').hidden = !!visit;
  } catch (err) {
    console.error(err);
    $('loading').textContent = 'Could not start the game. '+err.message+' • Reload to try again.';
    $('playlabel').textContent = 'Reload';
    button.disabled = $('drive').disabled = false;
    button.onclick = () => location.reload();
  }
};
