// qr.js — QR code generation wrapper (qrcode from CDN).
import QRCode from 'qrcode';

// Returns an <img> element with the QR for `text`. Falls back to a link on error.
export async function qrImage(text, size = 240) {
  try {
    const dataUrl = await QRCode.toDataURL(text, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    const img = document.createElement('img');
    img.src = dataUrl;
    img.alt = 'Join QR code';
    img.width = size;
    img.height = size;
    return img;
  } catch (e) {
    console.warn('QR generation failed', e);
    const a = document.createElement('a');
    a.href = text;
    a.textContent = text;
    return a;
  }
}

// Build the absolute join URL for a room, independent of where the app is hosted.
export function joinUrl(roomId) {
  const base = location.origin + location.pathname;
  return `${base}#/join/${roomId}`;
}
