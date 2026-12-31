"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { useEffect, useRef, useState, Suspense } from "react";
import { scrollToTopInstant } from "@/lib/scrollUtils";
import OrgAdminSidebar from "./OrgAdminSidebar";
import SysAdminSidebar from "./SysAdminSidebar";
import NetworkStatusBanner from "./NetworkStatusBanner";
import LostConnectionPlaceholder from "./LostConnectionPlaceholder";
import {
  retryNetworkConnection,
  useNetworkStatus,
} from "@/lib/useNetworkStatus";
import { isCurrentlyOffline } from "@/lib/api";

function OrgAdminScrollManager() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Never hijack scroll on the public home / donor dashboard route
    if (pathname === "/") {
      return;
    }

    const isProfileTab = searchParams.get("profile") === "true";
    // "Manage Needs" is the ONLY tab that targets /organizations without ?profile=true
    const isManageNeeds = pathname === "/organizations" && !isProfileTab;

    if (isManageNeeds) {
      return;
    }

    // Scroll to the very top immediately
    scrollToTopInstant();

    let hasUserScrolled = false;
    const markUserScrolled = () => {
      hasUserScrolled = true;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Space"].includes(e.code)) {
        hasUserScrolled = true;
      }
    };

    window.addEventListener("wheel", markUserScrolled, { passive: true });
    window.addEventListener("touchmove", markUserScrolled, { passive: true });
    window.addEventListener("keydown", handleKeyDown, { passive: true });

    const safeResetToTop = () => {
      if (!hasUserScrolled) {
        scrollToTopInstant();
      }
    };

    // Staggered timers during initial render to catch micro-delays & state updates
    const timers = [
      setTimeout(safeResetToTop, 50),
      setTimeout(safeResetToTop, 150),
      setTimeout(safeResetToTop, 300),
      setTimeout(safeResetToTop, 600),
      setTimeout(safeResetToTop, 1000),
      setTimeout(safeResetToTop, 1500),
    ];

    // Helper to check if any loading indicator or "Loading data..." is currently in DOM
    const isLoaderActive = () => {
      const mainEl = document.getElementById("org-admin-main") || document.querySelector("main");
      const container = mainEl || document.body;
      return Boolean(
        container.querySelector(".animate-spin") ||
        container.textContent?.includes("Loading data...")
      );
    };

    let wasLoading = isLoaderActive();

    // Observe DOM mutations to detect when async data finishes loading (loader removed)
    const observer = new MutationObserver(() => {
      const currentlyLoading = isLoaderActive();
      if (wasLoading && !currentlyLoading) {
        // Async data loading completed!
        wasLoading = false;
        safeResetToTop();
        requestAnimationFrame(safeResetToTop);
      } else if (currentlyLoading) {
        wasLoading = true;
      } else {
        // Layout change or new cards rendered
        safeResetToTop();
      }
    });

    const targetNode =
      document.getElementById("org-admin-main") ||
      document.querySelector("main") ||
      document.body;

    if (targetNode) {
      observer.observe(targetNode, {
        childList: true,
        subtree: true,
      });
    }

    // Disconnect observer and listeners after 2.5s window
    const cleanupTimer = setTimeout(() => {
      observer.disconnect();
    }, 2500);

    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(cleanupTimer);
      observer.disconnect();
      window.removeEventListener("wheel", markUserScrolled);
      window.removeEventListener("touchmove", markUserScrolled);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [pathname, searchParams]);

  return null;
}

export default function OrgAdminLayoutWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const { isOffline, retryConnection } = useNetworkStatus();
  const wasOfflineRef = useRef(false);

  // Restore hash anchor scrolling cleanly after reconnecting
  useEffect(() => {
    if (isOffline) {
      wasOfflineRef.current = true;
      return;
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      const hash = window.location.hash;
      if (hash && hash.length > 1) {
        const targetId = hash.slice(1);
        const timer = setTimeout(() => {
          const el = document.getElementById(targetId);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }, 250);
        return () => clearTimeout(timer);
      }
    }
  }, [isOffline]);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("sidebar-collapsed") === "true";
    }
    return false;
  });

  const isOrgAdminPath =
    pathname.startsWith("/org-admin") ||
    pathname === "/organizations" ||
    (pathname.startsWith("/organizations/") && pathname.endsWith("/edit")) ||
    pathname === "/admin/donations" ||
    pathname === "/documents" ||
    pathname === "/needs" ||
    pathname === "/notifications";

  const isAdminPath =
    pathname.startsWith("/admin") ||
    pathname === "/organizations" ||
    pathname === "/needs" ||
    pathname === "/documents" ||
    pathname === "/notifications";

  const showSidebar = !loading && user?.role === "ORG_ADMIN" && isOrgAdminPath;
  const showAdminSidebar = !loading && user?.role === "ADMIN" && isAdminPath;
  const hasSidebar = showSidebar || showAdminSidebar;

  useEffect(() => {
    if (typeof window !== "undefined") {
      const root = document.documentElement;
      if (hasSidebar) {
        root.style.setProperty("--sidebar-width", isCollapsed ? "5rem" : "16rem");
      } else {
        root.style.setProperty("--sidebar-width", "0px");
      }
    }
  }, [isCollapsed, hasSidebar]);

  const handleToggleCollapse = () => {
    const newVal = !isCollapsed;
    setIsCollapsed(newVal);
    if (typeof window !== "undefined") {
      localStorage.setItem("sidebar-collapsed", String(newVal));
    }
  };


  // Hard-block accidental form submissions & internal navigations while offline
  // (prevents Next.js hard fallback to browser ERR_INTERNET_DISCONNECTED screens)
  useEffect(() => {
    if (typeof document === "undefined") return;

    const blockSubmit = (event: Event) => {
      if (!isOffline && !isCurrentlyOffline()) return;
      event.preventDefault();
      event.stopPropagation();
    };

    const blockOfflineNav = (event: MouseEvent) => {
      if (!isOffline && !isCurrentlyOffline()) return;
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("mailto:") || href.startsWith("tel:")) {
        return;
      }
      const isInternal =
        href.startsWith("/") ||
        href.startsWith("#") ||
        anchor.origin === window.location.origin;
      if (!isInternal) return;

      event.preventDefault();
      event.stopPropagation();
      void retryNetworkConnection();
    };

    document.addEventListener("submit", blockSubmit, true);
    document.addEventListener("click", blockOfflineNav, true);
    return () => {
      document.removeEventListener("submit", blockSubmit, true);
      document.removeEventListener("click", blockOfflineNav, true);
    };
  }, [isOffline]);

  const renderWorkspaceContent = () => (
    <>
      {!isOffline && <NetworkStatusBanner />}
      {isOffline && (
        <LostConnectionPlaceholder variant="page" onRetry={retryConnection} />
      )}
      <div
        hidden={isOffline}
        aria-hidden={isOffline || undefined}
        inert={isOffline || undefined}
      >
        {children}
      </div>
    </>
  );

  if (showSidebar) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Suspense fallback={null}>
          <OrgAdminScrollManager />
        </Suspense>
        <OrgAdminSidebar isCollapsed={isCollapsed} onToggle={handleToggleCollapse} />
        <main
          id="org-admin-main"
          className={`pt-16 sm:pt-20 transition-all duration-300 ${isCollapsed ? "lg:pl-20" : "lg:pl-64"}`}
        >
          {renderWorkspaceContent()}
        </main>
      </div>
    );
  }

  if (showAdminSidebar) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Suspense fallback={null}>
          <OrgAdminScrollManager />
        </Suspense>
        <SysAdminSidebar isCollapsed={isCollapsed} onToggle={handleToggleCollapse} />
        <main
          id="org-admin-main"
          className={`pt-16 sm:pt-20 transition-all duration-300 ${isCollapsed ? "lg:pl-20" : "lg:pl-64"}`}
        >
          {renderWorkspaceContent()}
        </main>
      </div>
    );
  }

  const isHomePage = pathname === "/";

  return (
    <>
      {!isHomePage && (
        <Suspense fallback={null}>
          <OrgAdminScrollManager />
        </Suspense>
      )}
      <main
        id="org-admin-main"
        className={`min-h-screen ${isHomePage && !isOffline ? "" : "pt-16 sm:pt-20"} ${isOffline ? "bg-slate-50" : ""}`}
      >
        {renderWorkspaceContent()}
      </main>
    </>
  );
}
