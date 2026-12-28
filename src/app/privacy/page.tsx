import type { Metadata } from "next";
import LegalPage, { Email, Section } from "@/components/LegalPage";
import { OWNER_NAME, UPDATED } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy policy | RepForge",
  description: "What RepForge stores, who it is shared with, and how to delete it.",
};

const list = "list-disc space-y-2 pl-5";

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" note={`Last updated ${UPDATED}`}>
      <p>
        RepForge is a gym tracker run by {OWNER_NAME || <strong>[owner name]</strong>}. This page covers the RepForge
        website and phone app. We don&apos;t sell your data, show ads or track you across other apps and websites.
      </p>
      <Section title="What we store">
        <ul className={list}>
          <li>Your email address and password. The password is stored scrambled, so we can&apos;t read it.</li>
          <li>Your workouts: exercises, sets, reps, weights, effort ratings, dates and personal records.</li>
          <li>Your choice of kg or lb.</li>
          <li>Progress photos and videos, if you add them on the website.</li>
          <li>Trainer sessions you book on the website: the trainer, service, time, price and payment status.</li>
        </ul>
        <p>We use this only to run RepForge for you. We never see or store your card details.</p>
      </Section>
      <Section title="Photos and videos">
        <p>
          Each photo or video has its own web link. Anyone who has that link can open it, so don&apos;t share links you
          want to keep private.
        </p>
      </Section>
      <Section title="Who can see your data">
        <p>Only you and RepForge&apos;s admins. Admins can see your email, workouts, photos and bookings to run the gym.</p>
        <p>We also use these services:</p>
        <ul className={list}>
          <li>Supabase stores accounts, workouts, photos, videos and bookings.</li>
          <li>Vercel hosts the website.</li>
          <li>MyFatoorah takes payments on its own page and handles refunds.</li>
          <li>
            OpenRouter and the AI models it connects to write the workout summaries, suggestions and tips on the website.
            They receive workout details such as exercises, dates, reps and weights, but not your name or email.
          </li>
        </ul>
      </Section>
      <Section title="Deleting your account">
        <p>
          In the phone app, open Account and choose Delete account. Your account, workouts, records, photos and videos are
          deleted right away and can&apos;t be brought back. You can also ask us at <Email />.
        </p>
        <p>
          We keep records of booked sessions and payments for our accounts, without your name, email or account. MyFatoorah
          keeps its own payment records. Copies in backups and system logs can remain for a limited time.
        </p>
      </Section>
      <Section title="Questions and changes">
        <p>
          Write to <Email /> to ask a question, or to get or correct your data. If this policy changes, we&apos;ll update
          this page and the date at the top.
        </p>
      </Section>
    </LegalPage>
  );
}
