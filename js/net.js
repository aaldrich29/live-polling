// net.js — Trystero wrapper. Peers find each other via public BitTorrent
// (WebTorrent) trackers, then all poll data flows directly peer-to-peer and
// end-to-end encrypted. One room == one session.
//
// Why "torrent" and not "nostr": the nostr strategy's public relays now widely
// reject anonymous posts (whitelist-only), so matchmaking silently fails. The
// torrent strategy was verified to pair peers reliably. If trackers ever get
// blocked on your network, swap the import below to 'trystero/mqtt' (also
// verified working) — no other code changes needed.

import { joinRoom, selfId } from 'trystero/torrent';

// Fixed so only this app's peers ever match each other.
export const APP_ID = 'live-polling-webrtc-app';

// Public STUN for NAT traversal. Most same-room cases connect with STUN alone.
// If you need to support tricky/symmetric NATs (some cellular), add a TURN
// entry here, e.g. the free OpenRelay project:
//   { urls: 'turn:standard.relay.metered.ca:80', username: '...', credential: '...' }
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export { selfId };

// Open a room and wire up the three named actions used by the poll protocol.
// Returns handles; caller registers receive callbacks and calls send fns.
export function connect(roomId, { onPeerJoin, onPeerLeave } = {}) {
  const room = joinRoom({ appId: APP_ID, rtcConfig: { iceServers: ICE_SERVERS } }, roomId);

  // host -> peer(s): full poll state snapshot
  const [sendState, onState] = room.makeAction('state');
  // participant -> host: a single answer { deviceId, questionId, value }
  const [sendAnswer, onAnswer] = room.makeAction('answer');
  // host -> participant: acknowledge receipt { questionId }
  const [sendAck, onAck] = room.makeAction('ack');

  if (onPeerJoin) room.onPeerJoin(onPeerJoin);
  if (onPeerLeave) room.onPeerLeave(onPeerLeave);

  return {
    room,
    selfId,
    sendState, // (data, targetPeers?) => Promise
    onState, // (cb(data, peerId)) => void
    sendAnswer,
    onAnswer,
    sendAck,
    onAck,
    peers: () => Object.keys(room.getPeers()),
    peerCount: () => Object.keys(room.getPeers()).length,
    leave: () => {
      try {
        room.leave();
      } catch {}
    },
  };
}
