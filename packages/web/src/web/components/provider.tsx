import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Ask even with no connection: lib/offline.ts answers with the last saved copy.
      networkMode: "always",
      retry: (count) => navigator.onLine && count < 3,
    },
  },
});

window.addEventListener("online", () => void queryClient.invalidateQueries());

interface ProviderProps {
  children: React.ReactNode;
}

// App-level providers — add theme/context providers here, wrapping children.
// QueryClientProvider must stay (all API calls run through TanStack Query).
export function Provider({ children }: ProviderProps) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
