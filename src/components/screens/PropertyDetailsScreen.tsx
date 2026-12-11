'use client';

// Property details loaded in the browser, for the mobile app's
// /property/details?id= route. The web's /property/details/:id page renders the
// same PropertyDetailsClient from the server, with SEO metadata.
import { useEffect, useState } from 'react';
import PropertyDetailsClient from '@/components/PropertyDetailsClient';
import Header from '@/components/shared/Header';
import { getPropertyById } from '@/services/propertyApi';

export default function PropertyDetailsScreen({ id }: { id: string }) {
  const [property, setProperty] = useState<any>(undefined);

  useEffect(() => {
    let cancelled = false;
    getPropertyById(id)
      .then((p) => { if (!cancelled) setProperty(p ?? null); })
      .catch(() => { if (!cancelled) setProperty(null); });
    return () => { cancelled = true; };
  }, [id]);

  return (
    <>
      <Header />
      {property === undefined ? (
        <div className="w-full py-16 flex justify-center text-sm text-gray-500">Loading…</div>
      ) : property ? (
        <PropertyDetailsClient property={property} />
      ) : (
        <div>No property Found</div>
      )}
    </>
  );
}
