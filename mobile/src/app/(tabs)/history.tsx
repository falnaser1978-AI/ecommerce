import { ActivityIndicator, RefreshControl, View } from "react-native";
import { WorkoutCard } from "@/components/workouts/WorkoutCard";
import { AppText, EmptyState, Message, Screen } from "@/components/ui";
import { useUnit } from "@/features/profile/hooks";
import { useWorkouts } from "@/features/workouts/hooks";
import { useResponsive } from "@/hooks/useResponsive";
import { useTheme } from "@/theme/useTheme";

export default function HistoryScreen() {
  const { colors, spacing } = useTheme();
  const { columns } = useResponsive();
  const unit = useUnit();
  const { workouts, isLoading, isRefetching, error, refetch } = useWorkouts();

  // Card grid: 1 column on phones, 2 on tablets, 3 on wide screens.
  const cardWidth = `${100 / columns}%` as const;

  return (
    <Screen refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.foreground} />}>
      <AppText variant="display">History</AppText>
      <Message text={error ? `Couldn't load workouts: ${error.message}` : null} />
      {isLoading ? (
        <ActivityIndicator color={colors.foreground} />
      ) : workouts.length === 0 ? (
        <EmptyState title="No workouts yet" body="Sets you log show up here." />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -spacing.sm }}>
          {workouts.map((w) => (
            <View key={w.id} style={{ width: cardWidth, padding: spacing.sm }}>
              <WorkoutCard workout={w} unit={unit} style={{ flex: 1 }} />
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
