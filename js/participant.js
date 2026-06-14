// participant.js — phone/guest view. Anonymous; joins a room, renders the
// current (synced) or all (self-paced) questions, submits answers over WebRTC,
// and re-syncs its stored answers on (re)connect.

import { getDeviceId, getJoined, setJoinedAnswer } from './store.js';
import { optionsFor } from './poll.js';
import { connect } from './net.js';
import { h, mount, toast, setBanner } from './ui.js';

export async function renderParticipant(roomId) {
  if (!roomId) { location.hash = '#/'; return {}; }
  const deviceId = getDeviceId();
  const stored = getJoined(roomId); // { answers: {qid: value}, ts }

  let state = null; // latest snapshot from host
  let hostPresent = false;

  const net = connect(roomId, {
    onPeerJoin: () => { hostPresent = true; setBanner('Connected', 'good'); resendAnswers(); render(); },
    onPeerLeave: () => { hostPresent = net.peerCount() > 0; if (!hostPresent) setBanner('Host disconnected — waiting…', 'warn'); render(); },
  });

  net.onState((data) => { state = data; render(); });
  net.onAck((data) => { /* receipt; UI already reflects local selection */ });

  setBanner('Connecting…', 'warn');

  function resendAnswers() {
    for (const [questionId, value] of Object.entries(stored.answers)) {
      net.sendAnswer({ deviceId, questionId, value });
    }
  }

  function submit(question, value) {
    stored.answers[question.id] = value;
    setJoinedAnswer(roomId, question.id, value);
    net.sendAnswer({ deviceId, questionId: question.id, value });
    toast('Answer submitted');
    render();
  }

  // ---- question renderers ----
  function questionCard(q, { locked }) {
    const mine = stored.answers[q.id];
    const answered = mine !== undefined;
    const body = [];

    if (q.type === 'rating') {
      const max = q.scaleMax || 5;
      body.push(h('.rating-row', {},
        Array.from({ length: max }, (_, i) => i + 1).map((n) =>
          h('button.rating-btn' + (mine === n ? '.selected' : ''), {
            disabled: locked,
            onclick: () => submit(q, n),
          }, String(n)))
      ));
    } else {
      // choice or truefalse
      const opts = optionsFor(q);
      if (q.type === 'choice' && q.multi) {
        const sel = new Set(Array.isArray(mine) ? mine : []);
        body.push(
          h('.choice-grid', {}, opts.map((label, i) =>
            h('button.choice' + (sel.has(i) ? '.selected' : ''), {
              disabled: locked,
              onclick: () => { sel.has(i) ? sel.delete(i) : sel.add(i); rerenderMulti(q, sel, locked); },
            }, h('span.key', {}, sel.has(i) ? '✓' : ''), h('span', {}, label)))),
          h('.center', { style: { marginTop: '14px' } },
            h('button.btn.btn-primary.btn-lg', {
              disabled: locked || sel.size === 0,
              onclick: () => submit(q, [...sel].sort((a, b) => a - b)),
            }, 'Submit'))
        );
      } else {
        const letters = 'ABCDEFGHIJ';
        body.push(h('.choice-grid', {}, opts.map((label, i) =>
          h('button.choice' + (mine === i ? '.selected' : ''), {
            disabled: locked,
            onclick: () => submit(q, i),
          }, h('span.key', {}, letters[i] || String(i + 1)), h('span', {}, label)))));
      }
    }

    return h('.card.q-display', { dataset: { qid: q.id } },
      h('.q-prompt', {}, q.prompt),
      ...body,
      answered && !(q.type === 'choice' && q.multi)
        ? h('.submitted-badge', {}, '✓ Submitted — tap another option to change')
        : (answered ? h('.submitted-badge', {}, '✓ Submitted') : null),
      locked ? h('.hint.center', { style: { marginTop: '10px' } }, '🔒 Answers are locked') : null
    );
  }

  // Local-only re-render for multi-select toggles (don't submit until button).
  function rerenderMulti(q, sel, locked) {
    const card = document.querySelector(`.q-display[data-qid="${q.id}"]`);
    if (!card) return;
    // temporarily stash selection so questionCard reflects it without submit
    const prev = stored.answers[q.id];
    stored.answers[q.id] = [...sel];
    const fresh = questionCard(q, { locked });
    if (prev === undefined) delete stored.answers[q.id]; else stored.answers[q.id] = prev;
    card.replaceWith(fresh);
  }

  function render() {
    const header = h('.topbar', {},
      h('span.brand', {}, '📊 Live Polling'),
      h('.spacer'),
      hostPresent ? h('span.pill.live', {}, h('span.dot'), 'Connected')
                  : h('span.pill.off', {}, h('span.dot'), 'Connecting…')
    );

    if (!state) {
      mount(header, h('.card.empty', {},
        h('h2', {}, hostPresent ? 'Waiting for the host…' : 'Connecting to room ' + roomId),
        h('p.muted', {}, 'This can take a few seconds. Keep this page open.')));
      return;
    }

    if (state.ended) {
      mount(header, h('.card.empty', {},
        h('h2', {}, 'This poll has ended'),
        h('p.muted', {}, 'Thanks for participating!')));
      return;
    }

    if (state.mode === 'synced') {
      const q = state.question;
      if (!q) {
        mount(header, h('.card.empty', {}, h('h2', {}, 'Waiting for the next question…')));
        return;
      }
      mount(header,
        h('.center.q-counter', {}, `Question ${(state.currentIndex ?? 0) + 1} of ${state.total ?? '?'}`),
        questionCard(q, { locked: !!state.locked })
      );
    } else {
      // self-paced: render all questions
      mount(header,
        h('h2', {}, state.title || 'Poll'),
        h('p.muted', {}, 'Answer the questions below — you can change answers any time.'),
        h('.stack', {}, (state.questions || []).map((q) => questionCard(q, { locked: false })))
      );
    }
  }

  render();

  return {
    destroy() { net.leave(); setBanner(null); },
  };
}
