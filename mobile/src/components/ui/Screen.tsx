import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useResponsive } from "@/hooks/useResponsive";
import { useTheme } from "@/theme/useTheme";
import { GridBackground } from "./GridBackground";

type Props = {
  children: ReactNode;
  /** Scroll the content (default). Turn off when the screen has its own list. */
  scroll?: boolean;
  refreshControl?: ScrollViewProps["refreshControl"];
};

/**
 * Page wrapper: safe areas, keyboard avoidance, and a centred column that stops growing on
 * tablets and desktop browsers so content never stretches edge to edge. The faint grid sits
 * behind it, as on the web.
 */
export function Screen({ children, scroll = true, refreshControl }: Props) {
  const { colors, spacing } = useTheme();
  const { contentMaxWidth, gutter } = useResponsive();
  const column = (
    <View style={{ width: "100%", maxWidth: contentMaxWidth, alignSelf: "center", paddingHorizontal: gutter, paddingVertical: spacing.xl, gap: spacing.lg, flexGrow: 1 }}>
      {children}
    </View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top", "left", "right"]}>
      <GridBackground />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {scroll ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
            {column}
          </ScrollView>
        ) : (
          column
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
