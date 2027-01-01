import assert from 'node:assert/strict';
import { Playlist, clock, song, presets } from '../src/playlist.js';

const files = ['Opening Song.mp3', 'Second_track.wav', 'Third.m4a', 'Fourth.flac']
  .map((name, i) => ({ name, size: 500 + i, lastModified: 1000 }));
assert.equal(song(files[1]).title, 'Second track');
assert.equal(song(files[0], presets[0]).artist, 'Rupa Biswas');
assert.equal(clock(NaN), '0:00');
assert.equal(clock(Infinity), '0:00');
assert.equal(clock(120.8), '2:00');
assert.equal(clock(3599), '59:59');

const q = new Playlist();
q.step(1);
assert.equal(q.current, undefined);
q.add(files.slice(0, 2));
q.step(-1);
assert.equal(q.current.file, files[1]);
assert.equal(q.add(files), 2);
assert.equal(q.add(files), -1);
assert.equal(q.current.file, files[1]);
q.step(1);
assert.equal(q.current.file, files[2]);
q.remove(0);
assert.equal(q.current.file, files[2]);
q.remove(q.index);
assert.equal(q.current.file, files[3]);
q.step(1);
assert.equal(q.current.file, files[1]);
q.add([files[0]], presets[0]);
assert.equal(q.current.title, 'Aj Sonibar');
assert.equal(q.add([files[1]], presets[0]), -1);
q.shuffled = true;
const seen = new Set([q.current.id]);
for (let i = 1; i < q.items.length; i++) {
  q.step(1);
  seen.add(q.current.id);
}
assert.equal(seen.size, q.items.length);
const last = q.current;
q.step(-1);
assert.notEqual(q.current, last);
q.step(1);
assert.equal(q.current, last);
while (q.items.length) {
  q.remove(q.index);
  q.step(1);
  if (q.items.length) assert.ok(q.current);
}
assert.equal(q.index, -1);
q.add([files[3]], presets[0]);
q.step(1);
assert.equal(q.current.file, files[3]);
const all = new Playlist();
all.add(['Rupa Biswas - Aj Sonibar.mp3','AC_DC - Back in Black.flac','Loser.m4a'].map(name=>({name})));
assert.deepEqual(all.items.map(x=>x.id),['aj','black','loser']);
assert.equal(all.items[1].artist,'AC/DC');
assert.equal(all.items[2].artist,'Your version');
assert.equal(all.add([{name:'Loser.m4a'}]),-1);
assert.equal(song({name:'A graceful loser.ogg'}).artist,'My playlist');
assert.equal(song(files[1],presets[1]).title,'Back in Black');
console.log('Valley Radio playlist checks passed');
