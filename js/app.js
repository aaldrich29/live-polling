// app.js — bootstrap + hash router. Mounts one view at a time and tears down
// the previous view's network connection on navigation.

import { renderHome, renderEditor, renderPresent } from './host.js';
import { renderParticipant } from './participant.js';
import { mount, h, setBanner } from './ui.js';

let current = null; // { destroy?() }

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [route, arg] = raw.split('/');
  return { route: route || '', arg: arg || '' };
}

async function navigate() {
  // Tear down previous view (closes WebRTC room, timers, etc.)
  if (current && typeof current.destroy === 'function') {
    try { current.destroy(); } catch (e) { console.warn(e); }
  }
  current = null;
  setBanner(null);

  const { route, arg } = parseHash();
  try {
    if (route === '' || route === 'home') current = await renderHome();
    else if (route === 'edit') current = await renderEditor(arg);
    else if (route === 'host') current = await renderPresent(arg);
    else if (route === 'join') current = await renderParticipant(arg);
    else { location.hash = '#/'; return; }
  } catch (e) {
    console.error(e);
    mount(
      h('.topbar', {}, h('span.brand', {}, '📊 Live Polling')),
      h('.card.error-box', {},
        h('h2', {}, 'Something went wrong'),
        h('p', {}, String(e && e.message || e)),
        h('a.btn', { href: '#/' }, 'Back to home')
      )
    );
  }
}

window.addEventListener('hashchange', navigate);
window.addEventListener('load', () => {
  if (!location.hash) location.hash = '#/';
  navigate();
});
