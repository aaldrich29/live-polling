// host.js — host-side views: home, editor, present/dashboard.

import {
  listSessions, getSession, saveSession, deleteSession,
  getAnswers, recordAnswer,
} from './store.js';
import {
  newSession, newQuestion, optionsFor, sessionIsValid, questionIsValid,
  aggregate, responseCount, QUESTION_TYPES,
} from './poll.js';
import { connect } from './net.js';
import { qrImage, joinUrl } from './qr.js';
import { h, mount, toast, setBanner, barChart, ratingSummary } from './ui.js';

function topbar(...right) {
  return h('.topbar', {},
    h('a.brand', { href: '#/', style: { textDecoration: 'none', color: 'inherit' } }, '📊 Live Polling'),
    h('.spacer'),
    ...right
  );
}

// ============================ HOME ============================

export async function renderHome() {
  const sessions = listSessions();
  mount(
    topbar(),
    h('.row.wrap', { style: { marginBottom: '20px' } },
      h('h1', { style: { margin: 0 } }, 'Your polls'),
      h('.spacer'),
      h('button.btn.btn-primary.btn-lg', { onclick: () => {
        const s = newSession();
        saveSession(s);
        location.hash = '#/edit/' + s.id;
      } }, '+ New poll')
    ),
    sessions.length === 0
      ? h('.card.empty', {},
          h('p', {}, 'No polls yet.'),
          h('p.muted', {}, 'Create a poll, then show the QR code so people can join from their phones.'))
      : h('.stack', {}, sessions.map(sessionRow))
  );
  return {};
}

function sessionRow(s) {
  const valid = sessionIsValid(s);
  return h('.session-item', {},
    h('div', { style: { flex: '1', minWidth: '0' } },
      h('h3', {}, s.title || 'Untitled poll'),
      h('.meta', {},
        `${s.questions.length} question${s.questions.length === 1 ? '' : 's'} · `,
        h('span.tag', {}, s.mode === 'synced' ? 'Synced' : 'Self-paced'),
        s.started ? ' · ' : '', s.started ? h('span.tag', {}, 'Live · ' + s.roomId) : ''
      )
    ),
    h('.btn-row',
      {},
      h('button.btn.btn-primary', {
        disabled: !valid,
        title: valid ? '' : 'Add a prompt and options first',
        onclick: () => { location.hash = '#/host/' + s.id; },
      }, 'Present'),
      h('button.btn', { onclick: () => { location.hash = '#/edit/' + s.id; } }, 'Edit'),
      h('button.btn.btn-danger', { onclick: () => {
        if (confirm('Delete this poll and its results?')) { deleteSession(s.id); renderHome(); }
      } }, 'Delete')
    )
  );
}

// ============================ EDITOR ============================

export async function renderEditor(id) {
  let s = getSession(id);
  if (!s) { location.hash = '#/'; return {}; }

  const persist = () => saveSession(s);

  function render() {
    mount(
      topbar(h('a.btn.btn-ghost', { href: '#/' }, '← Home')),
      h('.card', {},
        h('label', { for: 'title' }, 'Poll title'),
        h('input', { type: 'text', id: 'title', value: s.title,
          placeholder: 'e.g. Team retro',
          oninput: (e) => { s.title = e.target.value; persist(); } }),
        h('label', { for: 'mode', style: { marginTop: '14px' } }, 'How people answer'),
        h('select', { id: 'mode', onchange: (e) => { s.mode = e.target.value; persist(); render(); } },
          h('option', { value: 'synced', selected: s.mode === 'synced' }, 'Synced — you advance everyone one question at a time'),
          h('option', { value: 'selfpaced', selected: s.mode === 'selfpaced' }, 'Self-paced — people answer all questions at once')
        )
      ),
      h('.stack', {}, s.questions.map((q, i) => questionEditor(q, i))),
      h('.btn-row', { style: { marginTop: '8px' } },
        h('button.btn', { onclick: () => { s.questions.push(newQuestion('choice')); persist(); render(); } }, '+ Add question')
      ),
      h('.card', { style: { marginTop: '20px', position: 'sticky', bottom: '0' } },
        h('.row.wrap', {},
          h('span.hint', {}, sessionIsValid(s) ? 'Ready to present.' : 'Each question needs a prompt; multiple-choice needs at least 2 options.'),
          h('.spacer'),
          h('button.btn', { onclick: () => { location.hash = '#/'; } }, 'Save draft'),
          h('button.btn.btn-primary.btn-lg', {
            disabled: !sessionIsValid(s),
            onclick: () => { s.started = true; persist(); location.hash = '#/host/' + s.id; },
          }, 'Start session →')
        )
      )
    );
  }

  function questionEditor(q, i) {
    const head = h('.q-head', {},
      h('.q-num', {}, String(i + 1)),
      h('select', { onchange: (e) => { convertType(q, e.target.value); persist(); render(); }, style: { width: 'auto' } },
        ...Object.entries(QUESTION_TYPES).map(([val, label]) =>
          h('option', { value: val, selected: q.type === val }, label))
      ),
      h('.spacer'),
      i > 0 ? h('button.btn.btn-ghost', { title: 'Move up', onclick: () => { swap(i, i - 1); } }, '↑') : null,
      i < s.questions.length - 1 ? h('button.btn.btn-ghost', { title: 'Move down', onclick: () => { swap(i, i + 1); } }, '↓') : null,
      h('button.btn.btn-danger.btn-ghost', { title: 'Delete question', onclick: () => {
        s.questions.splice(i, 1);
        if (s.questions.length === 0) s.questions.push(newQuestion('choice'));
        persist(); render();
      } }, '✕')
    );

    const body = [
      h('input', { type: 'text', value: q.prompt, placeholder: 'Question prompt',
        oninput: (e) => { q.prompt = e.target.value; persist(); } }),
    ];

    if (q.type === 'choice') {
      body.push(
        ...q.options.map((opt, oi) => h('.opt-row', {},
          h('span.handle', {}, '○'),
          h('input', { type: 'text', value: opt, placeholder: `Option ${oi + 1}`,
            oninput: (e) => { q.options[oi] = e.target.value; persist(); } }),
          q.options.length > 2
            ? h('button.btn.btn-ghost', { title: 'Remove', onclick: () => { q.options.splice(oi, 1); persist(); render(); } }, '✕')
            : null
        )),
        h('.btn-row', { style: { marginTop: '8px' } },
          h('button.btn.btn-ghost', { onclick: () => { q.options.push(''); persist(); render(); } }, '+ Option'),
          h('label.row', { style: { gap: '6px', marginBottom: 0, cursor: 'pointer' } },
            h('input', { type: 'checkbox', checked: !!q.multi, style: { width: 'auto' },
              onchange: (e) => { q.multi = e.target.checked; persist(); } }),
            h('span', {}, 'Allow multiple selections'))
        )
      );
    } else if (q.type === 'truefalse') {
      body.push(h('.hint', {}, 'Answers: True / False'));
    } else if (q.type === 'rating') {
      body.push(
        h('label', { style: { marginTop: '8px' } }, 'Scale'),
        h('select', { style: { width: 'auto' }, onchange: (e) => { q.scaleMax = Number(e.target.value); persist(); } },
          h('option', { value: '5', selected: q.scaleMax === 5 }, '1 to 5'),
          h('option', { value: '10', selected: q.scaleMax === 10 }, '1 to 10'))
      );
    }

    return h('.q-editor', {}, head, ...body);
  }

  function convertType(q, type) {
    q.type = type;
    if (type === 'choice' && !Array.isArray(q.options)) q.options = ['', ''];
    if (type === 'choice' && q.options.length < 2) q.options = ['', ''];
    if (type === 'truefalse') q.options = ['True', 'False'];
    if (type === 'rating' && !q.scaleMax) q.scaleMax = 5;
    if (type === 'choice' && q.multi === undefined) q.multi = false;
  }

  function swap(a, b) {
    [s.questions[a], s.questions[b]] = [s.questions[b], s.questions[a]];
    persist(); render();
  }

  render();
  return {};
}

// ============================ PRESENT / DASHBOARD ============================

export async function renderPresent(id) {
  let s = getSession(id);
  if (!s) { location.hash = '#/'; return {}; }
  if (!s.started) { s.started = true; saveSession(s); }

  // Pre-build QR + join panel once (room id is stable across refresh).
  const url = joinUrl(s.roomId);
  const qrNode = await qrImage(url, 240);

  let peerCount = 0;
  const net = connect(s.roomId, {
    onPeerJoin: (peerId) => {
      peerCount = net.peerCount();
      net.sendState(buildState(s), peerId); // catch the newcomer up
      updateLiveBits();
    },
    onPeerLeave: () => { peerCount = net.peerCount(); updateLiveBits(); },
  });

  // Receive answers from participants.
  net.onAnswer((data, peerId) => {
    if (!data || typeof data !== 'object') return;
    const { deviceId, questionId, value } = data;
    if (!deviceId || !questionId) return;
    const q = s.questions.find((x) => x.id === questionId);
    if (!q) return;
    // Synced + locked: don't accept new answers for the active question.
    if (s.mode === 'synced' && s.locked && q.id === s.questions[s.currentIndex]?.id) return;
    const changed = recordAnswer(s.id, questionId, deviceId, value);
    net.sendAck({ questionId }, peerId);
    if (changed) updateResults();
  });

  setBanner(`Live · room ${s.roomId}`, 'good');

  function buildState(sess) {
    const common = { title: sess.title, mode: sess.mode, ended: sess.ended };
    if (sess.mode === 'synced') {
      const q = sess.questions[sess.currentIndex];
      return { ...common, currentIndex: sess.currentIndex, total: sess.questions.length,
        locked: sess.locked, question: q };
    }
    return { ...common, questions: sess.questions };
  }

  const broadcast = () => { saveSession(s); net.sendState(buildState(s)); };

  // --- partial updates that don't need a full rebuild ---
  function updateLiveBits() {
    const el = document.getElementById('peer-count');
    if (el) el.textContent = String(peerCount);
  }
  function updateResults() {
    const slot = document.getElementById('results-slot');
    if (slot) slot.replaceChildren(resultsFor(s.questions[s.currentIndex]));
    const rc = document.getElementById('resp-count');
    if (rc) {
      const a = getAnswers(s.id)[s.questions[s.currentIndex]?.id];
      rc.textContent = String(responseCount(a));
    }
  }

  function resultsFor(q) {
    if (!q) return h('div');
    const a = getAnswers(s.id)[q.id];
    const agg = aggregate(q, a);
    return agg.kind === 'rating' ? ratingSummary(agg) : barChart(agg.bars);
  }

  function joinPanel() {
    return h('.card.join-panel.side', {},
      h('.qr-box', {}, qrNode),
      h('p', { style: { margin: '14px 0 4px' } }, h('span.muted', {}, 'Join code')),
      h('.join-code', {}, s.roomId),
      h('p.join-url.muted', { style: { marginTop: '10px' } }, url),
      h('p', { style: { marginTop: '10px' } },
        h('span.pill.live', {}, h('span.dot'), h('span', {}, h('b', { id: 'peer-count' }, String(peerCount)), ' connected'))
      )
    );
  }

  // --- full render ---
  function render() {
    const q = s.questions[s.currentIndex];
    const total = s.questions.length;
    const answers = getAnswers(s.id);

    let main;
    if (s.mode === 'synced') {
      main = h('.present-main', {},
        h('.q-counter.center', {}, `Question ${s.currentIndex + 1} of ${total}`,
          s.locked ? h('span.tag', { style: { marginLeft: '8px' } }, '🔒 locked') : ''),
        h('.q-prompt.center', {}, q?.prompt || ''),
        h('.center', { style: { marginBottom: '10px' } },
          h('span.muted', {}, h('b', { id: 'resp-count' }, String(responseCount(answers[q?.id]))), ' responses')),
        s.revealed
          ? h('#results-slot', {}, resultsFor(q))
          : h('.empty', {}, h('p', {}, 'Results hidden.'), h('p.hint', {}, 'Press “Reveal results” when ready.')),
        h('.controls', {},
          h('button.btn', { disabled: s.currentIndex === 0, onclick: prev }, '← Prev'),
          h('button.btn', { onclick: toggleLock }, s.locked ? 'Unlock answers' : 'Lock answers'),
          h('button.btn.btn-primary', { onclick: toggleReveal }, s.revealed ? 'Hide results' : 'Reveal results'),
          h('button.btn', { disabled: s.currentIndex >= total - 1, onclick: next }, 'Next →'),
          h('button.btn.btn-ghost', { onclick: fullscreen }, '⛶ Fullscreen')
        )
      );
    } else {
      // self-paced: host churns through aggregated results
      main = h('.present-main', {},
        h('.q-counter.center', {}, `Reviewing ${s.currentIndex + 1} of ${total}`),
        h('.q-prompt.center', {}, q?.prompt || ''),
        h('.center', { style: { marginBottom: '10px' } },
          h('span.muted', {}, h('b', { id: 'resp-count' }, String(responseCount(answers[q?.id]))), ' responses')),
        h('#results-slot', {}, resultsFor(q)),
        h('.controls', {},
          h('button.btn', { disabled: s.currentIndex === 0, onclick: prev }, '← Prev'),
          h('button.btn', { disabled: s.currentIndex >= total - 1, onclick: next }, 'Next →'),
          h('button.btn.btn-ghost', { onclick: fullscreen }, '⛶ Fullscreen')
        )
      );
    }

    mount(
      topbar(
        h('span.pill', {}, s.mode === 'synced' ? 'Synced' : 'Self-paced'),
        s.ended ? h('span.pill.off', {}, h('span.dot'), 'Ended') : h('span.pill.live', {}, h('span.dot'), 'Live'),
        h('button.btn.btn-ghost', { onclick: endOrReopen }, s.ended ? 'Reopen' : 'End poll'),
        h('a.btn.btn-ghost', { href: '#/' }, 'Home')
      ),
      h('h2', {}, s.title || 'Untitled poll'),
      h('.present' + (document.fullscreenElement ? '.big' : ''), {},
        main,
        joinPanel()
      )
    );
  }

  // --- control handlers ---
  function next() { if (s.currentIndex < s.questions.length - 1) { s.currentIndex++; s.locked = false; broadcast(); render(); } }
  function prev() { if (s.currentIndex > 0) { s.currentIndex--; s.locked = false; broadcast(); render(); } }
  function toggleLock() { s.locked = !s.locked; broadcast(); render(); }
  function toggleReveal() { s.revealed = !s.revealed; saveSession(s); render(); } // reveal is host-only
  function endOrReopen() {
    s.ended = !s.ended;
    if (s.ended) s.locked = true;
    broadcast(); render();
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {}
    render();
  }

  document.addEventListener('fullscreenchange', render);

  render();
  // Announce current state to anyone already waiting.
  net.sendState(buildState(s));

  return {
    destroy() {
      document.removeEventListener('fullscreenchange', render);
      net.leave();
      setBanner(null);
    },
  };
}
