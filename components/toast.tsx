"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

type ToastContextValue = (text: string) => void;

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const notify = useContext(ToastContext);

  if (!notify) {
    throw new Error("useToast 必须在 <ToastProvider> 内使用");
  }

  return notify;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toastText, setToastText] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((text: string) => {
    setToastText(text);
    setToastVisible(true);

    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }

    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div
        className={`fixed left-1/2 top-6 z-50 -translate-x-1/2 rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white shadow-lg transition-all duration-300 dark:bg-white dark:text-zinc-900 ${
          toastVisible ? "translate-y-0 opacity-100" : "-translate-y-4 opacity-0"
        }`}
        role="status"
        aria-live="polite"
      >
        {toastText}
      </div>
    </ToastContext.Provider>
  );
}
