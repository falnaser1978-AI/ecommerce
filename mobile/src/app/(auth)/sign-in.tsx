import { useState } from "react";
import { View } from "react-native";
import { AppText, Button, Card, LogoMark, Message, Screen, TextField, Wordmark } from "@/components/ui";
import { LegalLinks } from "@/components/account/LegalLinks";
import { useAuth } from "@/providers/AuthProvider";
import { useTheme } from "@/theme/useTheme";

type Mode = "sign-in" | "sign-up";

/** Same layout and words as the web's AuthScreen. */
export default function SignInScreen() {
  const { signIn, signUp } = useAuth();
  const { spacing } = useTheme();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
    setNotice(null);
  };

  const submit = async () => {
    setError(null);
    setNotice(null);
    if (!email.trim() || password.length < 6) {
      setError("Enter your email and a password of at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "sign-in") await signIn(email, password);
      else {
        const { needsConfirmation } = await signUp(email, password);
        if (needsConfirmation) {
          setNotice(`We sent a confirmation link to ${email.trim()}. Open it, then sign in.`);
          setMode("sign-in");
          setPassword("");
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: "center", width: "100%", maxWidth: 384, alignSelf: "center", gap: spacing.xxl }}>
        <View style={{ alignItems: "center", gap: spacing.xs }}>
          <LogoMark size={56} />
          <View style={{ marginTop: spacing.md }}>
            <Wordmark variant="hero" />
          </View>
          <AppText tone="muted" style={{ textAlign: "center" }}>
            {mode === "sign-in" ? "Sign in to see your workouts on any device." : "Create an account to save your workouts."}
          </AppText>
        </View>

        <Card style={{ padding: spacing.xl, gap: spacing.lg }}>
          <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            textContentType={mode === "sign-in" ? "password" : "newPassword"}
            onSubmitEditing={submit}
          />
          <Message text={error} />
          <Message text={notice} tone="info" />
          <Button title={busy ? "Please wait…" : mode === "sign-in" ? "Sign in" : "Create account"} onPress={submit} disabled={busy} />
        </Card>

        <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", flexWrap: "wrap" }}>
          <AppText tone="muted">{mode === "sign-in" ? "New to RepForge?" : "Already have an account?"}</AppText>
          <Button
            variant="link"
            size="sm"
            title={mode === "sign-in" ? "Create an account" : "Sign in"}
            onPress={() => switchMode(mode === "sign-in" ? "sign-up" : "sign-in")}
          />
        </View>
        <LegalLinks />
      </View>
    </Screen>
  );
}
