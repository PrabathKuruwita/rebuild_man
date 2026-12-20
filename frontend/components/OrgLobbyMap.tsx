"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Organization, NeedItem, Donation, Section } from "@/lib/api";
import {
  Building2,
  Layers,
  CheckCircle2,
  Flame,
  PlayCircle,
  ClipboardList,
  Users,
  AlertTriangle,
  Clock,
  Search,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTheme } from "@/lib/ThemeContext";

interface OrgLobbyMapProps {
  organization: Organization;
  needs: NeedItem[];
  donations?: Donation[];
}

const MIN_ZOOM = 0.45;
const MAX_ZOOM = 1.6;
const ZOOM_STEP = 0.15;

export default function OrgLobbyMap({
  organization,
  needs,
  donations = [],
}: OrgLobbyMapProps) {
  const router = useRouter();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const lineColor = isDark ? "#334155" : "#cbd5e1";

  const [searchTerm, setSearchTerm] = useState("");
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const treeRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  const sectionsList = organization.sections || [];

  // Filter sections by name or head of section name
  const filteredSections = sectionsList.filter(
    (sec) =>
      sec.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (sec.head_of_section &&
        sec.head_of_section.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  // Helper to calculate physically received quantity from fulfilled donations
  const getNeedPhysicallyReceived = (needId: number) => {
    return donations
      .filter((d) => d.need_item === needId && d.status === "FULFILLED")
      .reduce((sum, d) => sum + d.quantity, 0);
  };

  // Calculate Organization-wide global metrics
  const totalOrgRequired = needs.reduce((sum, n) => sum + n.quantity_required, 0);
  const totalOrgReceived = needs.reduce(
    (sum, n) => sum + getNeedPhysicallyReceived(n.id),
    0
  );
  const overallProgress =
    totalOrgRequired > 0
      ? Math.round((totalOrgReceived / totalOrgRequired) * 100)
      : 0;

  // Active donations: status confirmed or fulfilled
  const activeDonations = donations.filter(
    (d) => d.status === "CONFIRMED" || d.status === "FULFILLED"
  );
  const uniqueDonors = new Set(
    activeDonations
      .map((d) => d.donor || d.donor_name || d.government_department)
      .filter(Boolean)
  );
  const totalActiveDonors = uniqueDonors.size;
  const totalSections = sectionsList.length;

  const clampZoom = (val: number) =>
    Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(val * 100) / 100));

  const handleZoomIn = () => setZoom((z) => clampZoom(z + ZOOM_STEP));
  const handleZoomOut = () => setZoom((z) => clampZoom(z - ZOOM_STEP));

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleFitToView = useCallback(() => {
    const viewport = viewportRef.current;
    const tree = treeRef.current;
    if (!viewport || !tree) return;

    const viewportWidth = viewport.clientWidth;
    const treeWidth = tree.scrollWidth;
    if (treeWidth > 0 && viewportWidth > 48) {
      const fitted = Math.min(
        1,
        Math.max(
          MIN_ZOOM,
          Math.floor(((viewportWidth - 48) / treeWidth) * 100) / 100
        )
      );
      setZoom(fitted);
    } else {
      setZoom(1);
    }
    setPan({ x: 0, y: 0 });
  }, []);

  // Auto-fit when filtered sections exceed viewport width
  useEffect(() => {
    if (isCollapsed) return;
    const rafId = requestAnimationFrame(() => {
      const viewport = viewportRef.current;
      const tree = treeRef.current;
      if (!viewport || !tree) return;

      const viewportWidth = viewport.clientWidth;
      const treeWidth = tree.scrollWidth;
      if (treeWidth > viewportWidth - 48 && viewportWidth > 48) {
        const fitted = Math.min(
          1,
          Math.max(
            MIN_ZOOM,
            Math.floor(((viewportWidth - 48) / treeWidth) * 100) / 100
          )
        );
        setZoom(fitted);
        setPan({ x: 0, y: 0 });
      } else {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [filteredSections.length, isCollapsed]);

  // Smooth Ctrl/Meta + wheel zoom on canvas viewport
  useEffect(() => {
    if (isCollapsed) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      setZoom((prev) => clampZoom(prev + delta));
    };

    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, [isCollapsed]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("a, button, input")) return;

    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
    setIsPanning(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    setPan({
      x: dragRef.current.originX + dx,
      y: dragRef.current.originY + dy,
    });
  };

  const endPanning = () => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      setIsPanning(false);
    }
  };

  const renderSectionCard = (
    sec: Section,
    idx: number,
    totalCount: number
  ) => {
    const sectionNeeds = needs.filter((n) => n.section === sec.id);
    const totalCreated = sectionNeeds.length;
    const fulfilled = sectionNeeds.filter(
      (n) =>
        n.quantity_received >= n.quantity_required && n.quantity_required > 0
    ).length;
    const fulfilling = sectionNeeds.filter(
      (n) =>
        n.quantity_received > 0 && n.quantity_received < n.quantity_required
    ).length;
    const notStarted = sectionNeeds.filter(
      (n) => n.quantity_received === 0 && n.quantity_required > 0
    ).length;

    const sectionRequiredQty = sectionNeeds.reduce(
      (sum, n) => sum + n.quantity_required,
      0
    );
    const sectionReceivedQty = sectionNeeds.reduce(
      (sum, n) => sum + getNeedPhysicallyReceived(n.id),
      0
    );
    const sectionProgress =
      sectionRequiredQty > 0
        ? Math.round((sectionReceivedQty / sectionRequiredQty) * 100)
        : 0;

    const hasCritical = sectionNeeds.some(
      (n) =>
        n.priority === "CRITICAL" && n.quantity_received < n.quantity_required
    );

    const pendingDonationsCount = donations.filter(
      (d) =>
        d.status === "PENDING" && sectionNeeds.some((n) => n.id === d.need_item)
    ).length;

    const handleCardClick = (e: React.MouseEvent) => {
      if (dragRef.current.moved) {
        dragRef.current.moved = false;
        return;
      }
      if ((e.target as HTMLElement).closest("a, button")) return;
      router.push(`/organizations?section=${sec.id}`);
    };

    const isFirst = idx === 0;
    const isLast = idx === totalCount - 1;

    return (
      <div key={sec.id} className="relative flex flex-col items-center px-4">
        {/* Top Orthogonal Bus & Branch Connector */}
        <div className="relative w-full h-8 shrink-0">
          {totalCount > 1 && (
            <div
              className={`absolute top-0 h-[2px] ${
                isFirst
                  ? "left-1/2 right-0"
                  : isLast
                    ? "left-0 right-1/2"
                    : "left-0 right-0"
              }`}
              style={{ backgroundColor: lineColor }}
            />
          )}
          {totalCount > 1 && (
            <span
              aria-hidden="true"
              className="absolute -top-[3px] left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-primary z-10"
            />
          )}
          <div
            className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px]"
            style={{ backgroundColor: lineColor }}
          />
          <span
            aria-hidden="true"
            className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white border-2 border-primary z-10"
          />
        </div>

        {/* Peer-to-Peer Horizontal Department Connectivity Bridge */}
        {totalCount > 1 && !isLast && (
          <div
            aria-hidden="true"
            className="absolute top-[68px] -right-4 w-8 border-t-2 border-dashed pointer-events-none"
            style={{ borderColor: lineColor }}
          />
        )}

        {/* Section Card */}
        <div
          onClick={handleCardClick}
          className="relative w-[285px] sm:w-[295px] shrink-0 h-full bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl p-4 flex flex-col transition-colors cursor-pointer"
        >
          {/* Left / Right Peer Port Dots */}
          {totalCount > 1 && !isFirst && (
            <span
              aria-hidden="true"
              className="absolute -left-[5px] top-[31px] w-2.5 h-2.5 rounded-full bg-white border-2 border-slate-400 z-10"
            />
          )}
          {totalCount > 1 && !isLast && (
            <span
              aria-hidden="true"
              className="absolute -right-[5px] top-[31px] w-2.5 h-2.5 rounded-full bg-white border-2 border-slate-400 z-10"
            />
          )}

          {/* Header & Badges + Metrics stacked from top */}
          <div className="flex flex-col flex-1">
            {/* Title & Icon Row */}
            <div className="flex items-center gap-2.5 mb-2.5">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary border border-teal-200/70 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h5
                  className="font-semibold text-slate-900 text-sm leading-snug truncate"
                  title={sec.name}
                >
                  {sec.name}
                </h5>
                <p
                  className="text-xs text-slate-500 truncate"
                  title={
                    sec.head_of_section
                      ? `Head: ${sec.head_of_section}`
                      : "Section Department"
                  }
                >
                  {sec.head_of_section
                    ? `Head: ${sec.head_of_section}`
                    : "Section Department"}
                </p>
              </div>
            </div>

            {/* Status Badges Row */}
            <div className="flex flex-wrap items-center gap-1.5 min-h-[24px] mb-3">
              {hasCritical && (
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md uppercase tracking-wider"
                  title="Critical Needs Unfulfilled"
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Urgent
                </span>
              )}
              {pendingDonationsCount > 0 && (
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md uppercase tracking-wider"
                  title={`${pendingDonationsCount} donation(s) pending confirmation`}
                >
                  <Clock className="w-3 h-3 shrink-0" />
                  {pendingDonationsCount} Pending
                </span>
              )}
              {!hasCritical && pendingDonationsCount === 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  All Clear
                </span>
              )}
            </div>

            {/* Compact 2x2 Semantic Metric Grid */}
            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-200 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                <span className="text-slate-600 font-medium flex items-center gap-1.5 truncate">
                  <ClipboardList className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  Created
                </span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {totalCreated}
                </span>
              </div>

              <div className="bg-emerald-50 border border-emerald-200/70 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                <span className="text-emerald-800 font-medium flex items-center gap-1.5 truncate">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  Fulfilled
                </span>
                <span className="font-bold text-emerald-800 tabular-nums">
                  {fulfilled}
                </span>
              </div>

              <div className="bg-amber-50 border border-amber-200/70 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                <span className="text-amber-800 font-medium flex items-center gap-1.5 truncate">
                  <Flame className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  In Progress
                </span>
                <span className="font-bold text-amber-800 tabular-nums">
                  {fulfilling}
                </span>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                <span className="text-slate-600 font-medium flex items-center gap-1.5 truncate">
                  <PlayCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  Not Started
                </span>
                <span className="font-bold text-slate-700 tabular-nums">
                  {notStarted}
                </span>
              </div>
            </div>

            {/* Inline Preview of Section Needs */}
            {sectionNeeds.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Section Items ({sectionNeeds.length})
                </p>
                <div className="space-y-1 max-h-24 overflow-y-auto pr-0.5">
                  {sectionNeeds.slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-xs bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200"
                    >
                      <span className="font-medium text-slate-700 truncate">
                        {item.name}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600 shrink-0 tabular-nums">
                        {getNeedPhysicallyReceived(item.id)}/{item.quantity_required}
                      </span>
                    </div>
                  ))}
                  {sectionNeeds.length > 3 && (
                    <p className="text-[11px] text-primary font-semibold text-center pt-0.5">
                      +{sectionNeeds.length - 3} more items
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer pinned to bottom of card */}
          <div className="mt-auto pt-3 space-y-3">
            {/* Fulfillment Progress Bar */}
            <div className="pt-3 border-t border-slate-200">
              <div className="flex justify-between items-center text-xs text-slate-500 mb-1.5 font-medium">
                <span>Fulfillment Progress</span>
                <span className="font-semibold text-slate-700 tabular-nums">
                  {sectionProgress}%
                </span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    sectionProgress >= 100
                      ? "bg-emerald-500"
                      : sectionProgress >= 50
                        ? "bg-primary"
                        : sectionProgress > 0
                          ? "bg-amber-500"
                          : "bg-slate-300"
                  }`}
                  style={{ width: `${Math.min(100, sectionProgress)}%` }}
                />
              </div>
            </div>

            {/* Direct Action Buttons */}
            <div className="pt-3 border-t border-slate-200 flex gap-2">
              <Link
                href={`/organizations?section=${sec.id}`}
                className="flex-1 text-center py-1.5 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-colors"
                onClick={(e) => e.stopPropagation()}
              >
                Manage Needs
              </Link>
              <Link
                href={`/admin/donations?section=${sec.id}`}
                className="flex-1 text-center py-1.5 bg-teal-50 hover:bg-teal-100 text-primary text-xs font-semibold rounded-lg border border-teal-200/70 transition-colors"
                onClick={(e) => e.stopPropagation()}
              >
                Track Pledges
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      {/* Header Bar */}
      <div
        className={`px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 ${
          !isCollapsed ? "border-b border-slate-200" : ""
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary border border-teal-200/70 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Organization Lobby Map
            </h3>
            <p className="text-xs text-slate-500">
              Interactive hierarchy of department sections and live need fulfillment
            </p>
          </div>
        </div>

        {/* Zoom Toolbar + Search Control + Collapse Toggle */}
        <div className="flex flex-wrap items-center gap-2.5">
          {!isCollapsed ? (
            <>
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  disabled={zoom <= MIN_ZOOM}
                  title="Zoom Out"
                  aria-label="Zoom Out"
                  className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleResetView}
                  title="Reset Zoom to 100%"
                  className="min-w-[46px] px-1.5 py-1 text-center text-[11px] font-semibold tabular-nums text-slate-700 hover:bg-white rounded-md transition-colors cursor-pointer"
                >
                  {Math.round(zoom * 100)}%
                </button>

                <button
                  type="button"
                  onClick={handleZoomIn}
                  disabled={zoom >= MAX_ZOOM}
                  title="Zoom In"
                  aria-label="Zoom In"
                  className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>

                <div className="w-px h-4 bg-slate-200 mx-0.5" />

                <button
                  type="button"
                  onClick={handleFitToView}
                  title="Fit to View"
                  aria-label="Fit to View"
                  className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleResetView}
                  title="Reset Position & Zoom"
                  aria-label="Reset Position & Zoom"
                  className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="map-section-search"
                  name="section_search"
                  autoComplete="off"
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search section..."
                  aria-label="Search section"
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400 text-slate-800 transition-colors"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                    title="Clear Search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </>
          ) : (
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs font-medium text-slate-600 tabular-nums">
              {totalSections} {totalSections === 1 ? "Section" : "Sections"} &bull; {overallProgress}% Fulfilled
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-expanded={!isCollapsed}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            {isCollapsed ? (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                <span>Expand</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Interactive Zoom & Pan Canvas Viewport */}
      {!isCollapsed && (
      <div
        ref={viewportRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={endPanning}
        onMouseLeave={endPanning}
        className={`relative w-full h-[520px] sm:h-[560px] overflow-hidden bg-slate-50 select-none ${
          isPanning ? "cursor-grabbing" : "cursor-grab"
        }`}
        style={{
          backgroundImage: `radial-gradient(${
            isDark ? "#1e293b" : "#cbd5e1"
          } 1px, transparent 1px)`,
          backgroundSize: "20px 20px",
        }}
      >
        {/* Transform Container */}
        <div className="flex items-start justify-center min-w-full min-h-full pt-7 pb-12 px-8">
          <div
            ref={treeRef}
            className={`flex flex-col items-center ${
              isPanning ? "" : "transition-transform duration-150 ease-out"
            }`}
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: "top center",
            }}
          >
            {/* Root Node: Organization Hub */}
            <div className="relative w-[360px] sm:w-[400px] rounded-xl bg-teal-50 border border-teal-200/80 px-5 py-4">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-lg bg-white border border-teal-200/70 text-primary flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-sm text-slate-900 truncate">
                    {organization.name}
                  </h4>
                  <span className="bg-white text-slate-700 border border-slate-200 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0">
                    {organization.org_type || "Institution"}
                  </span>
                </div>
              </div>

              {/* Overall Progress Bar */}
              <div>
                <div className="flex justify-between items-center text-xs text-slate-600 mb-1.5 font-medium">
                  <span>Overall Need Fulfillment</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {overallProgress}%
                  </span>
                </div>
                <div className="w-full bg-white h-1.5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: `${Math.min(100, overallProgress)}%` }}
                  />
                </div>
              </div>

              {/* Divided Stat Row */}
              <div className="grid grid-cols-3 divide-x divide-slate-200 pt-3 mt-3 border-t border-slate-200 text-center text-xs">
                <div className="px-2">
                  <span className="inline-flex items-center justify-center gap-1 text-slate-600 font-medium">
                    <Layers className="w-3.5 h-3.5 text-primary" />
                    <strong className="text-slate-900 tabular-nums">
                      {totalSections}
                    </strong>{" "}
                    Sections
                  </span>
                </div>
                <div className="px-2">
                  <span className="inline-flex items-center justify-center gap-1 text-slate-600 font-medium">
                    <ClipboardList className="w-3.5 h-3.5 text-primary" />
                    <strong className="text-slate-900 tabular-nums">
                      {needs.length}
                    </strong>{" "}
                    Needs
                  </span>
                </div>
                <div className="px-2">
                  <span className="inline-flex items-center justify-center gap-1 text-slate-600 font-medium">
                    <Users className="w-3.5 h-3.5 text-primary" />
                    <strong className="text-slate-900 tabular-nums">
                      {totalActiveDonors}
                    </strong>{" "}
                    Donors
                  </span>
                </div>
              </div>

              {/* Bottom Center Port Dot */}
              {filteredSections.length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-primary border-2 border-white z-10"
                />
              )}
            </div>

            {/* Vertical Trunk Line */}
            {filteredSections.length > 0 && (
              <div
                className="w-[2px] h-8 shrink-0"
                style={{ backgroundColor: lineColor }}
              />
            )}

            {/* Connected Section Branches Row */}
            {filteredSections.length > 0 ? (
              <div className="flex items-stretch justify-center">
                {filteredSections.map((sec, idx) =>
                  renderSectionCard(sec, idx, filteredSections.length)
                )}
              </div>
            ) : (
              <div className="w-[340px] sm:w-[400px] py-10 px-5 flex flex-col items-center justify-center text-center bg-white rounded-xl border border-dashed border-slate-200 mt-6">
                <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mb-2">
                  <Layers className="w-5 h-5" />
                </div>
                <h4 className="font-semibold text-slate-800 text-sm mb-1">
                  {sectionsList.length > 0
                    ? "No Matching Sections"
                    : "No Sections Registered"}
                </h4>
                <p className="text-xs text-slate-500 max-w-sm">
                  {sectionsList.length > 0
                    ? "No sections match your current search criteria. Try clearing the search."
                    : "No department sections have been registered yet for this organization."}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Bottom-left Floating Legend & Controls Hint */}
        <div className="absolute bottom-3 left-3 pointer-events-none hidden sm:flex items-center gap-3 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-4 h-[2px] inline-block"
              style={{ backgroundColor: lineColor }}
            />
            Primary Hub
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-4 border-t-2 border-dashed inline-block"
              style={{ borderColor: lineColor }}
            />
            Department Link
          </span>
          <span className="text-slate-300">•</span>
          <span>Drag to pan &bull; Ctrl + scroll or +/- to zoom</span>
        </div>
      </div>
      )}
    </div>
  );
}
