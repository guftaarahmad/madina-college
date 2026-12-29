// Starts the worker (sw.js), which saves nothing, and closes an app left open after the site is turned off.
{
'use strict';
const HERE = new URL('./', location.href).href;
addEventListener('load', () => navigator.serviceWorker?.register('sw.js', {updateViaCache: 'none'}).catch(e => console.warn(e)));
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) return;
  // No answer means no internet, which is not a reason to close the app.
  const r = await fetch(HERE + 'manifest.webmanifest', {cache: 'no-store'}).catch(() => null);
  if (r?.status === 404) location.reload();
});
}
