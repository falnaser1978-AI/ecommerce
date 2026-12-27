import { useMemo, useState } from "react";
import { View } from "react-native";
import { ExerciseList } from "@/components/workouts/ExerciseList";
import { SetForm, type SetFormValues } from "@/components/workouts/SetForm";
import { AppText, Button, Card, Message, Screen, TextField } from "@/components/ui";
import { useUnit } from "@/features/profile/hooks";
import { useActiveWorkout } from "@/features/session/ActiveWorkoutProvider";
import { groupWorkouts } from "@/features/workouts/group";
import { useAddSet, useWorkoutSets } from "@/features/workouts/hooks";
import { useResponsive } from "@/hooks/useResponsive";
import { formatDate } from "@/lib/dates";
import { useTheme } from "@/theme/useTheme";

function StartWorkout({ onStart }: { onStart: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <Card>
      <AppText variant="heading">Start a workout</AppText>
      <TextField label="Workout name" value={name} onChangeText={setName} placeholder="e.g. Push day" onSubmitEditing={() => onStart(name)} />
      <Button title="Start" onPress={() => onStart(name)} />
    </Card>
  );
}

export default function LogScreen() {
  const { spacing } = useTheme();
  const { isPhone } = useResponsive();
  const unit = useUnit();
  const { active, start, finish } = useActiveWorkout();
  const sets = useWorkoutSets(active?.id);
  const addSet = useAddSet();
  const exercises = useMemo(() => groupWorkouts(sets)[0]?.exercises ?? [], [sets]);

  const onAdd = (v: SetFormValues) => {
    if (!active) return;
    addSet.mutate({ workoutId: active.id, workoutName: active.name, workoutDate: active.date, unit, ...v });
  };

  return (
    <Screen>
      <AppText variant="display">Log</AppText>
      {!active ? (
        <StartWorkout onStart={start} />
      ) : (
        // Side by side on tablets and desktop, stacked on phones.
        <View style={{ flexDirection: isPhone ? "column" : "row", gap: spacing.lg, alignItems: "flex-start" }}>
          <Card style={{ flex: 1, width: "100%" }}>
            <View>
              <AppText variant="heading">{active.name}</AppText>
              <AppText variant="caption" tone="muted">
                {formatDate(active.date)}
              </AppText>
            </View>
            <SetForm unit={unit} onSubmit={onAdd} />
            <Message text={addSet.error ? `Couldn't save that set: ${addSet.error.message}` : null} />
          </Card>
          <Card style={{ flex: 1, width: "100%" }}>
            <AppText variant="heading">This workout</AppText>
            {exercises.length ? (
              <ExerciseList exercises={exercises} unit={unit} />
            ) : (
              <AppText tone="muted">No sets yet. Add your first one.</AppText>
            )}
            <Button variant="secondary" title="Finish workout" onPress={finish} disabled={addSet.isPending} />
          </Card>
        </View>
      )}
    </Screen>
  );
}
