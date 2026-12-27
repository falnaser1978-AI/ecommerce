import { View, type ViewStyle } from "react-native";
import type { WorkoutGroup } from "@/features/workouts/types";
import { formatDate } from "@/lib/dates";
import { formatBoth, type Unit } from "@/lib/units";
import { AppText, Card } from "../ui";
import { ExerciseList } from "./ExerciseList";

/** One past workout: name, date, totals and its sets. */
export function WorkoutCard({ workout, unit, style }: { workout: WorkoutGroup; unit: Unit; style?: ViewStyle }) {
  return (
    <Card style={style}>
      <View>
        <AppText variant="heading">{workout.name}</AppText>
        <AppText variant="caption" tone="muted">
          {formatDate(workout.date)} · {workout.setCount} {workout.setCount === 1 ? "set" : "sets"} · volume{" "}
          {formatBoth(workout.volumeKg, unit)}
        </AppText>
      </View>
      <ExerciseList exercises={workout.exercises} unit={unit} />
    </Card>
  );
}
