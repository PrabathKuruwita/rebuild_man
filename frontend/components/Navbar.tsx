"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { UserCircle, Bell } from "lucide-react";
import MobileNav from "./MobileNav";
import { useNotifications } from "@/lib/NotificationContext";
import { useNetworkStatus } from "@/lib/useNetworkStatus";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const { notifications, unreadCount, markAsRead, markAllAsRead } =
    useNotifications();
  const { isOnline } = useNetworkStatus();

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

  const isSidebarLayout =
    (user?.role === "ORG_ADMIN" && isOrgAdminPath) ||
    (user?.role === "ADMIN" && isAdminPath);

  const navRef = useRef<HTMLElement>(null);

  // Close profile panel on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setShowProfile(false);
      }
    }
    if (showProfile) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showProfile]);

  // Close notifications panel on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(e.target as Node)
      ) {
        setShowNotifications(false);
      }
    }
    if (showNotifications) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showNotifications]);

  const formatTimeAgo = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 1) return "Just now";
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d ago`;
    } catch {
      return "";
    }
  };

  useEffect(() => {
    const handleScroll = () => {
      let threshold = 20;
      if (pathname === "/") {
        const heroSection = document.getElementById("hero-section");
        const donorHeader = document.getElementById("donor-header");

        if (heroSection) {
          // Stay transparent until we scroll past the hero section
          threshold = heroSection.offsetTop + heroSection.offsetHeight - 80;
        } else if (donorHeader) {
          // Change to solid white earlier so it doesn't blend with the white cards that overlap the header
          threshold = donorHeader.offsetTop + donorHeader.offsetHeight - 200;
        } else {
          threshold = window.innerHeight;
        }
      }
      setIsScrolled(window.scrollY > threshold);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    // Initial check on mount
    handleScroll();

    return () => window.removeEventListener("scroll", handleScroll);
  }, [pathname]);

  const handleNavMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const navEl = navRef.current;
    if (!navEl) return;
    const rect = navEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    navEl.style.setProperty("--mx", `${x}px`);
    navEl.style.setProperty("--my", `${y}px`);
  };

  const isSolid = pathname !== "/" || isScrolled;
  const textColor = isSolid ? "text-slate-700" : "text-slate-200";
  const textHoverColor = isSolid ? "hover:text-primary" : "hover:text-white";
  const logoTextColor = isSolid ? "text-primary" : "text-white";

  const btnOutlineClass = isSolid
    ? "text-slate-700 border border-slate-300 hover:bg-slate-50 hover:text-slate-900 rounded-full"
    : "text-white border border-white/30 hover:bg-white/10 hover:border-white rounded-full";
  const navBg = isSolid
    ? "bg-white shadow-sm border-slate-200"
    : "bg-black/10 backdrop-blur-sm border-white/10";

  return (
    <nav
      ref={navRef}
      onMouseMove={handleNavMouseMove}
      className={`fixed top-0 left-0 right-0 h-16 sm:h-20 z-[1020] transition-all duration-300 ${isSidebarLayout ? "navbar-sidebar-offset" : "w-full"} ${navBg} border-b`}
    >
      <div
        className={
          isSidebarLayout
            ? "w-full px-4 sm:px-8"
            : "w-full px-4 sm:px-6 lg:px-8 xl:px-12"
        }
      >
        <div className="flex justify-between items-center h-16 sm:h-20">
          {/* Logo - Responsive sizing */}
          <div
            className={`shrink-0 flex items-center ${isSidebarLayout ? "lg:hidden" : ""}`}
          >
            <Link href="/" className="flex items-center gap-2 sm:gap-3">
              <Image
                src="/images/Parithyaga_Logo.png"
                alt="Parithyaga Logo"
                width={50}
                height={50}
                priority
                loading="eager"
                className="w-15 h-15 object-contain"
              />
              <div className="flex flex-col">
                <span
                  className={`font-black text-lg sm:text-2xl leading-tight tracking-wide transition-colors duration-300 ${logoTextColor}`}
                >
                  PARITHYAGA
                </span>
              </div>
            </Link>
          </div>

          {/* Navigation Links - Hidden below XL, shown on desktop XL */}
          <div className="hidden xl:flex items-center justify-center space-x-6 2xl:space-x-8 flex-1">
            {(!user ||
              (user.role !== "ADMIN" && user.role !== "ORG_ADMIN")) && (
              <>
                <Link
                  href="/"
                  className={`font-label text-sm font-medium transition-colors tracking-wide ${pathname === "/" ? (isSolid ? "text-primary" : "text-white") : textColor} ${textHoverColor}`}
                >
                  {user?.role === "DONOR" ? "Dashboard" : "Home"}
                </Link>
                <Link
                  href="/needs"
                  className={`font-label text-sm font-medium transition-colors tracking-wide ${pathname === "/needs" ? (isSolid ? "text-primary" : "text-white") : textColor} ${textHoverColor}`}
                >
                  Current Needs
                </Link>
                <Link
                  href="/impact"
                  className={`font-label text-sm font-medium transition-colors tracking-wide ${pathname === "/impact" ? (isSolid ? "text-primary" : "text-white") : textColor} ${textHoverColor}`}
                >
                  Our Impact
                </Link>
                <Link
                  href="/about"
                  className={`font-label text-sm font-medium transition-colors tracking-wide ${pathname === "/about" ? (isSolid ? "text-primary" : "text-white") : textColor} ${textHoverColor}`}
                >
                  About Us
                </Link>
                <Link
                  href="/contact"
                  className={`font-label text-sm font-medium transition-colors tracking-wide ${pathname === "/contact" ? (isSolid ? "text-primary" : "text-white") : textColor} ${textHoverColor}`}
                >
                  Contact Us
                </Link>
              </>
            )}
          </div>

          {/* Search + Auth Section */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-auto">
            {/* Desktop Auth Buttons (Unauthenticated) */}
            {!user ? (
              <>
                {/* Full Desktop Buttons (XL+ screens) */}
                <div className="hidden xl:flex items-center gap-2.5 2xl:gap-3">
                  <Link
                    href="/login"
                    className={`text-sm font-medium transition-colors whitespace-nowrap px-1 ${textColor} ${textHoverColor}`}
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/login?tab=org-admin"
                    className={`text-sm font-medium px-4 py-2 transition-all transform hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap ${btnOutlineClass}`}
                  >
                    Register Organization
                  </Link>
                  <Link
                    href="/login?tab=register"
                    className="relative group/nav-donor inline-flex items-center justify-center gap-2 text-sm font-bold px-6 py-2.5 rounded-full text-white overflow-hidden transition-all duration-300 transform hover:-translate-y-0.5 hover:scale-105 active:scale-95 shadow-[0_4px_20px_rgba(13,148,136,0.45)] hover:shadow-[0_6px_25px_rgba(16,185,129,0.7)] ring-1 ring-white/20 whitespace-nowrap"
                  >
                    {/* Vibrant shifting gradient */}
                    <span className="absolute inset-0 bg-gradient-to-r from-teal-600 via-emerald-500 to-cyan-500 bg-[length:200%_auto] animate-gradient-shift"></span>

                    {/* Ambient soft glow aura */}
                    <span className="absolute -inset-0.5 rounded-full bg-emerald-400/40 blur-xs group-hover/nav-donor:opacity-100 transition-opacity animate-pulse-slow -z-10"></span>

                    {/* Continuous passing sheen */}
                    <span className="absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/35 to-transparent -skew-x-12 translate-x-[-150%] animate-btn-shimmer pointer-events-none"></span>

                    <span className="relative z-10 flex items-center gap-1.5 drop-shadow-2xs">
                      Become a Donor
                    </span>
                  </Link>
                </div>

                {/* Mobile Drawer Trigger for screens below XL */}
                <MobileNav isSolid={isSolid} />
              </>
            ) : (
              <div
                className={`${isSidebarLayout ? "hidden lg:flex" : "hidden xl:flex"} items-center gap-2 sm:gap-3`}
              >
                {/* Pulsing System Status */}
                {isSidebarLayout && (
                  <div
                    className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full animate-fade-in mr-2 shrink-0 select-none border ${
                      isOnline
                        ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                        : "bg-rose-50 text-rose-700 border-rose-200"
                    }`}
                  >
                    <span className="relative flex h-2 w-2">
                      <span
                        className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                          isOnline ? "bg-emerald-400" : "bg-rose-400"
                        }`}
                      ></span>
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 ${
                          isOnline ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                      ></span>
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider">
                      {isOnline ? "System Online" : "Offline"}
                    </span>
                  </div>
                )}
                {/* Notifications Bell Dropdown */}
                <div className="relative" ref={notificationsRef}>
                  <button
                    onClick={() => setShowNotifications(!showNotifications)}
                    className={`p-2 rounded-lg transition-colors relative touch-manipulation animate-fade-in ${isSolid ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100" : "text-slate-300 hover:text-white hover:bg-white/10"}`}
                  >
                    <Bell size={20} />
                    {unreadCount > 0 && (
                      <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full border border-white"></span>
                    )}
                  </button>

                  {showNotifications && (
                    <div className="absolute right-0 top-12 w-[380px] sm:w-[420px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-slate-200/80 z-50 overflow-hidden animate-scale-up">
                      {/* Header Row */}
                      <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-100 bg-slate-50/90">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900">
                            Notifications
                          </span>
                          {unreadCount > 0 && (
                            <span className="inline-flex items-center justify-center px-2 py-0.5 text-[10px] font-bold text-teal-700 bg-teal-100/70 rounded-full border border-teal-200/60">
                              {unreadCount} new
                            </span>
                          )}
                        </div>
                        {unreadCount > 0 && (
                          <button
                            onClick={markAllAsRead}
                            className="text-xs font-semibold text-primary hover:text-teal-700 transition-colors touch-manipulation hover:underline underline-offset-2"
                          >
                            Mark all as read
                          </button>
                        )}
                      </div>

                      {/* Notification Items List */}
                      <div className="max-h-80 sm:max-h-96 overflow-y-auto divide-y divide-slate-100">
                        {notifications.length === 0 ? (
                          <div className="px-6 py-10 text-center text-slate-400">
                            <Bell className="w-8 h-8 mx-auto text-slate-300 mb-2 stroke-[1.5]" />
                            <p className="text-sm font-medium text-slate-500">No notifications yet</p>
                            <p className="text-xs text-slate-400 mt-0.5">We&apos;ll alert you when updates arrive.</p>
                          </div>
                        ) : (
                          notifications.slice(0, 5).map((n) => (
                            <div
                              key={n.id}
                              onClick={async () => {
                                if (!n.is_read) {
                                  await markAsRead(n.id);
                                }
                                setShowNotifications(false);
                                router.push(`/notifications?id=${n.id}`);
                              }}
                              className={`px-4 sm:px-5 py-3 sm:py-3.5 flex items-start gap-3 cursor-pointer transition-colors relative ${
                                !n.is_read
                                  ? "bg-teal-50/40 hover:bg-teal-50/70"
                                  : "hover:bg-slate-50/90"
                              }`}
                            >
                              <div className="pt-1.5 shrink-0">
                                {!n.is_read ? (
                                  <span className="block w-2 h-2 rounded-full bg-primary ring-4 ring-primary/20" />
                                ) : (
                                  <span className="block w-2 h-2 rounded-full bg-transparent" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-baseline justify-between gap-3">
                                  <p
                                    className={`text-sm text-slate-900 truncate ${
                                      !n.is_read
                                        ? "font-semibold text-slate-900"
                                        : "font-medium text-slate-800"
                                    }`}
                                    title={n.title}
                                  >
                                    {n.title}
                                  </p>
                                  <span className="text-xs text-slate-400 font-medium shrink-0 whitespace-nowrap">
                                    {formatTimeAgo(n.created_at)}
                                  </span>
                                </div>
                                <p className="text-xs sm:text-[13px] text-slate-600 line-clamp-2 mt-1 leading-relaxed">
                                  {n.message}
                                </p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Footer */}
                      <div className="p-2.5 sm:p-3 border-t border-slate-100 bg-slate-50/90 text-center">
                        <Link
                          href="/notifications"
                          onClick={() => setShowNotifications(false)}
                          className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-primary hover:text-teal-700 py-1.5 px-3 rounded-lg hover:bg-teal-50/80 transition-colors w-full"
                        >
                          <span>View all notifications</span>
                          <span aria-hidden="true" className="text-sm font-semibold leading-none">&rarr;</span>
                        </Link>
                      </div>
                    </div>
                  )}
                </div>

                {/* Profile Trigger */}
                <div
                  className="relative flex items-center gap-2"
                  ref={panelRef}
                >
                  {user.role && (
                    <div className="hidden md:flex flex-col items-end mr-1">
                      <span className="text-[10px] font-bold text-primary uppercase tracking-widest bg-teal-50 px-2.5 py-1 rounded border border-teal-100">
                        {user.role === "ADMIN"
                          ? "ADMIN"
                          : user.role === "ORG_ADMIN"
                            ? "ORG ADMIN"
                            : "DONOR"}
                      </span>
                    </div>
                  )}
                  <button
                    onClick={() => setShowProfile(!showProfile)}
                    className={`w-10 h-10 rounded-full flex items-center justify-center font-bold border transition-all touch-manipulation focus-visible:outline-none ${isSolid ? "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200" : "bg-slate-800 text-white border-slate-700 hover:bg-slate-700"}`}
                  >
                    {user.username.charAt(0).toUpperCase()}
                  </button>

                  {showProfile && (
                    <div className="absolute right-0 top-12 w-64 bg-white rounded-xl shadow-2xl border border-gray-100 z-50 overflow-hidden animate-scale-up">
                      <div className="bg-linear-to-r from-primary to-teal-700 px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center text-white font-bold text-lg">
                            {user.username.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-white font-semibold text-sm">
                              {user.username}
                            </p>
                            <p className="text-teal-100 text-[10px] uppercase tracking-wider font-bold">
                              {user.role}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="p-2">
                        <Link
                          href="/profile"
                          onClick={() => setShowProfile(false)}
                          className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-teal-50 hover:text-primary rounded-lg transition-colors group touch-manipulation"
                        >
                          <UserCircle
                            size={18}
                            className="text-slate-400 group-hover:text-blue-600"
                          />
                          My Profile
                        </Link>

                        <button
                          onClick={() => {
                            setShowProfile(false);
                            logout();
                          }}
                          className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-600 rounded-lg transition-colors group border-t border-slate-50 mt-1 pt-3 touch-manipulation"
                        >
                          <svg
                            className="w-[18px] h-[18px] text-slate-400 group-hover:text-rose-600"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                            />
                          </svg>
                          Sign out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Mobile Actions for Logged in Users */}
            {user && (
              <div
                className={`${isSidebarLayout ? "lg:hidden" : "xl:hidden"} flex items-center gap-1 sm:gap-1.5 ml-auto`}
              >
                <Link
                  href="/notifications"
                  title="Notifications"
                  aria-label="Notifications"
                  className={`p-2 rounded-lg transition-colors relative touch-manipulation flex items-center justify-center ${
                    pathname === "/notifications"
                      ? "text-primary bg-primary/10"
                      : isSolid
                        ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                        : "text-slate-200 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <Bell size={22} />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500 rounded-full border-2 border-white"></span>
                    </span>
                  )}
                </Link>
                <MobileNav isSolid={isSolid} />
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
