'use client';

// Web-only route (/n/:id). The mobile app uses /n?id=: see ../page.tsx.
import { use } from 'react';
import TrackedLinkScreen from '@/components/screens/TrackedLinkScreen';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <TrackedLinkScreen id={id} />;
}
