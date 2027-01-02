import type { ReactNode } from "react";
import type si from "./si";

/** Every English text that has a Sinhala and a Tamil version. */
export type TextKey = keyof typeof si;
export type Dictionary = Record<TextKey, string>;
export type Language = "en" | "si" | "ta";

/** Marks a text in a list outside a component, to be translated when shown. */
export const msg = (text: TextKey): TextKey => text;

/** Puts the values into the {places} of a text, in the order the text needs. */
export function fillParts(
  text: string,
  values: Record<string, ReactNode>,
): ReactNode[] {
  return text
    .split(/(\{\w+\})/)
    .map((part) =>
      part.startsWith("{") && part.slice(1, -1) in values
        ? values[part.slice(1, -1)]
        : part,
    );
}
