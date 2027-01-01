export const presets = [
  { id: 'aj', title: 'Aj Sonibar', artist: 'Rupa Biswas', pattern: /\ba{1,2}j\s*sh?[oa]nibar\b/i },
  { id: 'black', title: 'Back in Black', artist: 'AC/DC', pattern: /\bback\s*in\s*black\b/i },
  { id: 'loser', title: 'Loser', artist: 'Your version', pattern: /^(?:\d+\s+)?loser$/i }
];

export function song(file, preset = null) {
  const name = file.name.replace(/\.[^.]+$/, '').replaceAll('_', ' ').trim();
  const slot = preset || presets.find(item => item.pattern.test(name.replace(/[^a-z0-9]+/gi, ' ').trim()));
  if (slot) return { id: slot.id, title: slot.title, artist: slot.artist, file };
  return { id: JSON.stringify([file.name, file.size, file.lastModified]), file, title: name || file.name, artist: 'My playlist' };
}

export function clock(t) {
  const seconds = Number.isFinite(t) && t > 0 ? Math.floor(t) : 0;
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

// Keep the listening order separate so shuffle visits every song before recycling.
export class Playlist {
  items = [];
  index = -1;
  shuffled = false;
  upcoming = [];
  history = [];

  get current() { return this.items[this.index]; }

  add(files, featured = null) {
    let firstNew = -1;
    for (const file of files) {
      let entry = song(file, featured);
      if (this.items.some(item => item.id === entry.id)) {
        if (featured) continue;
        if (this.items.some(item => item.file.name === file.name && item.file.size === file.size &&
            item.file.lastModified === file.lastModified)) continue;
        entry = { ...entry, id: JSON.stringify([file.name, file.size, file.lastModified]), title: file.name };
      }
      this.items.push(entry);
      if (firstNew < 0) firstNew = this.items.length - 1;
    }
    if (firstNew >= 0) this.select(this.index < 0 || featured ? firstNew : this.index);
    return firstNew;
  }

  remove(index) {
    if (!this.items[index]) return;
    this.items.splice(index, 1);
    this.select(this.index > index ? this.index - 1 : Math.min(this.index, this.items.length - 1));
  }

  select(index) {
    this.index = index;
    this.history = [];
    this.upcoming = [];
  }

  step(direction) {
    const n = this.items.length;
    if (n < 2) return;
    if (!this.shuffled) {
      this.index = (this.index + direction + n) % n;
    } else if (direction < 0) {
      if (!this.history.length) return;
      this.upcoming.push(this.index);
      this.index = this.history.pop();
    } else {
      if (!this.upcoming.length) {
        this.upcoming = this.items.map((_, i) => i).filter(i => i !== this.index);
        for (let i = this.upcoming.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [this.upcoming[i], this.upcoming[j]] = [this.upcoming[j], this.upcoming[i]];
        }
      }
      this.history.push(this.index);
      if (this.history.length > n) this.history.shift();
      this.index = this.upcoming.pop();
    }
  }
}

// A single local snapshot is changed atomically. Opening the DB never enables saving.
export async function openShelf() {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('cp2-radio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('library');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Storage blocked'));
    request.onsuccess = () => resolve(request.result);
  });
  db.onversionchange = () => db.close();
  return {
    read: () => transaction(false),
    write: items => transaction(true, items),
    clear: () => transaction(true)
  };

  function transaction(write, items) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('library', write ? 'readwrite' : 'readonly');
      const store = tx.objectStore('library');
      const request = !write ? store.get('songs') : items ? store.put(items, 'songs') : store.delete('songs');
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  }
}
