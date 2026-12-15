'use client';

import { Suspense, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * Renders a screen for the record named by ?id=. The mobile app is a static
 * export, which cannot have /path/[id] routes for ids it doesn't know at build
 * time, so it uses /path?id=... instead (see src/lib/routes.ts).
 */
function WithId({ render }: { render: (id: string) => ReactNode }) {
  const id = useSearchParams().get('id');
  if (!id) {
    return (
      <main className="w-full min-h-screen flex items-center justify-center text-sm text-gray-500">
        Not found
      </main>
    );
  }
  // key: a new id remounts the screen, as a new /path/[id] route would.
  return <div key={id} className="contents">{render(id)}</div>;
}

export default function QueryIdPage({ render }: { render: (id: string) => ReactNode }) {
  return (
    <Suspense fallback={null}>
      <WithId render={render} />
    </Suspense>
  );
}
