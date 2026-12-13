import { useId } from "react";

/** RepForge mark: a tilted dumbbell on an emerald tile. Same art as app/icon.svg. */
export function LogoMark({ size = 40 }: { size?: number }) {
  const gid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${gid})`} />
      <g transform="rotate(-30 32 32)" fill="#fff">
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
        <h1 className="text-2xl font-extrabold leading-none tracking-tight">
          Rep<span className="text-emerald-600 dark:text-emerald-400">Forge</span>
        </h1>
        <p className="mt-1 text-sm text-zinc-500">Forge every rep. Saved in this browser.</p>
      </div>
    </div>
  );
}
