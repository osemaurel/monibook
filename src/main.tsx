import { QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";
import { router } from "./app";
import { AuthProvider } from "./features/auth/auth-provider";
import { useImposedTheme } from "./lib/forced-theme";
import { queryClient } from "./lib/query-client";
import "./index.css";

function Root() {
  const imposed = useImposedTheme();
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} forcedTheme={imposed} disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
