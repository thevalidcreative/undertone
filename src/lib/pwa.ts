import { Capacitor } from "@capacitor/core";
import { create } from "zustand";
import { registerSW } from "virtual:pwa-register";
import { toast } from "./toast.ts";
type PromptEvent = Event & { prompt(): Promise<void> };
export const useInstall = create<{ event: PromptEvent | null }>(() => ({ event: null }));
export const isInstalled = () => Capacitor.isNativePlatform() || matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
export const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
export function initPwa() {
  if (Capacitor.isNativePlatform()) return;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); useInstall.setState({ event: e as PromptEvent }); });
  addEventListener("appinstalled", () => useInstall.setState({ event: null }));
  const update = registerSW({ onNeedRefresh: () => toast("A new version is ready.", { label: "Update", run: () => void update(true) }, true) });
}
