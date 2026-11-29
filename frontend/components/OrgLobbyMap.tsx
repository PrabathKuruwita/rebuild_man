import React from "react";
import { Organization, NeedItem, Donation, Section } from "@/lib/api";
import { Building2, Layers, CheckCircle2, Flame, PlayCircle, ClipboardList, Users, AlertTriangle, Clock } from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";

interface OrgLobbyMapProps {
  organization: Organization;
  needs: NeedItem[];
  donations?: Donation[];
}

export default function OrgLobbyMap({ organization, needs, donations = [] }: OrgLobbyMapProps) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = React.useState("");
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
  const totalOrgReceived = needs.reduce((sum, n) => sum + getNeedPhysicallyReceived(n.id), 0);
  const overallProgress = totalOrgRequired > 0 ? Math.round((totalOrgReceived / totalOrgRequired) * 100) : 0;

  // Active donations: status confirmed or fulfilled
  const activeDonations = donations.filter((d) => d.status === "CONFIRMED" || d.status === "FULFILLED");
  // Unique donors based on donor field, fallback to name or government dept
  const uniqueDonors = new Set(
    activeDonations
      .map((d) => d.donor || d.donor_name || d.government_department)
      .filter(Boolean)
  );
  const totalActiveDonors = uniqueDonors.size;
  const totalSections = sectionsList.length;

  const renderSectionCard = (sec: Section, idx: number) => {
    const sectionNeeds = needs.filter((n) => n.section === sec.id);
    const totalCreated = sectionNeeds.length;
    const fulfilled = sectionNeeds.filter(
      (n) => n.quantity_received >= n.quantity_required && n.quantity_required > 0
    ).length;
    const fulfilling = sectionNeeds.filter(
      (n) =>
        n.quantity_received > 0 &&
        n.quantity_received < n.quantity_required
    ).length;
    const notStarted = sectionNeeds.filter(
      (n) => n.quantity_received === 0 && n.quantity_required > 0
    ).length;

    // Fulfillment progress math
    const sectionRequiredQty = sectionNeeds.reduce((sum, n) => sum + n.quantity_required, 0);
    const sectionReceivedQty = sectionNeeds.reduce((sum, n) => sum + getNeedPhysicallyReceived(n.id), 0);
    const sectionProgress = sectionRequiredQty > 0 ? Math.round((sectionReceivedQty / sectionRequiredQty) * 100) : 0;

    // Critical alert check
    const hasCritical = sectionNeeds.some(
      (n) => n.priority === "CRITICAL" && n.quantity_received < n.quantity_required
    );

    // Pending donations count
    const pendingDonationsCount = donations.filter(
      (d) => d.status === "PENDING" && sectionNeeds.some((n) => n.id === d.need_item)
    ).length;

    const handleCardClick = (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest("a, button")) return;
      router.push(`/organizations?section=${sec.id}`);
    };

    return (
      <div
        key={sec.id}
        className="flex flex-col items-center lobby-animate-child w-full max-w-[300px]"
        style={{ animationDelay: `${idx * 0.08 + 0.25}s` }}
      >
        {/* Card container */}
        <div
          onClick={handleCardClick}
          className="h-full w-full bg-slate-50 border border-slate-200 rounded-none p-3.5 shadow-xs hover:border-blue-500 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between cursor-pointer"
        >
          {/* Section Header Top Area */}
          <div>
            {/* Title & Icon Row */}
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-none bg-blue-50 text-blue-600 border border-blue-200/60 flex items-center justify-center shrink-0">
                <Layers size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <h5 className="font-bold text-slate-800 text-sm leading-snug truncate" title={sec.name}>
                  {sec.name}
                </h5>
                <p className="text-xs text-slate-500 font-medium truncate" title={sec.head_of_section ? `Head: ${sec.head_of_section}` : "Section Department"}>
                  {sec.head_of_section ? `Head: ${sec.head_of_section}` : "Section Department"}
                </p>
              </div>
            </div>

            {/* Status Badges Row */}
            <div className="flex items-center gap-1.5 min-h-[24px] mb-2">
              {hasCritical && (
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-none uppercase tracking-wider animate-pulse"
                  title="Critical Needs Unfulfilled"
                >
                  <AlertTriangle size={10} className="shrink-0 text-rose-600" />
                  Urgent
                </span>
              )}
              {pendingDonationsCount > 0 && (
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-none uppercase tracking-wider"
                  title={`${pendingDonationsCount} donation(s) pending confirmation`}
                >
                  <Clock size={10} className="shrink-0 text-amber-600" />
                  {pendingDonationsCount} Pending
                </span>
              )}
              {!hasCritical && pendingDonationsCount === 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 bg-slate-100/80 border border-slate-200/60 px-2 py-0.5 rounded-none">
                  <CheckCircle2 size={10} className="shrink-0 text-emerald-500" />
                  All Clear
                </span>
              )}
            </div>
          </div>

          {/* Need Stats Panel */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
            {/* 1. Created Needs */}
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-600 font-medium flex items-center gap-1.5">
                <ClipboardList size={13} className="text-slate-400" />
                Created Needs
              </span>
              <span className="px-1.5 py-0.5 bg-slate-200/70 text-slate-700 font-bold rounded-none">
                {totalCreated}
              </span>
            </div>

            {/* 2. Fulfilled (100%) */}
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-600 font-medium flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-500" />
                100% Fulfilled
              </span>
              <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded-none">
                {fulfilled}
              </span>
            </div>

            {/* 3. Fulfilling (In progress) */}
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-600 font-medium flex items-center gap-1.5">
                <Flame size={13} className="text-amber-500 animate-pulse" />
                In Progress Fulfilling
              </span>
              <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 font-bold rounded-none">
                {fulfilling}
              </span>
            </div>

            {/* 4. Not Started */}
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-600 font-medium flex items-center gap-1.5">
                <PlayCircle size={13} className="text-slate-400" />
                Not Fulfilled Yet
              </span>
              <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 font-bold rounded-none">
                {notStarted}
              </span>
            </div>

            {/* Inline Preview of Section Needs (No digging required) */}
            {sectionNeeds.length > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-200/70">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Section Items ({sectionNeeds.length})
                </p>
                <div className="space-y-1 max-h-24 overflow-y-auto pr-0.5">
                  {sectionNeeds.slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-xs bg-white px-2 py-1 border border-slate-200/80"
                    >
                      <span className="font-medium text-slate-700 truncate">
                        {item.name}
                      </span>
                      <span className="text-[11px] font-bold text-slate-600 shrink-0 tabular-nums">
                        {getNeedPhysicallyReceived(item.id)}/{item.quantity_required}
                      </span>
                    </div>
                  ))}
                  {sectionNeeds.length > 3 && (
                    <p className="text-[11px] text-blue-600 font-semibold text-center pt-0.5">
                      +{sectionNeeds.length - 3} more items
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* 5. Fulfillment Progress Bar */}
            <div className="mt-2 pt-2 border-t border-slate-200/70">
              <div className="flex justify-between items-center text-xs text-slate-500 mb-1 font-semibold">
                <span>Fulfillment Progress</span>
                <span>{sectionProgress}%</span>
              </div>
              <div className="w-full bg-slate-200 h-1.5 rounded-none overflow-hidden relative">
                <div
                  className={`h-full rounded-none transition-all duration-500 lobby-animate-progress relative overflow-hidden ${sectionProgress >= 100
                    ? "bg-emerald-500"
                    : sectionProgress >= 50
                      ? "bg-blue-500"
                      : sectionProgress > 0
                        ? "bg-amber-500"
                        : "bg-slate-300"
                    }`}
                  style={{ width: `${sectionProgress}%` }}
                >
                  {sectionProgress > 0 && sectionProgress < 100 && (
                    <div className="absolute inset-0 lobby-progress-shimmer pointer-events-none" />
                  )}
                </div>
              </div>
            </div>

            {/* Direct Action Buttons */}
            <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 flex gap-2">
              <Link
                href={`/organizations?section=${sec.id}`}
                className="flex-1 text-center py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-none border border-slate-200 transition-colors"
                onClick={(e) => e.stopPropagation()}
              >
                Manage Needs
              </Link>
              <Link
                href={`/admin/donations?section=${sec.id}`}
                className="flex-1 text-center py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-none border border-blue-200 transition-colors"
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
    <div className="bg-white rounded-none border border-slate-200 p-4 sm:p-5 shadow-sm overflow-hidden animate-in fade-in duration-500">
      {/* Inline styles for lobby animations, scrollbars and progress fills */}
      <style dangerouslySetInnerHTML={{
        __html: `
        @keyframes lobbyFadeInDown {
          from {
            opacity: 0;
            transform: translateY(-12px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes lobbyFadeInUp {
          from {
            opacity: 0;
            transform: translateY(12px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes lobbyGrowHeight {
          from {
            transform: scaleY(0);
          }
          to {
            transform: scaleY(1);
          }
        }
        @keyframes lobbyProgressFill {
          from {
            width: 0;
          }
        }
        @keyframes lobbyShimmer {
          0% {
            background-position: -200% 0;
          }
          100% {
            background-position: 200% 0;
          }
        }
        .lobby-animate-parent {
          animation: lobbyFadeInDown 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .lobby-animate-child {
          animation: lobbyFadeInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          opacity: 0;
        }
        .lobby-animate-line-y {
          animation: lobbyGrowHeight 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          transform-origin: top;
          transform: scaleY(0);
        }
        .lobby-animate-progress {
          animation: lobbyProgressFill 1.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          transform-origin: left;
        }
        .lobby-progress-shimmer {
          background-image: linear-gradient(
            90deg,
            rgba(255, 255, 255, 0) 0%,
            rgba(255, 255, 255, 0.3) 50%,
            rgba(255, 255, 255, 0) 100%
          );
          background-size: 200% 100%;
          animation: lobbyShimmer 2.2s infinite linear;
        }
      `}} />

      <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="text-center sm:text-left">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center justify-center sm:justify-start gap-2">
            <Building2 className="text-blue-600" size={18} />
            Organization Lobby Map
          </h3>
          <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
            Interactive bird&apos;s-eye view of sections and real-time need fulfillment
          </p>
        </div>

        {/* Search Control */}
        <div className="flex flex-wrap items-center gap-3 justify-center sm:justify-end">
          {/* Search Input */}
          <div className="relative w-56">
            <input
              id="map-section-search"
              name="section_search"
              autoComplete="off"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search section..."
              aria-label="Search section"
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-none focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 font-medium transition-all"
            />
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600"
                title="Clear Search"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Compact Diagram Container — all details visible at a glance */}
      <div className="flex flex-col items-center py-2 w-full">
        {/* Parent Box: Organization */}
        <div className="relative group flex flex-col items-center lobby-animate-parent">
          <div className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white rounded-none px-5 py-3.5 shadow-sm w-full max-w-xs sm:w-80 text-center transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md cursor-pointer">
            <div className="flex items-center justify-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-none bg-white/15 flex items-center justify-center shrink-0">
                <Building2 size={18} />
              </div>
              <div className="text-left min-w-0">
                <h4 className="font-bold text-sm sm:text-base tracking-tight leading-tight truncate">
                  {organization.name}
                </h4>
                <span className="inline-block text-[10px] px-2 py-0.5 bg-white/15 rounded-none font-semibold uppercase tracking-wider mt-0.5">
                  {organization.org_type || "Institution"}
                </span>
              </div>
            </div>

            {/* Overall Progress Bar */}
            <div className="mb-2.5 text-left">
              <div className="flex justify-between items-center text-xs text-indigo-100 mb-1 font-semibold">
                <span>Overall Need Fulfilling</span>
                <span>{overallProgress}%</span>
              </div>
              <div className="w-full bg-white/20 h-1.5 rounded-none overflow-hidden relative">
                <div
                  className="h-full bg-white rounded-none transition-all duration-500 lobby-animate-progress relative overflow-hidden"
                  style={{ width: `${overallProgress}%` }}
                >
                  {overallProgress > 0 && overallProgress < 100 && (
                    <div className="absolute inset-0 lobby-progress-shimmer pointer-events-none" />
                  )}
                </div>
              </div>
            </div>

            {/* Key Global Stats */}
            <div className="flex justify-around items-center pt-2 border-t border-white/15 text-xs">
              <div className="flex items-center gap-1 text-indigo-100" title="Total Sections">
                <Layers size={13} className="text-indigo-200" />
                <span className="font-bold text-white">{totalSections}</span>
                <span className="text-[11px] text-indigo-200/90">Sections</span>
              </div>
              <div className="w-px h-3.5 bg-white/15" />
              <div className="flex items-center gap-1 text-indigo-100" title="Total Needs">
                <ClipboardList size={13} className="text-indigo-200" />
                <span className="font-bold text-white">{needs.length}</span>
                <span className="text-[11px] text-indigo-200/90">Needs</span>
              </div>
              <div className="w-px h-3.5 bg-white/15" />
              <div className="flex items-center gap-1 text-indigo-100" title="Active Donors">
                <Users size={13} className="text-indigo-200" />
                <span className="font-bold text-white">{totalActiveDonors}</span>
                <span className="text-[11px] text-indigo-200/90">Donors</span>
              </div>
            </div>
          </div>

          {/* Vertical stem down from parent */}
          {filteredSections.length > 0 && (
            <div
              className="w-px h-5 bg-slate-300 lobby-animate-line-y"
              style={{ animationDelay: "0.2s" }}
            />
          )}
        </div>

        {filteredSections.length > 0 ? (
          /* Centered, compact wrapping section cards right under the parent node */
          <div className="flex flex-wrap justify-center gap-4 w-full px-2 mt-1 min-w-0">
            {filteredSections.map((sec, idx) => renderSectionCard(sec, idx))}
          </div>
        ) : (
          <div className="py-8 px-5 flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-none border border-dashed border-slate-200 mx-4 mt-3">
            <div className="w-10 h-10 rounded-none bg-slate-100 text-slate-400 flex items-center justify-center mb-2">
              <Layers size={18} />
            </div>
            <h4 className="font-heading font-bold text-slate-800 text-sm mb-1">
              {sectionsList.length > 0 ? "No Matching Sections" : "No Sections Registered"}
            </h4>
            <p className="font-body text-xs text-slate-500 max-w-sm">
              {sectionsList.length > 0
                ? "No sections match your current search criteria. Try clearing the search."
                : "No department sections have been registered yet for this organization."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
