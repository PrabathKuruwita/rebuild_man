import React from "react";
import StandardLoader, {
  type StandardLoaderVariant,
} from "@/components/StandardLoader";

export {
  default as StandardLoader,
  STANDARD_LOADER_LABEL,
} from "@/components/StandardLoader";

interface LegacyLoaderProps {
  variant?: StandardLoaderVariant;
  /** @deprecated Ignored to enforce a single identical loader across the app. */
  size?: string;
  /** @deprecated Ignored to enforce a single identical loader across the app. */
  className?: string;
  /** @deprecated Ignored to enforce a single identical loader across the app. */
  label?: string;
  /** @deprecated Ignored to enforce a single identical loader across the app. */
  showText?: boolean;
  /** @deprecated Ignored to enforce a single identical loader across the app. */
  showLabel?: boolean;
}

export default function LoadingSpinner({ variant = "page" }: LegacyLoaderProps) {
  return <StandardLoader variant={variant} />;
}

export function PageLoading(_props: LegacyLoaderProps) {
  void _props;
  return <StandardLoader variant="page" />;
}
