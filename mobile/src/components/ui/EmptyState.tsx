import { View } from "react-native";
import { useTheme } from "@/theme/useTheme";
import { AppText } from "./AppText";

/** Dashed box for "nothing here yet", like the web's `rounded-lg border-dashed p-4`. */
export function EmptyState({ title, body }: { title: string; body?: string }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: colors.fieldBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs }}>
      <AppText variant="title">{title}</AppText>
      {body ? <AppText tone="muted">{body}</AppText> : null}
    </View>
  );
}
