// Builds public/badge-96.png: the Android notification "badge" (status-bar icon).
// Android uses only the alpha channel, so it is a white banana on a transparent background.
// Also writes docs/screenshots/notification-badge.png (the badge on dark and light backgrounds).
// Run: node scripts/make-badge.mjs
import sharp from 'sharp';

const banana = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <g fill="#fff">
    <path d="M59 5 L72 7 L71 23 L59 21 Z"/>
    <path d="M58 19 L72 22 C 90 48, 80 84, 44 91 C 29 94, 14 91, 7 85 C 5 82, 8 78, 12 78 C 36 75, 50 58, 52 36 C 53 30, 55 24, 58 19 Z"/>
  </g>
</svg>`;

const badge = await sharp(Buffer.from(banana)).png().toBuffer();
await sharp(badge).toFile('public/badge-96.png');

// Preview: 4 tiles = dark and light, each at 96 px and at status-bar size (24 px, shown 2x = 48 px).
const tile = async (bg, size) => {
  const icon = await sharp(badge).resize(size, size).toBuffer();
  const tinted = bg === 'light'
    ? await sharp(icon).negate({ alpha: false }).toBuffer() // Android tints the badge dark on light bars
    : icon;
  return sharp({ create: { width: 160, height: 160, channels: 4, background: bg === 'light' ? '#f2f2f2' : '#111418' } })
    .composite([{ input: tinted, gravity: 'center' }]).png().toBuffer();
};
const tiles = [await tile('dark', 96), await tile('dark', 48), await tile('light', 96), await tile('light', 48)];
await sharp({ create: { width: 640, height: 160, channels: 4, background: '#888' } })
  .composite(tiles.map((input, i) => ({ input, left: i * 160, top: 0 })))
  .png().toFile('docs/screenshots/notification-badge.png');
console.log('ok');
