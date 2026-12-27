// Draws the phone app's icons from the RepForge mark (same art as src/app/icon.svg).
// Run from the repo root: node scripts/app-icons.mjs
import sharp from "sharp";

const INK = "#111111";
const DARK = "#0a0a0a";
const PAPER = "#ffffff";
const bell = (fill) => `<g fill="${fill}" transform="rotate(-30 32 32)">
  <rect x="17" y="29" width="30" height="6" rx="2"/>
  <rect x="13" y="18" width="7" height="28" rx="2.5"/>
  <rect x="44" y="18" width="7" height="28" rx="2.5"/>
  <rect x="7" y="23" width="5" height="18" rx="2"/>
  <rect x="52" y="23" width="5" height="18" rx="2"/></g>`;

/** One square PNG. `scale` shrinks the dumbbell around the centre; no `bg` = transparent. */
async function draw(file, { size = 1024, fill, bg, scale = 1 }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
    ${bg ? `<rect width="64" height="64" fill="${bg}"/>` : ""}
    <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${fill ? bell(fill) : ""}</g></svg>`;
  let img = sharp(Buffer.from(svg));
  if (bg) img = img.flatten({ background: bg }).removeAlpha(); // App Store icons can't be see-through
  await img.png().toFile(`mobile/assets/${file}`);
}

await Promise.all([
  draw("icon.png", { fill: PAPER, bg: INK, scale: 0.92 }),
  draw("splash-icon.png", { fill: INK }),
  draw("splash-icon-dark.png", { fill: PAPER }),
  // Android crops to a circle, so the dumbbell stays inside the middle two thirds.
  draw("android-icon-foreground.png", { fill: PAPER, scale: 0.62 }),
  draw("android-icon-monochrome.png", { fill: PAPER, scale: 0.62 }),
  draw("android-icon-background.png", { bg: INK }),
  draw("favicon.png", { size: 48, fill: PAPER, bg: DARK }),
]);
