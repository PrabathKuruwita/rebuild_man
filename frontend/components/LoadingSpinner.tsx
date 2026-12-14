import React from "react";
import StandardLoader, {
  type StandardLoaderSize,
} from "@/components/StandardLoader";

export { default as StandardLoader } from "@/components/StandardLoader";

interface LoadingSpinnerProps {
  size?: StandardLoaderSize;
  className?: string;
}

export default function LoadingSpinner({
  size = "md",
  className = "",
}: LoadingSpinnerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`flex items-center justify-center ${className}`}
    >
      <StandardLoader variant="inline" size={size} tone="primary" />
    </div>
  );
}

export function PageLoading({ label }: { label?: string }) {
  return <StandardLoader variant="page" label={label} />;
}
