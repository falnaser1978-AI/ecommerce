import { useState } from "react";
import { View } from "react-native";
import type { Unit } from "@/lib/units";
import { useTheme } from "@/theme/useTheme";
import { Button, TextField } from "../ui";

export type SetFormValues = { exercise: string; reps: number; weight: number; rpe: number | null };

type Props = {
  unit: Unit;
  submitting?: boolean;
  onSubmit: (values: SetFormValues) => void;
};

type Errors = Partial<Record<"exercise" | "reps" | "weight" | "rpe", string>>;

function parseNumber(text: string): number {
  return Number(text.replace(",", ".").trim());
}

function validate(exercise: string, reps: string, weight: string, rpe: string) {
  const errors: Errors = {};
  const r = parseNumber(reps);
  const w = weight.trim() === "" ? 0 : parseNumber(weight);
  const p = rpe.trim() === "" ? null : parseNumber(rpe);
  if (!exercise.trim()) errors.exercise = "Name the exercise";
  if (!Number.isInteger(r) || r < 1 || r > 1000) errors.reps = "Whole number, 1 or more";
  if (!Number.isFinite(w) || w < 0 || w > 2000) errors.weight = "0 or more (0 = bodyweight)";
  if (p !== null && (!Number.isInteger(p) || p < 1 || p > 10)) errors.rpe = "1 to 10";
  return { errors, values: { exercise: exercise.trim(), reps: r, weight: w, rpe: p } };
}

/**
 * Exercise, reps, weight (typed in the user's unit) and optional RPE. After a set is added the
 * exercise and weight stay filled in, ready for the next set.
 */
export function SetForm({ unit, submitting, onSubmit }: Props) {
  const { spacing } = useTheme();
  const [exercise, setExercise] = useState("");
  const [reps, setReps] = useState("");
  const [weight, setWeight] = useState("");
  const [rpe, setRpe] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  const submit = () => {
    const result = validate(exercise, reps, weight, rpe);
    setErrors(result.errors);
    if (Object.keys(result.errors).length) return;
    onSubmit(result.values);
    setReps("");
    setRpe("");
  };

  const small = { flexGrow: 1, flexBasis: 90 } as const;

  return (
    <View style={{ gap: spacing.md }}>
      <TextField label="Exercise" value={exercise} onChangeText={setExercise} placeholder="e.g. Bench press" autoCapitalize="sentences" error={errors.exercise} returnKeyType="next" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
        <TextField label="Reps" value={reps} onChangeText={setReps} keyboardType="number-pad" placeholder="8" error={errors.reps} containerStyle={small} />
        <TextField label={`Weight (${unit})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="0" error={errors.weight} containerStyle={small} />
        <TextField label="RPE (optional)" value={rpe} onChangeText={setRpe} keyboardType="number-pad" placeholder="1–10" error={errors.rpe} containerStyle={small} />
      </View>
      <Button title="Add set" onPress={submit} loading={submitting} />
    </View>
  );
}
