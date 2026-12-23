/**
 * ArtFiles — A second copy of every picture, kept as ordinary files.
 * iOS may empty web storage when the device runs low on space; files in the
 * app's own folder stay. Gallery writes here after each database change and
 * rebuilds an emptied database from it. Inert in a browser, which has no fs.
 *
 *   index.json                       what exists, without any pixels
 *   art/<id>/<generation>.json       one saved picture
 *   desk/<key>/<generation>.json     one unfinished picture (autosave)
 *   early/<launch>/<generation>.json one drawn before the desks could be read
 *   …/<generation>.<n>.txt           its large images, one file each
 *
 * A generation's .json is written after its images and the index after that,
 * so an interrupted write leaves the previous generation in charge.
 */
window.ArtFiles = (function () {
  'use strict';

  const VERSION = 1;
  const INDEX = 'index.json';
  const INDEX_NEXT = 'index.next.json';
  // Records reach 12-16 MB and each write copies its text across the native
  // bridge, so longer strings than this travel alone, one at a time.
  const PART_LENGTH = 65536;
  // When a desk file couldn't be read, so nobody knows how new it is. Later than
  // any date, which makes Gallery ask for that desk before trusting its own.
  const UNKNOWN = '~';

  function folderOf(kind, name) {
    return kind + '/' + String(name).replace(/[^\w-]/g, '_');   // desk keys contain ':'
  }

  function generationOf(fileName) {
    const match = /^(\d+)\.(?:json|\d+\.txt)$/.exec(fileName);
    return match ? Number(match[1]) : null;
  }

  function split(record) {
    const parts = [];
    const slim = JSON.stringify(record, (key, value) => {
      if (typeof value !== 'string' || value.length < PART_LENGTH) return value;
      let part = parts.indexOf(value);
      if (part === -1) part = parts.push(value) - 1;
      return { $part: part };
    });
    return { slim, parts };
  }

  function join(value, parts) {
    if (!value || typeof value !== 'object') return value;
    if (Number.isInteger(value.$part)) return parts[value.$part];
    for (const key of Object.keys(value)) value[key] = join(value[key], parts);
    return value;
  }

  function create(fs) {
    let index = null;        // null until it has been read; see ready()
    let working = false;
    const queue = [];
    const idleWaiters = [];

    // ─── One operation at a time ─────────────────────────────
    /** A waiting job is replaced by a newer one with the same key, and its
        callers then hear about the newer one. */
    function enqueue(key, run) {
      return new Promise((resolve, reject) => {
        const job = { key, run, callers: [{ resolve, reject }] };
        const stale = key ? queue.findIndex((other) => other.key === key) : -1;
        if (stale !== -1) job.callers.unshift(...queue.splice(stale, 1)[0].callers);
        queue.push(job);
        if (!working) drain();
      });
    }

    async function drain() {
      working = true;
      while (queue.length) {
        const job = queue.shift();
        try {
          const value = await job.run();
          job.callers.forEach((caller) => caller.resolve(value));
        } catch (error) {
          job.callers.forEach((caller) => caller.reject(error));
        }
      }
      working = false;
      idleWaiters.splice(0).forEach((resolve) => resolve());
    }

    /** Resolves once nothing is waiting to be written. */
    function idle() {
      return working ? new Promise((resolve) => idleWaiters.push(resolve)) : Promise.resolve();
    }

    // ─── Index ───────────────────────────────────────────────
    async function readIndex(path) {
      // A read error must stop here: "cannot read" is not "nothing there", and
      // writing a fresh index over an unreadable one would orphan every picture
      const text = await fs.read(path);
      if (typeof text !== 'string') return null;
      try {
        const data = JSON.parse(text);
        if (data?.version === VERSION && data.art && data.desk) return data;
      } catch { /* damaged */ }
      console.warn('Art file index is damaged:', path);
      return null;
    }

    async function ready() {
      if (index) return index;
      // A native rename may delete the old name first, leaving only the new file
      const found = await readIndex(INDEX) || await readIndex(INDEX_NEXT) ||
        { version: VERSION, lastId: 0, books: null, art: {}, desk: {} };
      found.early = found.early || {};
      for (const kind of ['art', 'desk', 'early']) await addUnlisted(found, kind);
      index = found;
      return index;
    }

    /** Pictures written just before a crash, or all of them if the index is lost. */
    async function addUnlisted(found, kind) {
      const listed = new Set(Object.keys(found[kind]).map((name) => folderOf(kind, name)));
      for (const folder of await listFolder(kind)) {
        const dir = kind + '/' + folder;
        // An id is taken even if its picture can't be read
        if (kind === 'art') found.lastId = Math.max(found.lastId || 0, Number(folder) || 0);
        if (listed.has(dir)) continue;
        const gens = generations(await listFolder(dir));
        // Nor may an unreadable desk pass for an empty one
        if (kind === 'desk' && gens.length) found.desk[folder.replace('_', ':')] = { gen: gens[0], prev: null, savedAt: '' };
        let newest = null;   // of those not known to be damaged
        let refused = false;
        for (const gen of gens) {
          let file = null;
          try {
            file = await readHeader(dir, gen);
            if (!file) continue;
          } catch { refused = true; }   // load() tries it again
          newest = newest || gen;
          if (!file) continue;
          // Whether it was in the Recycle Bin is unknown, so it comes back
          found[kind][file.key] = entryFor(kind, newest, null, { ...file.record, trashedAt: undefined });
          break;
        }
        if (kind === 'desk' && refused) {
          for (const entry of Object.values(found.desk)) if (entry.gen === newest) entry.savedAt = UNKNOWN;
        }
      }
    }

    function entryFor(kind, gen, prev, record) {
      return kind === 'art'
        ? { gen, prev, name: record.name, date: record.date, bookId: record.bookId, trashedAt: record.trashedAt }
        : { gen, prev, savedAt: record.savedAt || '' };
    }

    async function writeIndex(changes) {
      const next = { ...index, ...changes };
      await fs.write(INDEX_NEXT, JSON.stringify(next));
      await fs.rename(INDEX_NEXT, INDEX);
      index = next;
    }

    // ─── Generations ─────────────────────────────────────────
    /** Empty for a folder that isn't there. An error is a real one, and whoever
        decides what exists must stop at it, as in readIndex. */
    async function listFolder(dir) {
      // Accept bare names and full paths alike
      return (await fs.list(dir) || []).map((entry) => String(entry).split('/').pop());
    }

    function generations(names) {
      return names.filter((name) => name.endsWith('.json')).map(generationOf)
        .filter(Boolean).sort((a, b) => b - a);
    }

    // Both give null for a damaged file, which stays damaged, and reject if it
    // couldn't be read, which may work later.
    async function readHeader(dir, gen) {
      const text = await fs.read(dir + '/' + gen + '.json');
      try {
        const file = JSON.parse(text);
        if (file?.version === VERSION && file.record && Array.isArray(file.parts)) return file;
      } catch { /* damaged */ }
      return null;
    }

    async function readGeneration(dir, gen) {
      const file = await readHeader(dir, gen);
      if (!file) return null;
      const texts = [];
      for (let i = 0; i < file.parts.length; i++) {
        const text = await fs.read(dir + '/' + gen + '.' + i + '.txt');
        if (typeof text !== 'string' || text.length !== file.parts[i]) return null;
        texts.push(text);
      }
      return join(file.record, texts);
    }

    /** Remove some generations, each .json first: without it the rest is ignored. */
    async function removeFiles(dir, names) {
      const order = names.slice().sort((a, b) =>
        b.endsWith('.json') - a.endsWith('.json') || generationOf(a) - generationOf(b));
      for (const name of order) await fs.remove(dir + '/' + name);
    }

    /** Tidying up only: what stays behind is ignored, and removed another time. */
    async function sweep(dir, unwanted) {
      try {
        await removeFiles(dir, (await listFolder(dir)).filter(unwanted));
      } catch { /* later */ }
    }

    async function put(kind, name, record) {
      const { lastId, [kind]: entries } = await ready();
      const dir = folderOf(kind, name);
      const old = entries[name];
      // Time based, so it is also above any leftover an earlier crash left behind
      const gen = Math.max(Date.now(), (old?.gen || 0) + 1);
      const { slim, parts } = split(record);
      const ours = (file) => generationOf(file) === gen;
      try {
        for (let i = 0; i < parts.length; i++) await fs.write(dir + '/' + gen + '.' + i + '.txt', parts[i]);
        await fs.write(dir + '/' + gen + '.json',
          '{"version":' + VERSION + ',"key":' + JSON.stringify(name) +
          ',"parts":' + JSON.stringify(parts.map((part) => part.length)) + ',"record":' + slim + '}');
      } catch (error) {
        // Most likely a full disk: hand the space back
        await sweep(dir, ours);
        throw error;
      }
      await writeIndex({
        lastId: kind === 'art' ? Math.max(lastId || 0, name) : lastId,
        [kind]: { ...entries, [name]: entryFor(kind, gen, old?.gen, record) }
      });
      await sweep(dir, (file) =>
        generationOf(file) !== null && !ours(file) && generationOf(file) !== old?.gen);
    }

    async function drop(kind, name) {
      const entries = (await ready())[kind];
      const dir = folderOf(kind, name);
      const old = entries[name];
      const names = new Set((await listFolder(dir).catch(() => [])).filter((file) => generationOf(file) !== null));
      // In case the folder could not be listed
      [old?.prev, old?.gen].forEach((gen) => { if (gen) names.add(gen + '.json'); });
      await removeFiles(dir, [...names]);
      if (kind !== 'desk') await Promise.resolve(fs.remove(dir)).catch(() => {});   // the empty folder
      if (!old) return;
      const rest = { ...entries };
      delete rest[name];
      await writeIndex({ [kind]: rest });
    }

    /** The newest complete generation, or null when there is none. Rejects if a
        newer one than that can't be read now: an older one must not pass for it. */
    async function load(kind, name) {
      const entry = (await ready())[kind][name];
      const dir = folderOf(kind, name);
      let record = null;
      let found = null;
      for (const gen of generations(await listFolder(dir))) {
        record = await readGeneration(dir, gen);
        found = gen;
        if (record) break;
        console.warn('Skipping a damaged picture file:', dir, gen);
      }
      if (kind === 'art' && record) {
        // Binning and restoring only touch the index
        delete record.trashedAt;
        if (entry?.trashedAt) record.trashedAt = entry.trashedAt;
      }
      if (kind === 'desk' && entry && !(record && entry.gen === found && entry.savedAt === (record.savedAt || ''))) {
        await correctDesk(name, record && entryFor(kind, found, null, record));
      }
      return record;
    }

    /** The index named a damaged or unread desk file. Until it says what is really there,
        nobody would see that the picture in the database has no copy. */
    async function correctDesk(name, entry) {
      const desk = { ...index.desk };
      delete desk[name];
      if (entry) desk[name] = entry;
      try {
        await writeIndex({ desk });
      } catch { /* the next load tries again */ }
    }

    // ─── ArtMirror ───────────────────────────────────────────
    return {
      putAutosave: (key, record) => enqueue('desk:' + key, () => put('desk', key, record)),
      clearAutosave: (key) => enqueue('desk:' + key, () => drop('desk', key)),
      putEarly: (key, record) => enqueue('early:' + key, () => put('early', key, record)),
      clearEarly: (key) => enqueue('early:' + key, () => drop('early', key)),
      putArtwork: (record) => enqueue('art:' + record.id, () => put('art', record.id, record)),
      removeArtwork: (id) => enqueue('art:' + id, () => drop('art', id)),
      /** Record that a picture went into or out of the Recycle Bin, without rewriting it. */
      updateArtwork: ({ id, trashedAt }) => enqueue('meta:' + id, async () => {
        const { art } = await ready();
        if (art[id]) await writeIndex({ art: { ...art, [id]: { ...art[id], trashedAt } } });
      }),
      putBooks: (list) => enqueue('books', async () => {
        await ready();
        await writeIndex({ books: list });
      }),
      /** { lastId, books, artworks: [{ id, name, date, bookId, trashedAt }],
            autosaves: [{ key, savedAt }], early: [key] }; rejects if it cannot
          be read. */
      loadIndex: () => enqueue(null, async () => {
        const { lastId, books, art, desk, early } = await ready();
        return {
          lastId: lastId || 0,
          books: Array.isArray(books) ? books : [],
          artworks: Object.entries(art).map(([id, { name, date, bookId, trashedAt }]) => (
            { id: Number(id), name, date, bookId, trashedAt })),
          autosaves: Object.entries(desk).map(([key, { savedAt }]) => ({ key, savedAt })),
          early: Object.keys(early)
        };
      }),
      loadArtwork: (id) => enqueue(null, () => load('art', id)),
      loadAutosave: (key) => enqueue(null, () => load('desk', key)),
      loadEarly: (key) => enqueue(null, () => load('early', key)),
      idle
    };
  }

  return { create };
})();
