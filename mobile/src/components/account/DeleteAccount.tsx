import { useState } from "react";
import { View } from "react-native";
import { AppText, Button, Card, Message, TextField } from "@/components/ui";
import { useAccountContents, useDeleteAccount } from "@/features/profile/deleteAccount";
import { useTheme } from "@/theme/useTheme";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Delete your own account: says what goes and what stays, then asks for the password. */
export function DeleteAccount() {
  const { spacing } = useTheme();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const contents = useAccountContents(open);
  const remove = useDeleteAccount();

  if (!open) {
    return (
      <Card>
        <AppText variant="heading">Delete account</AppText>
        <AppText variant="caption" tone="muted">
          Permanently delete your account and everything you logged.
        </AppText>
        <Button variant="danger" title="Delete account…" onPress={() => setOpen(true)} />
      </Card>
    );
  }

  const c = contents.data;
  const close = () => {
    setOpen(false);
    setPassword("");
    remove.reset();
  };

  return (
    <Card>
      <AppText variant="heading">Delete account?</AppText>
      <AppText>
        This deletes your account{c ? `, ${plural(c.sets, "set")}, ${plural(c.records, "personal record")}` : ", your workouts, your records"}
        {" "}and your progress photos and videos. It can&apos;t be undone.
      </AppText>
      <AppText variant="caption" tone="muted">
        Records of any trainer sessions you booked are kept for payments, without your name or email.
      </AppText>
      {c && c.upcoming > 0 ? (
        <Message
          text={`You have ${plural(c.upcoming, "paid session")} coming up. Deleting your account doesn't refund ${c.upcoming === 1 ? "it" : "them"}. Ask the gym for a refund first.`}
        />
      ) : null}
      <Message text={contents.error?.message} />
      <TextField
        label="Your password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        editable={!remove.isPending}
      />
      <Message text={remove.error?.message} />
      <View style={{ gap: spacing.sm }}>
        <Button
          variant="danger"
          title="Delete my account forever"
          disabled={!password || !c}
          loading={remove.isPending}
          onPress={() => remove.mutate(password)}
        />
        <Button variant="secondary" title="Keep my account" disabled={remove.isPending} onPress={close} />
      </View>
    </Card>
  );
}
