import { create } from "zustand";
type Toast = { id: number; text: string; action?: { label: string; run: () => void }; sticky?: boolean };
export const useToast = create<{ toast: Toast | null }>(() => ({ toast: null }));
let n = 0;
export function toast(text: string, action?: Toast["action"], sticky = false) {
  const id = ++n;
  useToast.setState({ toast: { id, text, action, sticky } });
  if (!sticky) setTimeout(() => useToast.getState().toast?.id === id && useToast.setState({ toast: null }), 4000);
}
export const errorText = (e: unknown) =>
  !navigator.onLine ? "You’re offline. Your files and offline songs still play."
    : e instanceof TypeError ? "Couldn’t reach the music service. Check your connection."
    : (e as Error)?.name === "TimeoutError" ? "The music service took too long to answer. Try again."
    : e instanceof Error ? e.message : "Something went wrong.";
