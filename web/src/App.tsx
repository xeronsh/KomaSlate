import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { applyThemeToDom, isDarkStudioTheme, useStudioStore } from "./stores/studioStore";
import { StudioThemeProvider } from "./components/StudioThemeProvider";
import { HomePage } from "./pages/HomePage";
import { StudioPage } from "./pages/StudioPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  const theme = useStudioStore((s) => s.theme);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  return (
    <QueryClientProvider client={queryClient}>
      <StudioThemeProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/projects/:id" element={<StudioPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster
          theme={isDarkStudioTheme(theme) ? "dark" : "light"}
          position="bottom-right"
          toastOptions={{
            style: {
              background: "var(--ks-dock-bg)",
              color: "var(--ks-ink)",
              border: "1px solid var(--ks-border-strong)",
              backdropFilter: "blur(12px)",
              boxShadow: "var(--ks-shadow-popover)",
              borderRadius: "10px",
              fontSize: "13px",
            },
          }}
        />
      </StudioThemeProvider>
    </QueryClientProvider>
  );
}
