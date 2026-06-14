// ui.js — tiny DOM helpers + chart rendering. No app logic.

// h('button.btn-primary', { onclick }, 'Label')
export function h(spec, props = {}, ...children) {
  let tag = spec;
  let id = null;
  const classes = [];
  const m = spec.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i);
  if (m) {
    tag = m[1] || 'div';
    const rest = m[2] || '';
    for (const tok of rest.match(/[.#][\w-]+/g) || []) {
      if (tok[0] === '.') classes.push(tok.slice(1));
      else id = tok.slice(1);
    }
  }
  const node = document.createElement(tag);
  if (id) node.id = id;
  if (classes.length) node.classList.add(...classes);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className += ' ' + v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k in node && k !== 'list') node[k] = v;
    else node.setAttribute(k, v);
  }
  appendChildren(node, children);
  return node;
}

function appendChildren(node, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function mount(...children) {
  const app = document.getElementById('app');
  app.replaceChildren();
  appendChildren(app, children);
  return app;
}

export function toast(msg) {
  const t = h('.toast', {}, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 2100);
}

// Bottom connection banner. status: 'good' | 'warn' | 'bad' | null(hide)
export function setBanner(text, status) {
  const b = document.getElementById('conn-banner');
  if (!b) return;
  if (!text) {
    b.hidden = true;
    return;
  }
  b.hidden = false;
  b.textContent = text;
  b.className = 'conn-banner' + (status ? ' ' + status : '');
}

// Render a list of {label, count, pct, winner} as CSS bars.
export function barChart(bars, { showCounts = true } = {}) {
  return h(
    '.results',
    {},
    bars.map((b) =>
      h(
        '.bar-item',
        {},
        h(
          '.bar-label',
          {},
          h('span', {}, b.label || '—'),
          h('span.pct', {}, showCounts ? `${b.count} · ${b.pct}%` : `${b.pct}%`)
        ),
        h('.bar-track', {}, h('.bar-fill' + (b.winner ? '.winner' : ''), { style: { width: b.pct + '%' } }))
      )
    )
  );
}

export function ratingSummary(agg) {
  return h(
    '.results',
    {},
    h(
      '.rating-stat',
      {},
      h('span.big', {}, agg.responders ? agg.avg.toFixed(1) : '—'),
      h('span.muted', {}, 'average')
    ),
    barChart(agg.bars),
    h('.count-note.center', {}, `${agg.responders} response${agg.responders === 1 ? '' : 's'}`)
  );
}
