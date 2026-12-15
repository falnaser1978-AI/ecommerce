/**
 * RepForge mark: a tilted dumbbell on a square tile, black on white in light mode and
 * white on black in dark mode (the theme's `ink`). Same art as app/icon.svg.
 */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="8" className="fill-ink" />
      <g transform="rotate(-30 32 32)" className="fill-on-ink">
        <rect x="17" y="29" width="30" height="6" rx="2" />
        <rect x="13" y="18" width="7" height="28" rx="2.5" />
        <rect x="44" y="18" width="7" height="28" rx="2.5" />
        <rect x="7" y="23" width="5" height="18" rx="2" />
        <rect x="52" y="23" width="5" height="18" rx="2" />
      </g>
    </svg>
  );
}

export default function Logo() {
  return (
    <div className="flex items-center gap-3">
      <LogoMark size={44} />
      <div>
        <h1 className="font-display text-3xl uppercase leading-none tracking-wide">
          Rep<span className="text-zinc-500">Forge</span>
        </h1>
        <p className="mt-1 text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">Forge every rep.</p>
      </div>
    </div>
  );
}
