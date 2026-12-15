'use client';

// Web-only route (/property/edit/:id). The mobile app uses /property/edit?id=: see ../page.tsx.
import { use } from 'react';
import EditPropertyScreen from '@/components/screens/EditPropertyScreen';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <EditPropertyScreen id={id} />;
}
