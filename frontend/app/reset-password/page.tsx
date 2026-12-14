import { Suspense } from 'react';
import ResetPasswordContent from './ResetPasswordContent';
import StandardLoader from '@/components/StandardLoader';

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<StandardLoader />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
