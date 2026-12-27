/** All React Query keys in one place, scoped by user so accounts never share cached data. */
export const queryKeys = {
  sets: (userId: string) => ["sets", userId] as const,
  profile: (userId: string) => ["profile", userId] as const,
  accountContents: (userId: string) => ["account-contents", userId] as const,
};
