import { useState } from "react";
import { DeleteAccount } from "@/components/account/DeleteAccount";
import { LegalLinks } from "@/components/account/LegalLinks";
import { AppText, Button, Card, Message, Screen, SegmentedControl } from "@/components/ui";
import { useSetUnit, useUnit } from "@/features/profile/hooks";
import type { Unit } from "@/lib/units";
import { useAuth } from "@/providers/AuthProvider";

const UNITS: readonly Unit[] = ["kg", "lb"];

export default function AccountScreen() {
  const { email, signOut } = useAuth();
  const unit = useUnit();
  const setUnit = useSetUnit();
  const [error, setError] = useState<string | null>(null);

  return (
    <Screen>
      <AppText variant="display">Account</AppText>
      <Card>
        <AppText variant="label" tone="muted">
          Signed in as
        </AppText>
        <AppText>{email}</AppText>
      </Card>
      <Card>
        <AppText variant="heading">Unit</AppText>
        <AppText variant="caption" tone="muted">
          Which unit you type in and see first. Both are always shown; nothing stored changes.
        </AppText>
        <SegmentedControl accessibilityLabel="Weight unit" options={UNITS} value={unit} onChange={(u) => setUnit.mutate(u)} />
        <Message text={setUnit.error ? `Couldn't save your unit: ${setUnit.error.message}` : null} />
      </Card>
      <Message text={error} />
      <Button
        variant="secondary"
        title="Sign out"
        onPress={() => signOut().catch((e: Error) => setError(e.message))}
      />
      <DeleteAccount />
      <LegalLinks />
    </Screen>
  );
}
