// Starts the offline worker and offers a refresh when a new version is ready.
{
'use strict';
const sw = navigator.serviceWorker;
function offer(worker) {
  if (document.getElementById('update')) return;
  const bar = document.createElement('div');
  bar.id = 'update'; bar.setAttribute('role', 'status');
  bar.innerHTML = '<span>New version ready</span><button type="button">Update</button>';
  bar.querySelector('button').addEventListener('click', () => {
    sw.addEventListener('controllerchange', () => location.reload(), {once: true});
    worker.postMessage({type: 'update'});
  });
  document.body.append(bar);
}
if (sw) addEventListener('load', async () => {
  try {
    const reg = await sw.register('sw.js', {updateViaCache: 'none'});
    // "controller" is empty on the very first visit, when there is nothing to update.
    const ready = () => { if (reg.waiting && sw.controller) offer(reg.waiting); };
    ready();
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', ready));
    (await sw.ready).active.postMessage({type: 'fonts', urls: performance.getEntriesByType('resource').map(r => r.name).filter(u => u.startsWith('https://fonts.'))});
    let last = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - last > 36e5) { last = Date.now(); reg.update().catch(() => {}); }
    });
  } catch (e) { console.warn('Offline mode is off:', e); }
});
}
