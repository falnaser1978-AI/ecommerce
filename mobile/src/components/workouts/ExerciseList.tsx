import { View } from "react-native";
import type { ExerciseGroup } from "@/features/workouts/types";
import { formatBoth, type Unit } from "@/lib/units";
import { useTheme } from "@/theme/useTheme";
import { AppText } from "../ui";

/** Exercises with their sets: "Set 2 · 8 reps · 100 kg · 220.5 lb · RPE 8". */
export function ExerciseList({ exercises, unit }: { exercises: ExerciseGroup[]; unit: Unit }) {
  const { spacing, colors } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      {exercises.map((ex) => (
        <View key={ex.key} style={{ gap: spacing.xs }}>
          <AppText variant="title">{ex.name}</AppText>
          {ex.sets.map((s) => (
            <View
              key={s.id}
              style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, opacity: s.id.startsWith("pending-") ? 0.5 : 1, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.xs }}
            >
              <AppText tone="muted" style={{ width: 48 }}>
                Set {s.set_number}
              </AppText>
              <AppText variant="mono">{s.reps} reps</AppText>
              <AppText variant="mono">{Number(s.weight) === 0 ? "Bodyweight" : formatBoth(Number(s.weight), unit)}</AppText>
              {s.rpe != null ? (
                <AppText tone="muted">
                  RPE {s.rpe}
                </AppText>
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
