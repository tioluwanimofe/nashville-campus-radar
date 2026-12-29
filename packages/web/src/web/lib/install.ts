import { useSyncExternalStore } from "react";

type InstallEvent = Event & { prompt: () => Promise<void> };

const KEY = "radar.install-hint";
let deferred: InstallEvent | null = null;
let hidden = false;
try {
  hidden = localStorage.getItem(KEY) === "off";
} catch {
  // Storage can be blocked; the hint then comes back next visit.
}

const listeners = new Set<() => void>();
const notify = () => {
  for (const l of listeners) l();
};

// The browser offers this once, often before the page is drawn, so listen right away.
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as InstallEvent;
  notify();
});
window.addEventListener("appinstalled", () => dismissInstall());

export function dismissInstall() {
  hidden = true;
  try {
    localStorage.setItem(KEY, "off");
  } catch {
    // See above.
  }
  notify();
}

export async function install() {
  const e = deferred;
  deferred = null;
  await e?.prompt();
  notify();
}

function kind(): "button" | "iphone" | null {
  const ua = navigator.userAgent;
  const installed =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (hidden || installed) return null;
  if (deferred) return "button";
  // Browsers inside LinkedIn, Instagram and Facebook can't add to the Home Screen
  const inApp = /LinkedInApp|Instagram|FBAN|FBAV/.test(ua);
  return /iPhone|iPad|iPod/.test(ua) && !inApp ? "iphone" : null;
}

export function useInstallHint() {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, kind);
}
