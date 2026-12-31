'use client';

import { Suspense } from 'react';
import NeedsContent from './NeedsContent';
import StandardLoader from '@/components/StandardLoader';

export default function NeedsPage() {
  return (
    <Suspense fallback={<StandardLoader />}>
      <NeedsContent />
    </Suspense>
  );
}
