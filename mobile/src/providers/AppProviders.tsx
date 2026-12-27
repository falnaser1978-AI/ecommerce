import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ActiveWorkoutProvider } from "@/features/session/ActiveWorkoutProvider";
import { AuthProvider, useAuth } from "./AuthProvider";

/** Clears cached data when the user signs out, so the next account never sees it. */
function ClearCacheOnSignOut({ client }: { client: QueryClient }) {
  const { userId } = useAuth();
  useEffect(() => {
    if (!userId) client.clear();
  }, [userId, client]);
  return null;
}

/** Every app-wide provider, in one place. */
export function AppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
      }),
  );
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <ClearCacheOnSignOut client={client} />
          <ActiveWorkoutProvider>{children}</ActiveWorkoutProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
