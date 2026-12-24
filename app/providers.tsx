"use client";
import "@/ui/lib/secure-context-polyfill";
import { Theme } from "@astryxdesign/core/theme";
import { ToastViewport } from "@astryxdesign/core/Toast";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { initTheme, type ThemeMode } from "@/ui/lib/theme-mode";
import ErrorBoundary from "@/ui/components/ErrorBoundary";
import LoadingBar from "@/ui/components/LoadingBar";

// Sama persis ThemedApp existing: Astryx Theme + ToastViewport + ErrorBoundary.
export default function Providers({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>("dark");
  useEffect(() => {
    setMode(initTheme());
    const onTheme = (e: Event) => setMode((e as CustomEvent<ThemeMode>).detail);
    window.addEventListener("cctv-theme", onTheme);
    return () => window.removeEventListener("cctv-theme", onTheme);
  }, []);
  return (
    <ErrorBoundary>
      <Suspense fallback={null}><LoadingBar /></Suspense>
      <Theme theme={neutralTheme} mode={mode}>
        <ToastViewport position="bottomEnd" maxVisible={3}>{children}</ToastViewport>
      </Theme>
    </ErrorBoundary>
  );
}
