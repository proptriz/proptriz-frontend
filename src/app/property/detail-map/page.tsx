'use client';

// /property/detail-map?id=... (used by the mobile app; the web also has /property/detail-map/:id).
import QueryIdPage from '@/components/shared/QueryIdPage';
import PropertyMapScreen from '@/components/screens/PropertyMapScreen';

export default function Page() {
  return <QueryIdPage render={(id) => <PropertyMapScreen id={id} />} />;
}
