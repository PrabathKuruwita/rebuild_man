"use client";

import { useEffect, useState, useCallback, useSyncExternalStore } from "react";

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) {
    return () => {};
  }
  const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener("change", callback);
    return () => mediaQuery.removeEventListener("change", callback);
  } else {
    // Legacy Safari / browsers
    mediaQuery.addListener(callback);
    return () => mediaQuery.removeListener(callback);
  }
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );
}

export interface UseInViewOptions {
  threshold?: number;
  rootMargin?: string;
  once?: boolean;
}

export function useInView<T extends HTMLElement = HTMLDivElement>(
  options: UseInViewOptions = {}
) {
  const { threshold = 0.2, rootMargin = "0px", once = true } = options;
  const [inView, setInView] = useState(false);
  const [element, setElement] = useState<T | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  // Callback ref guarantees observation even if node mounts asynchronously or conditionally
  const ref = useCallback((node: T | null) => {
    setElement(node);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) return;
    if (!element) return;

    if (typeof window === "undefined") return;

    const isVisibleOrPassed = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return false;
      const vh = window.innerHeight || document.documentElement.clientHeight;
      return (rect.top < vh && rect.bottom > 0) || (once && rect.bottom <= 0);
    };

    if (typeof IntersectionObserver === "undefined") {
      const id = requestAnimationFrame(() => setInView(true));
      return () => cancelAnimationFrame(id);
    }

    let stopped = false;

    const markVisible = (
      obs?: IntersectionObserver,
      onScroll?: () => void
    ) => {
      if (stopped) return;
      setInView(true);
      if (once) {
        stopped = true;
        obs?.disconnect();
        if (onScroll) {
          window.removeEventListener("scroll", onScroll);
          window.removeEventListener("resize", onScroll);
        }
      }
    };

    // For tall elements (> 60% of viewport), a non-zero threshold can be unreachable on mobile.
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const rect = element.getBoundingClientRect();
    const effectiveThreshold =
      vh > 0 && rect.height > vh * 0.6 ? 0 : threshold;

    const handleViewportCheck = () => {
      if (stopped) return;
      if (isVisibleOrPassed()) {
        markVisible(observer, handleViewportCheck);
      } else if (!once) {
        setInView(false);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            markVisible(observer, handleViewportCheck);
          } else if (once && entry.boundingClientRect.bottom <= 0) {
            markVisible(observer, handleViewportCheck);
          } else if (!once) {
            setInView(false);
          }
        }
      },
      {
        threshold: effectiveThreshold,
        rootMargin,
      }
    );

    observer.observe(element);
    window.addEventListener("scroll", handleViewportCheck, { passive: true });
    window.addEventListener("resize", handleViewportCheck, { passive: true });

    // Immediate post-layout check in case element is already visible or scrolled past on refresh
    const rafId = requestAnimationFrame(handleViewportCheck);

    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("scroll", handleViewportCheck);
      window.removeEventListener("resize", handleViewportCheck);
    };
  }, [element, threshold, rootMargin, once, prefersReducedMotion]);

  const isInView = prefersReducedMotion ? true : inView;

  return { ref, isInView, prefersReducedMotion };
}
