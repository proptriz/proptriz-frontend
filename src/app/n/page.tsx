'use client';

// /n?id=... (used by the mobile app; the web also has /n/:id).
import QueryIdPage from '@/components/shared/QueryIdPage';
import TrackedLinkScreen from '@/components/screens/TrackedLinkScreen';

export default function Page() {
  return <QueryIdPage render={(id) => <TrackedLinkScreen id={id} />} />;
}
