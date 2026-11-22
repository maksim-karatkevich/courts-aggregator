"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { Suspense, useState } from "react";
import { HideToast } from "@/features/account/components/HideToast";
import { AccountSync } from "@/features/account/components/AccountSync";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AccountSync />
      {children}
      {/* Rendered on every route, including static ones: React Query stamps initialData with
          Date.now(), which Cache Components only allows below a Suspense boundary. */}
      <Suspense fallback={null}>
        <HideToast />
      </Suspense>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
