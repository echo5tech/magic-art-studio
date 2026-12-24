/**
 * Native bridge: the only door between the web app and the iOS shell.
 *
 * Loaded before every other script. In a browser it is inert: isNative is
 * false, fs is null, promises reject and the rest does nothing. In the app
 * Capacitor has already injected window.Capacitor, so plugins are called by
 * name and no plugin JavaScript or bundler is needed.
 */
window.NativeBridge = (function () {
  const capacitor = window.Capacitor;
  const isNative = !!capacitor?.isNativePlatform?.() && typeof capacitor.nativePromise === 'function';

  // A misspelt plugin or method never settles on iOS, so every name used below
  // is checked against the Swift sources of the pinned versions.
  function call(plugin, method, options = {}) {
    if (!isNative) return Promise.reject(new Error('Native features need the app'));
    return capacitor.nativePromise(plugin, method, options);
  }

  /** For nice-to-haves: a failure must never disturb drawing. */
  function callQuietly(plugin, method, options) {
    if (isNative) call(plugin, method, options).catch(() => {});
  }

  function toBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // ─── File system ─────────────────────────────────────────
  // Library is kept by iOS and included in device backups; Library/Caches,
  // where shared copies go, is neither.
  const ROOT = { directory: 'LIBRARY' };
  const BACKUP = '.bak';

  function artPath(path) {
    if (path.startsWith('/') || path.split('/').includes('..')) throw new Error('Path outside the art folder: ' + path);
    return path ? 'art/' + path : 'art';
  }

  const isMissing = (error) => error?.code === 'OS-PLUG-FILE-0008';

  function createFs() {
    // One operation at a time: a read must not land halfway through a rename
    let queue = Promise.resolve();
    const serial = (operation) => (...args) => {
      const result = queue.then(() => operation(...args));
      queue = result.catch(() => {});
      return result;
    };

    const file = (method, options) => call('Filesystem', method, { ...ROOT, ...options });
    const move = (from, to) => file('rename', { from: artPath(from), to: artPath(to) });

    /** True if there was something there. */
    async function ifPresent(operation) {
      try {
        await operation;
        return true;
      } catch (error) {
        if (isMissing(error)) return false;
        throw error;
      }
    }

    async function readText(path) {
      let data = null;
      await ifPresent(file('readFile', { path: artPath(path), encoding: 'utf8' })
        .then(result => { data = result.data; }));
      return data;
    }

    const drop = (path) => ifPresent(file('deleteFile', { path: artPath(path) }));

    return {
      write: serial(async (path, text) => {
        await file('writeFile', { path: artPath(path), data: text, encoding: 'utf8', recursive: true });
      }),

      read: serial(async (path) => await readText(path) ?? await readText(path + BACKUP)),

      /**
       * Replaces an existing destination. The plugin would do that by deleting
       * the destination and then moving, and a kill in between loses both names
       * of the file. So the old file is set aside as "<to>.bak" first.
       *
       * Crash window: between the two moves there is no "<to>", only the whole
       * old "<to>.bak" and the whole new "<from>". read and list then answer
       * with the .bak, so callers see the old file and never a missing one.
       */
      rename: serial(async (from, to) => {
        const setAside = await ifPresent(move(to, to + BACKUP));
        try {
          await move(from, to);
        } catch (error) {
          if (setAside) await move(to + BACKUP, to);
          throw error;
        }
        await drop(to + BACKUP);
      }),

      // The .bak goes first, or a kill in between would bring the old file back
      remove: serial(async (path) => {
        await drop(path + BACKUP);
        await drop(path);
      }),

      list: serial(async (dir) => {
        let names = [];
        await ifPresent(file('readdir', { path: artPath(dir) })
          .then(result => { names = result.files.map(entry => entry.name); }));
        const visible = names.map(name => name.endsWith(BACKUP) ? name.slice(0, -BACKUP.length) : name);
        return [...new Set(visible)].sort();
      }),
    };
  }

  // ─── Sharing ─────────────────────────────────────────────
  const SHARE_FOLDER = { path: 'share', directory: 'CACHE' };

  function clearShared() {
    return call('Filesystem', 'rmdir', { ...SHARE_FOLDER, recursive: true }).catch(() => {});
  }

  // A shared copy must not outlive a drawing that has since been deleted
  if (isNative) clearShared();

  async function sharePNG(blob, title) {
    if (!isNative) throw new Error('Native features need the app');
    if (!blob?.size) throw new Error('There is no picture to share');
    // Cleared now rather than after sharing: another app may still be reading
    // the copy when the share sheet has already closed
    await clearShared();
    const name = String(title || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'Rainbow-Attic';
    const { uri } = await call('Filesystem', 'writeFile', {
      path: `${SHARE_FOLDER.path}/${name}.png`,
      directory: SHARE_FOLDER.directory,
      data: await toBase64(blob),
      recursive: true,
    });
    try {
      await call('Share', 'share', { title: title || 'Rainbow Attic', files: [uri] });
    } catch (error) {
      // The plugin has no code for this, only its message
      if (/cancel/i.test(error?.message || '')) throw new DOMException('Sharing was cancelled', 'AbortError');
      throw error;
    }
  }

  // ─── Photos ──────────────────────────────────────────────
  // PhotoPicker is our own plugin (native/ios/App/App/PhotoPickerPlugin.swift).
  // The web file input would offer the camera too.
  async function pickPhoto() {
    const photo = await call('PhotoPicker', 'pick');
    if (photo.cancelled) return null;
    const bytes = Uint8Array.from(atob(photo.data), char => char.charCodeAt(0));
    return new Blob([bytes], { type: photo.mimeType });
  }

  // ─── Screen ──────────────────────────────────────────────
  /** What iOS covers now: clock, camera, Live Activities. Rectangles in page px.
      The window event `takenareaschange` says that they changed. */
  async function takenAreas() {
    if (!isNative) return [];
    try {
      return (await call('ScreenAreas', 'taken')).areas || [];
    } catch { return []; }
  }

  // ─── Age range ───────────────────────────────────────────
  /**
   * Some places require apps to ask iOS for the age range of whoever uses them.
   * Everything here suits every age, so the answer changes nothing and is
   * dropped: it is not even returned. Elsewhere iOS would put a question in
   * front of a child, so it is asked only where iOS says it must be.
   */
  async function checkAgeRange() {
    if (!isNative) return;
    try {
      const { ageAssuranceRequired } = await call('AgeSignals', 'getRegulatoryRequirements');
      if (ageAssuranceRequired) await call('AgeSignals', 'requestAgeRange', { ageGates: [13, 16, 18] });
    } catch { /* before iOS 26.2 there is nothing to ask */ }
  }

  return {
    isNative,
    call,
    fs: isNative ? createFs() : null,
    sharePNG,
    pickPhoto,
    takenAreas,
    checkAgeRange,
    haptic(kind) {
      if (kind === 'success') callQuietly('Haptics', 'notification', { type: 'SUCCESS' });
      else callQuietly('Haptics', 'impact', { style: 'LIGHT' });
    },
    // The plugin names the background, not the text: DARK means light text
    setDarkChrome(isDark) {
      callQuietly('SystemBars', 'setStyle', { style: isDark ? 'DARK' : 'LIGHT' });
    },
  };
})();
