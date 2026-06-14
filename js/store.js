// store.js — localStorage persistence.
// Host owns session definitions + runtime state + the answer tally.
// Participants store only the room id and the answers they submitted.

const K = {
  deviceId: 'lp.deviceId',
  index: 'lp.index', // array of session ids (host)
  session: (id) => `lp.session.${id}`, // full host session (def + runtime)
  answers: (id) => `lp.answers.${id}`, // host tally: { [questionId]: { [deviceId]: value } }
  joined: (roomId) => `lp.joined.${roomId}`, // participant: { answers: {qid: value}, ts }
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('localStorage write failed', e);
  }
}

// ---- Anonymous-but-stable device id (used only for dedup) ----
export function getDeviceId() {
  let id = read(K.deviceId, null);
  if (!id) {
    id = 'd_' + cryptoRandom(10);
    write(K.deviceId, id);
  }
  return id;
}

// ---- Host: session index ----
export function listSessions() {
  const ids = read(K.index, []);
  return ids
    .map((id) => read(K.session(id), null))
    .filter(Boolean)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function getSession(id) {
  return read(K.session(id), null);
}

export function saveSession(session) {
  session.updatedAt = Date.now();
  write(K.session(session.id), session);
  const ids = read(K.index, []);
  if (!ids.includes(session.id)) {
    ids.push(session.id);
    write(K.index, ids);
  }
  return session;
}

export function deleteSession(id) {
  const ids = read(K.index, []).filter((x) => x !== id);
  write(K.index, ids);
  localStorage.removeItem(K.session(id));
  localStorage.removeItem(K.answers(id));
}

// ---- Host: answer tally ----
export function getAnswers(sessionId) {
  return read(K.answers(sessionId), {});
}

export function saveAnswers(sessionId, answers) {
  write(K.answers(sessionId), answers);
}

// Record one answer idempotently (keyed by question + device). Returns true if changed.
export function recordAnswer(sessionId, questionId, deviceId, value) {
  const answers = getAnswers(sessionId);
  if (!answers[questionId]) answers[questionId] = {};
  const prev = answers[questionId][deviceId];
  if (JSON.stringify(prev) === JSON.stringify(value)) return false;
  answers[questionId][deviceId] = value;
  saveAnswers(sessionId, answers);
  return true;
}

// ---- Participant: per-room local record ----
export function getJoined(roomId) {
  return read(K.joined(roomId), { answers: {}, ts: 0 });
}
export function setJoinedAnswer(roomId, questionId, value) {
  const rec = getJoined(roomId);
  rec.answers[questionId] = value;
  rec.ts = Date.now();
  write(K.joined(roomId), rec);
}

// ---- ids ----
export function cryptoRandom(len = 8) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, len);
}

// Short, human-typable room/join code. Avoids ambiguous chars (0/O, 1/I/L).
export function genRoomCode(len = 6) {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}
