import Link from "next/link";
import type { ReactNode } from "react";
import { SUPPORT_EMAIL } from "@/lib/legal";
import { LogoMark } from "./Logo";

/** Plain text page (privacy, support) in the app's own style. */
export default function LegalPage({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <Link href="/" className="inline-flex items-center gap-3 text-sm text-muted hover:text-ink">
        <LogoMark size={32} />
        RepForge
      </Link>
      <h1 className="mt-8 font-display text-3xl uppercase tracking-wide">{title}</h1>
      {note && <p className="mt-2 text-sm text-muted">{note}</p>}
      <div className="mt-8 space-y-8 leading-7">{children}</div>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl uppercase tracking-wide">{title}</h2>
      {children}
    </section>
  );
}

export function Email() {
  if (!SUPPORT_EMAIL) return <strong>[support email]</strong>;
  return (
    <a href={`mailto:${SUPPORT_EMAIL}`} className="font-medium text-ink underline">
      {SUPPORT_EMAIL}
    </a>
  );
}
