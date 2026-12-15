'use client';

// Web-only route (/property/reviews/:id). The mobile app uses /property/reviews?id=: see ../page.tsx.
import { use } from 'react';
import PropertyReviewsScreen from '@/components/screens/PropertyReviewsScreen';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PropertyReviewsScreen id={id} />;
}
