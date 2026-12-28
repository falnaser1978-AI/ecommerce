import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { Email, Section } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Support | RepForge",
  description: "Help with RepForge on the web and on your phone.",
};

export default function SupportPage() {
  return (
    <LegalPage title="Support">
      <p>
        Need help with RepForge? Write to <Email /> and tell us what happened and which phone or browser you use. Please
        don&apos;t send your password.
      </p>
      <Section title="I can't sign in">
        <p>Check your email address and password. If you forgot the password, write to us and an admin can set a new one.</p>
      </Section>
      <Section title="Switch between kg and lb">
        <p>In the phone app, open Account and choose a unit. On the website, use the kg and lb buttons at the top. Both are always shown.</p>
      </Section>
      <Section title="Trainer sessions and refunds">
        <p>You book, pay for and view trainer sessions on the website. To ask for a refund, write to us with the session&apos;s day and time.</p>
      </Section>
      <Section title="Delete my account">
        <p>
          In the phone app, open Account and choose Delete account. See the{" "}
          <Link href="/privacy" className="font-medium text-ink underline">privacy policy</Link> for what is deleted and what is kept.
        </p>
      </Section>
    </LegalPage>
  );
}
