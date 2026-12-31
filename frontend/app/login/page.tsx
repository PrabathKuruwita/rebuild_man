'use client';

import { Suspense } from 'react';
import LoginContent from './LoginContent';
import StandardLoader from '@/components/StandardLoader';

export default function LoginPage() {
  return (
    <Suspense fallback={<StandardLoader />}>
      <LoginContent />
    </Suspense>
  );
}
