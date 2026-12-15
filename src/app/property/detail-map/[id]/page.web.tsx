'use client';

// Web-only route (/property/detail-map/:id). The mobile app uses /property/detail-map?id=: see ../page.tsx.
import { use } from 'react';
import PropertyMapScreen from '@/components/screens/PropertyMapScreen';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PropertyMapScreen id={id} />;
}
