// Writes src/app/tokens.css from design/tokens.json (the design tokens shared with the
// Expo app in mobile/). Run with `npm run tokens`; `npm run tokens -- --check` fails if the
// CSS is out of date.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const tokens = JSON.parse(readFileSync(new URL("design/tokens.json", root), "utf8"));
const out = new URL("src/app/tokens.css", root);

const vars = (colors, indent) =>
  Object.entries(colors).map(([k, v]) => `${indent}--${k}: ${v};`).join("\n");

const css = `/* Generated from design/tokens.json by scripts/build-tokens.mjs. Do not edit by hand. */

:root {
${vars(tokens.color.light, "  ")}
  --grid-size: ${tokens.gridSize}px;
}

@media (prefers-color-scheme: dark) {
  :root {
${vars(tokens.color.dark, "    ")}
  }
}
`;

if (process.argv.includes("--check")) {
  const current = readFileSync(out, "utf8");
  if (current !== css) {
    console.error("src/app/tokens.css is out of date. Run `npm run tokens`.");
    process.exit(1);
  }
  console.log("tokens.css is up to date.");
} else {
  writeFileSync(out, css);
  console.log("Wrote src/app/tokens.css");
}
