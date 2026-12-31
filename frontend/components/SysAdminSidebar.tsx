"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  UserCheck,
  List,
  Users,
  FileText,
  Camera,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Palette,
} from "lucide-react";
import { useTheme } from "@/lib/ThemeContext";
import { useAuth } from "@/lib/AuthContext";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import AdminPaletteModal from "./AdminPaletteModal";
import NeedMapLogo from "./NeedMapLogo";

interface SysAdminSidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  active: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export default function SysAdminSidebar({
  isCollapsed,
  onToggle,
}: SysAdminSidebarProps) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const { isOffline } = useNetworkStatus();
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  const navGroups: NavGroup[] = [
    {
      title: "Overview",
      items: [
        {
          label: "Dashboard",
          href: "/admin",
          icon: <LayoutDashboard className="w-[17px] h-[17px]" strokeWidth={1.75} />,
          active: pathname === "/admin",
        },
      ],
    },
    {
      title: "Operations",
      items: [
        {
          label: "Manage Organizations",
          href: "/organizations",
          icon: <Building2 className="w-[17px] h-[17px]" strokeWidth={1.75} />,
          active: pathname === "/organizations",
        },
        {
          label: "Manage Approvals",
          href: "/admin/approvals",
          icon: <UserCheck className="w-[17px] h-[17px]" strokeWidth={1.75} />,
          active: pathname.startsWith("/admin/approvals"),
        },
        {
          label: "All Needs",
          href: "/needs",
          icon: <List className="w-[17px] h-[17px]" strokeWidth={1.75} />,
          active: pathname === "/needs",
        },
        {
          label: "Community Issues",
          href: "/admin/community-issues",
          icon: <Camera className="w-[17px] h-[17px]" strokeWidth={1.75} />,
          active: pathname.startsWith("/admin/community-issues"),
        },
      ],
    },
    {
      title: "Directory & Tools",
      items: [
        {
          label: "View Donors",
          href: "/admin/donors",
          icon: <Users className="w-[17px] h-[17px]" strokeWidth={1.75} />,
          active: pathname.startsWith("/admin/donors"),
        },
        {
          label: "AI Uploads",
          href: "/documents",
          icon: <FileText className="w-[17px] h-[17px]" strokeWidth={1.75} />,
          active: pathname === "/documents",
        },
      ],
    },
  ];

  return (
    <aside
      className={`admin-flat hidden lg:flex flex-col fixed top-0 left-0 bottom-0 bg-white border-r border-slate-200 z-[1030] transition-[width] duration-200 ${
        isCollapsed ? "w-20" : "w-64"
      }`}
    >
      <div className="flex flex-col flex-1 overflow-y-auto">
        {/* Sidebar Header with Brand */}
        <div
          className={`h-16 sm:h-20 flex items-center border-b border-slate-200 shrink-0 ${
            isCollapsed ? "justify-center px-0" : "px-5"
          }`}
        >
          <Link
            href="/"
            aria-disabled={isOffline}
            tabIndex={isOffline ? -1 : undefined}
            className={`flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg p-1 ${
              isOffline ? "opacity-50 pointer-events-none" : ""
            }`}
          >
            <NeedMapLogo
              size="sm"
              collapsed={isCollapsed}
              subtitle="Admin Console"
            />
          </Link>
        </div>

        {/* Grouped Navigation */}
        <nav
          className={`flex-1 px-3 py-4 space-y-5 ${
            isOffline ? "opacity-50 pointer-events-none select-none" : ""
          }`}
        >
          {navGroups.map((group, groupIdx) => (
            <div key={group.title}>
              {isCollapsed ? (
                groupIdx > 0 && <div className="my-2 mx-3 border-t border-slate-200" />
              ) : (
                <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </div>
              )}

              <div className="space-y-1">
                {group.items.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    tabIndex={isOffline ? -1 : undefined}
                    aria-disabled={isOffline}
                    title={
                      isOffline
                        ? "Unavailable while offline"
                        : isCollapsed
                          ? item.label
                          : undefined
                    }
                    className={`group relative transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      isCollapsed
                        ? "flex items-center justify-center w-10 h-10 mx-auto rounded-lg"
                        : "flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px]"
                    } ${
                      item.active
                        ? "bg-teal-50 text-primary font-semibold"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium"
                    }`}
                  >
                    {item.active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-primary"
                      />
                    )}
                    <span
                      className={`shrink-0 transition-colors duration-150 ${
                        item.active
                          ? "text-primary"
                          : "text-slate-400 group-hover:text-slate-700"
                      }`}
                    >
                      {item.icon}
                    </span>
                    {!isCollapsed && (
                      <span className="whitespace-nowrap truncate">{item.label}</span>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Structured Footer */}
        <div className="border-t border-slate-200 p-3 space-y-1 mt-auto">
          {user?.role === "ADMIN" && (
            <button
              type="button"
              disabled={isOffline}
              aria-disabled={isOffline}
              onClick={() => {
                if (isOffline) return;
                setIsPaletteOpen(true);
              }}
              title={
                isOffline
                  ? "Unavailable while offline"
                  : "Customize System Color Palette"
              }
              className={`w-full text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isCollapsed
                  ? "flex items-center justify-center w-10 h-10 mx-auto"
                  : "flex items-center justify-between px-3 py-2 text-[13px] font-medium"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span className="text-slate-500 shrink-0 relative">
                  <Palette className="w-[17px] h-[17px]" strokeWidth={1.75} />
                  {isCollapsed && (
                    <span
                      className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-white"
                      style={{ backgroundColor: "var(--color-primary, #0d9488)" }}
                    />
                  )}
                </span>
                {!isCollapsed && <span className="whitespace-nowrap">Color Palette</span>}
              </span>
              {!isCollapsed && (
                <span
                  className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                  style={{ backgroundColor: "var(--color-primary, #0d9488)" }}
                />
              )}
            </button>
          )}

          <button
            type="button"
            disabled={isOffline}
            aria-disabled={isOffline}
            onClick={() => {
              if (isOffline) return;
              toggleTheme();
            }}
            title={
              isOffline
                ? "Unavailable while offline"
                : theme === "dark"
                  ? "Switch to Light Mode"
                  : "Switch to Dark Mode"
            }
            className={`w-full text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              isCollapsed
                ? "flex items-center justify-center w-10 h-10 mx-auto"
                : "flex items-center justify-between px-3 py-2 text-[13px] font-medium"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <span className="text-slate-500 shrink-0">
                {theme === "dark" ? (
                  <Sun className="w-[17px] h-[17px]" strokeWidth={1.75} />
                ) : (
                  <Moon className="w-[17px] h-[17px]" strokeWidth={1.75} />
                )}
              </span>
              {!isCollapsed && (
                <span className="whitespace-nowrap">
                  {theme === "dark" ? "Light Mode" : "Dark Mode"}
                </span>
              )}
            </span>
            {!isCollapsed && (
              <span
                aria-hidden="true"
                className={`w-7 h-4 rounded-full p-0.5 transition-colors duration-150 flex items-center ${
                  theme === "dark" ? "bg-primary justify-end" : "bg-slate-200 justify-start"
                }`}
              >
                <span className="w-3 h-3 rounded-full bg-white" />
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={isOffline}
            aria-disabled={isOffline}
            onClick={() => {
              if (isOffline) return;
              onToggle();
            }}
            title={
              isOffline
                ? "Unavailable while offline"
                : isCollapsed
                  ? "Expand Sidebar"
                  : "Collapse Sidebar"
            }
            className={`w-full text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              isCollapsed
                ? "flex items-center justify-center w-10 h-10 mx-auto"
                : "flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium"
            }`}
          >
            <span className="text-slate-500 shrink-0">
              {isCollapsed ? (
                <PanelLeftOpen className="w-[17px] h-[17px]" strokeWidth={1.75} />
              ) : (
                <PanelLeftClose className="w-[17px] h-[17px]" strokeWidth={1.75} />
              )}
            </span>
            {!isCollapsed && <span className="whitespace-nowrap">Collapse Sidebar</span>}
          </button>
        </div>
      </div>

      {user?.role === "ADMIN" && (
        <AdminPaletteModal
          isOpen={isPaletteOpen}
          onClose={() => setIsPaletteOpen(false)}
        />
      )}
    </aside>
  );
}
