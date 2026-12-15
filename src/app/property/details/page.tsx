'use client';

// /property/details?id=... (used by the mobile app; the web also has /property/details/:id).
import QueryIdPage from '@/components/shared/QueryIdPage';
import PropertyDetailsScreen from '@/components/screens/PropertyDetailsScreen';

export default function Page() {
  return <QueryIdPage render={(id) => <PropertyDetailsScreen id={id} />} />;
}
