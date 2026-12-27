"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const subscribe = (change: () => void) => {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
};

function useSlowNetwork(): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const connection = (navigator as unknown as {
      connection?: { effectiveType?: string; addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void };
    }).connection;
    if (!connection) return;
    const update = () => setSlow(connection.effectiveType === "slow-2g" || connection.effectiveType === "2g");
    update();
    connection.addEventListener?.("change", update);
    return () => connection.removeEventListener?.("change", update);
  }, []);
  return slow;
}

export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const slow = useSlowNetwork();
  if (!online) {
    return <p role="status" className="panel mb-3 text-sm">You are offline. Your drafts are kept on this device.</p>;
  }
  if (slow) {
    return <p role="status" className="panel mb-3 text-sm">Slow connection. Content may take a while to load.</p>;
  }
  return null;
}
