import { create } from 'zustand';
export interface ToastMsg { id: number; text: string; kind: 'info' | 'success' | 'error' }
interface S { toasts: ToastMsg[]; push: (text: string, kind?: ToastMsg['kind']) => void; dismiss: (id: number) => void }
let n = 0;
export const useToast = create<S>((set) => ({
  toasts: [],
  push: (text, kind = 'info') => { const id = ++n; set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, kind }] })); setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3600); },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
export const toast = { info: (t: string) => useToast.getState().push(t, 'info'), success: (t: string) => useToast.getState().push(t, 'success'), error: (t: string) => useToast.getState().push(t, 'error') };
