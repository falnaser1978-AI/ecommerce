"use client";

import { useCallback, useEffect, useState } from "react";
import { emptyData, GymData, parseData, STORAGE_KEY } from "@/lib/gym";

/**
 * Gym data kept in localStorage. `loaded` is false until the first read on the
 * client, so the server render and first client render match.
 */
export function useGymStore() {
  const [data, setData] = useState<GymData>(emptyData);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydrate from localStorage
    setData(parseData(localStorage.getItem(STORAGE_KEY)));
    setLoaded(true);

    // Keep tabs in sync.
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setData(parseData(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data, loaded]);

  const update = useCallback((fn: (d: GymData) => GymData) => setData(fn), []);

  return { data, loaded, update };
}
