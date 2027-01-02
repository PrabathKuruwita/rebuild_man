"use client";

import { Fragment, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { fillParts, type TextKey } from "@/lib/i18n/text";

/**
 * A translated text, for server components and for sentences that contain a
 * link: <T text="I agree to {terms}." values={{ terms: <Link … /> }} />
 */
export default function T({
  text,
  values,
}: {
  text: TextKey;
  values?: Record<string, ReactNode>;
}) {
  const t = useT();
  if (!values) return t(text);
  return fillParts(t(text), values).map((part, index) => (
    <Fragment key={index}>{part}</Fragment>
  ));
}
