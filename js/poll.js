// poll.js — poll/question model + result aggregation. No I/O here.

import { cryptoRandom, genRoomCode } from './store.js';

export const QUESTION_TYPES = {
  choice: 'Multiple choice',
  truefalse: 'True / False',
  rating: 'Rating scale',
};

export function newSession() {
  const id = 's_' + cryptoRandom(10);
  return {
    id,
    roomId: genRoomCode(),
    title: 'Untitled poll',
    mode: 'synced', // 'synced' | 'selfpaced'
    questions: [newQuestion('choice')],
    // runtime
    started: false,
    currentIndex: 0,
    locked: false,
    revealed: false,
    ended: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function newQuestion(type = 'choice') {
  const base = { id: 'q_' + cryptoRandom(8), type, prompt: '' };
  if (type === 'choice') return { ...base, options: ['', ''], multi: false };
  if (type === 'truefalse') return { ...base, options: ['True', 'False'] };
  if (type === 'rating') return { ...base, scaleMax: 5 };
  return base;
}

// Options used for tallying (truefalse has fixed labels).
export function optionsFor(q) {
  if (q.type === 'truefalse') return ['True', 'False'];
  if (q.type === 'choice') return q.options;
  return [];
}

export function questionIsValid(q) {
  if (!q.prompt.trim()) return false;
  if (q.type === 'choice') {
    const opts = q.options.map((o) => o.trim()).filter(Boolean);
    return opts.length >= 2;
  }
  return true;
}

export function sessionIsValid(s) {
  return s.questions.length > 0 && s.questions.every(questionIsValid);
}

// ---- Aggregation ----

// Number of distinct devices that answered a question.
export function responseCount(answersForQ) {
  return answersForQ ? Object.keys(answersForQ).length : 0;
}

// Choice / true-false → bars per option.
export function aggregateChoice(q, answersForQ) {
  const options = optionsFor(q);
  const counts = new Array(options.length).fill(0);
  let total = 0; // total selections (multi can exceed responders)
  const values = answersForQ ? Object.values(answersForQ) : [];
  for (const v of values) {
    const picks = Array.isArray(v) ? v : [v];
    for (const idx of picks) {
      if (typeof idx === 'number' && idx >= 0 && idx < counts.length) {
        counts[idx]++;
        total++;
      }
    }
  }
  const max = Math.max(0, ...counts);
  const responders = values.length;
  return {
    responders,
    total,
    bars: options.map((label, i) => ({
      label,
      count: counts[i],
      pct: total > 0 ? Math.round((counts[i] / total) * 100) : 0,
      winner: counts[i] === max && max > 0,
    })),
  };
}

// Rating → average + distribution across 1..scaleMax.
export function aggregateRating(q, answersForQ) {
  const max = q.scaleMax || 5;
  const counts = new Array(max).fill(0); // index 0 => value 1
  let sum = 0;
  let n = 0;
  const values = answersForQ ? Object.values(answersForQ) : [];
  for (const v of values) {
    const val = Number(v);
    if (Number.isFinite(val) && val >= 1 && val <= max) {
      counts[val - 1]++;
      sum += val;
      n++;
    }
  }
  const peak = Math.max(0, ...counts);
  return {
    responders: n,
    avg: n > 0 ? sum / n : 0,
    bars: counts.map((count, i) => ({
      label: String(i + 1),
      count,
      pct: n > 0 ? Math.round((count / n) * 100) : 0,
      winner: count === peak && peak > 0,
    })),
  };
}

export function aggregate(q, answersForQ) {
  if (q.type === 'rating') return { kind: 'rating', ...aggregateRating(q, answersForQ) };
  return { kind: 'choice', ...aggregateChoice(q, answersForQ) };
}
