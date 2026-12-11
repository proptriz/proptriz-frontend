'use client';

// /property/reviews?id=... (used by the mobile app; the web also has /property/reviews/:id).
import QueryIdPage from '@/components/shared/QueryIdPage';
import PropertyReviewsScreen from '@/components/screens/PropertyReviewsScreen';

export default function Page() {
  return <QueryIdPage render={(id) => <PropertyReviewsScreen id={id} />} />;
}
