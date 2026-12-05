import { create } from "zustand";

export type ToastType = "success" | "error";

type ToastEntry = { id: number; message: string; type: ToastType };

type ToastState = {
  toast: ToastEntry | null;
  showToast: (message: string, type: ToastType) => void;
  dismiss: () => void;
};

export const useToastStore = create<ToastState>((set) => ({
  toast: null,
  showToast: (message, type) => {
    set({ toast: { id: Date.now(), message, type } });
  },
  dismiss: () => set({ toast: null }),
}));

/** Call from outside React (e.g. after store actions). */
export function showToast(message: string, type: ToastType): void {
  useToastStore.getState().showToast(message, type);
}
