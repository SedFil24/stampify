"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function PwaManager() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    setIsOffline(!navigator.onLine);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        })
        .then((reg) => reg.update().catch(() => {}))
        .catch((err) => {
          console.warn("SW registrace se nezdařila:", err);
        });
    }

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-amber-900 text-amber-50 px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2 text-xs font-semibold border border-amber-700"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Offline režim — data jsou načtena z lokální mezipaměti</span>
    </div>
  );
}
