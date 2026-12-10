import { useEffect } from "react";

// Old offline-helper caches. They are unused now, but are cleared so devices end up clean.
export function isOldAppCache(name: string) {
  return name.startsWith("pinyx-") || name.startsWith("workbox-precache-");
}

// The installable app is manifest-only. This removes any old offline worker and its saved files.
export function PwaRegistration() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
    }
    if ("caches" in window) {
      caches
        .keys()
        .then((names) => Promise.all(names.filter(isOldAppCache).map((n) => caches.delete(n))))
        .catch(() => {});
    }
  }, []);
  return null;
}
