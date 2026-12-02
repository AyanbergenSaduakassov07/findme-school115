import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';

/** Renders a QR matrix to RGBA pixels (4px modules, 4-module quiet zone) the way a camera would see it. */
function render(text: string): { data: Uint8ClampedArray; size: number } {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const scale = 4, quiet = 4, size = (modules.size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) {
    if (!modules.get(y, x)) continue;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const i = (((y + quiet) * scale + dy) * size + (x + quiet) * scale + dx) * 4;
      data[i] = data[i + 1] = data[i + 2] = 0;
    }
  }
  return { data, size };
}

describe('QR codes', () => {
  it.each([
    'FINDME-TRACK:ABCDE12345FGHIJ67890',
    'FINDME-PICKUP:K7M2Q9X4PZ',
    'https://findme.findme115.workers.dev/items/FM-0042',
  ])('decode back to the same payload with an independent decoder: %s', (payload) => {
    const { data, size } = render(payload);
    expect(jsQR(data, size, size)?.data).toBe(payload);
  });
});
