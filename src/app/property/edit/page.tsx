'use client';

// /property/edit?id=... (used by the mobile app; the web also has /property/edit/:id).
import QueryIdPage from '@/components/shared/QueryIdPage';
import EditPropertyScreen from '@/components/screens/EditPropertyScreen';

export default function Page() {
  return <QueryIdPage render={(id) => <EditPropertyScreen id={id} />} />;
}
