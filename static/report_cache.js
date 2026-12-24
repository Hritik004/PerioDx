// Unsaved reports live only in this browser (IndexedDB), one per tab.
const ReportCache = (() => {
  const MAX_AGE = 7 * 24 * 60 * 60 * 1000; // safety limit only; keep equal to app.py
  const tabId = sessionStorage.getItem('tabId') ||
    Date.now().toString(36) + Math.random().toString(36).slice(2);
  sessionStorage.setItem('tabId', tabId); // survives refresh, ends with the tab

  // Held while this page is open, so other tabs know not to delete our report.
  if (navigator.locks) {
    navigator.locks.request('tab-' + tabId, { mode: 'shared' }, () => new Promise(() => {}));
  }

  const dbReady = new Promise((resolve, reject) => {
    const open = indexedDB.open('periodx', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('reports');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });

  async function run(mode, action) {
    const db = await dbReady;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('reports', mode);
      const req = action(tx.objectStore('reports'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  const save = report => run('readwrite', s => s.put({ savedAt: Date.now(), ...report }, tabId));
  const remove = (id = tabId) => run('readwrite', s => s.delete(id));
  const clear = () => run('readwrite', s => s.clear());

  async function load() {
    const r = await run('readonly', s => s.get(tabId));
    if (r && Date.now() - r.savedAt >= MAX_AGE) { await remove(); return null; }
    return r || null;
  }

  // Delete expired reports, and reports left behind by closed tabs.
  async function purge() {
    const open = navigator.locks
      ? new Set((await navigator.locks.query()).held.map(l => l.name)) : null;
    for (const id of await run('readonly', s => s.getAllKeys())) {
      const r = await run('readonly', s => s.get(id));
      const closed = open && id !== tabId && !open.has('tab-' + id);
      if (closed || (r && Date.now() - r.savedAt >= MAX_AGE)) await remove(id);
    }
  }
  purge().catch(console.error);
  setInterval(() => purge().catch(console.error), 60 * 1000);

  // Logging out wipes every cached report.
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href="/logout"]');
    if (!link) return;
    e.preventDefault();
    clear().finally(() => { location.href = link.href; });
  });

  return { MAX_AGE, load, save, remove, clear };
})();
