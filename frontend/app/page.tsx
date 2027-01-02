"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Organization,
  getOrganizations,
  NeedItem,
  getNeeds,
  SystemStats,
  getSystemStats,
  getPublicRecentDonations,
  PublicDonation,
  isNetworkApiError,
  unitLabels,
} from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import { useAuth } from "@/lib/AuthContext";
import AnimatedStat from "@/components/AnimatedStat";
import HomeFooter from "@/components/HomeFooter";

const DonorDashboard = dynamic(() => import("@/components/DonorDashboard"), {
  ssr: false,
  loading: () => <StandardLoader />,
});

const AdvancedSriLankaMap = dynamic(
  () => import("@/components/AdvancedSriLankaMap"),
  {
    ssr: false,
    loading: () => <StandardLoader variant="section" />,
  },
);

const AnalyticsLineChart = dynamic(
  () => import("@/components/AnalyticsLineChart"),
  {
    ssr: false,
    loading: () => <StandardLoader variant="section" />,
  },
);
import {
  ShieldCheck,
  Eye,
  Activity,
  Heart,
  Building,
  CheckCircle2,
  HandHeart,
  CheckCircle,
  Navigation,
  ArrowRight,
  Shield,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { useT } from "@/lib/i18n";


interface SuccessStory {
  id?: number;
  title: string;
  name: string;
  orgName: string;
  progress: number;
  quantityReceived?: number;
  quantityRequired?: number;
  unit: NeedItem["unit"];
}

export default function Home() {
  const t = useT();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [urgentNeed, setUrgentNeed] = useState<NeedItem | null>(null);
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [recentDonations, setRecentDonations] = useState<PublicDonation[]>([]);
  const [stories, setStories] = useState<SuccessStory[]>([]);
  const { user, loading: authLoading } = useAuth();
  const [statsVisible, setStatsVisible] = useState(false);
  const [storiesVisible, setStoriesVisible] = useState(false);
  const statsSectionRef = useRef<HTMLElement | null>(null);
  const storiesSectionRef = useRef<HTMLElement | null>(null);
  const cardsTrackRef = useRef<HTMLDivElement | null>(null);
  const howItWorksSectionRef = useRef<HTMLElement | null>(null);
  const [howItWorksVisible, setHowItWorksVisible] = useState(false);
  const [carouselPage, setCarouselPage] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [cardsPerPage, setCardsPerPage] = useState(3);

  // Responsive cards per page
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setCardsPerPage(3);
      } else if (window.innerWidth >= 640) {
        setCardsPerPage(2);
      } else {
        setCardsPerPage(1);
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const totalCarouselPages = Math.max(
    1,
    Math.ceil(stories.length / cardsPerPage),
  );
  const visibleCarouselPage = Math.min(carouselPage, totalCarouselPages - 1);

  // Auto advance carousel every 4.5 seconds if not paused
  useEffect(() => {
    if (stories.length <= cardsPerPage || isCarouselPaused) return;

    const interval = setInterval(() => {
      setCarouselPage((prev) => (prev + 1) % totalCarouselPages);
    }, 4500);

    return () => clearInterval(interval);
  }, [stories.length, cardsPerPage, isCarouselPaused, totalCarouselPages]);

  const handlePrevSlide = () => {
    setCarouselPage(
      (prev) => (prev - 1 + totalCarouselPages) % totalCarouselPages,
    );
  };

  const handleNextSlide = () => {
    setCarouselPage((prev) => (prev + 1) % totalCarouselPages);
  };

  useEffect(() => {
    if (authLoading || user?.role === "DONOR") return;
    const node = statsSectionRef.current;
    if (!node) return;

    if (typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              setStatsVisible(true);
              observer.disconnect();
              break;
            }
          }
        },
        { threshold: 0.15 },
      );
      observer.observe(node);
      return () => observer.disconnect();
    } else {
      const handleScroll = () => {
        const rect = node.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.85 && rect.bottom >= 0) {
          setStatsVisible(true);
          window.removeEventListener("scroll", handleScroll);
        }
      };
      window.addEventListener("scroll", handleScroll, { passive: true });
      return () => window.removeEventListener("scroll", handleScroll);
    }
  }, [authLoading, user?.role]);

  useEffect(() => {
    if (authLoading || user?.role === "DONOR" || stories.length === 0) return;
    const node = cardsTrackRef.current || storiesSectionRef.current;
    if (!node) return;

    if (typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              setStoriesVisible(true);
              observer.disconnect();
              break;
            }
          }
        },
        {
          // Trigger directly when cards container enters viewport
          threshold: 0.2,
          rootMargin: "0px 0px -40px 0px",
        },
      );
      observer.observe(node);
      return () => observer.disconnect();
    } else {
      const handleScroll = () => {
        const rect = node.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.8 && rect.bottom >= 0) {
          setStoriesVisible(true);
          window.removeEventListener("scroll", handleScroll);
        }
      };
      window.addEventListener("scroll", handleScroll, { passive: true });
      return () => window.removeEventListener("scroll", handleScroll);
    }
  }, [authLoading, user?.role, stories.length]);

  // Observer for How It Works section entrance on first scroll
  useEffect(() => {
    if (authLoading || user?.role === "DONOR") return;
    const node = howItWorksSectionRef.current;
    if (!node) return;

    if (typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              setHowItWorksVisible(true);
              observer.disconnect();
              break;
            }
          }
        },
        { threshold: 0.2, rootMargin: "0px 0px -40px 0px" },
      );
      observer.observe(node);
      return () => observer.disconnect();
    } else {
      const handleScroll = () => {
        const rect = node.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.85 && rect.bottom >= 0) {
          setHowItWorksVisible(true);
          window.removeEventListener("scroll", handleScroll);
        }
      };
      window.addEventListener("scroll", handleScroll, { passive: true });
      return () => window.removeEventListener("scroll", handleScroll);
    }
  }, [authLoading, user?.role]);

  const [currentContentIndex, setCurrentContentIndex] = useState(0);
  const heroScenes = [
    {
      id: "donations",
      step: "01",
      label: t("Direct Hospital Donations"),
      image: "/images/hero-donation-relief-light.jpg",
      alt: t("Healthcare staff and community coordinators organizing essential medical supplies in a bright hospital hall"),
    },
    {
      id: "management",
      step: "02",
      label: t("Organization Management"),
      image: "/images/hero-org-management-light.jpg",
      alt: t("Hospital administrators managing departmental needs and donation logistics in a bright coordination center"),
    },
  ];
  const heroContents = [
    {
      sceneIndex: 0,
      prefix: t("The trusted platform to donate directly to"),
      highlight: t("Hospitals & Relief"),
      suffix: t("that need it most."),
      subtext: t(
        "NeedMap connects generous donors with verified hospitals across Sri Lanka. Browse real, urgent ward needs and contribute in minutes.",
      ),
    },
    {
      sceneIndex: 1,
      prefix: t("End-to-end management for"),
      highlight: t("Hospital Teams"),
      suffix: t("behind every donation."),
      subtext: t(
        "Organizations manage internal wards, upload AI-extracted need lists, track live inventory coverage, and verify every incoming delivery.",
      ),
    },
    {
      sceneIndex: 0,
      prefix: t("Turning community generosity into"),
      highlight: t("Verified Care"),
      suffix: t("where it saves lives."),
      subtext: t(
        "See exact unit targets, confirm real hospital requests, and watch your medical supplies reach the right wards with full accountability.",
      ),
    },
    {
      sceneIndex: 1,
      prefix: t("Coordinating sections, pledges, and"),
      highlight: t("Real-Time Relief"),
      suffix: t("in one system."),
      subtext: t(
        "From departmental coordination maps to nationwide analytics, NeedMap powers every operational step behind each contribution.",
      ),
    },
  ];
  const activeSceneIndex = heroContents[currentContentIndex]?.sceneIndex ?? 0;

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentContentIndex((prev) => (prev + 1) % heroContents.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [currentContentIndex, heroContents.length]);

  const [loadFailed, setLoadFailed] = useState(false);
  const fetchData = useCallback(
    async (
      isBackground = false,
      shouldApply: () => boolean = () => true,
    ) => {
      try {
        const [orgsRes, needsRes, statsRes, donationsRes] =
          await Promise.allSettled([
            getOrganizations(true),
            getNeeds(undefined, undefined, true),
            getSystemStats(),
            getPublicRecentDonations(),
          ]);

        if (!shouldApply()) return;
        setLoadFailed(
          [orgsRes, needsRes, statsRes].some(
            (result) =>
              result.status === "rejected" && !isNetworkApiError(result.reason),
          ),
        );

      const orgs = orgsRes.status === "fulfilled" ? orgsRes.value : [];
      const allNeeds = needsRes.status === "fulfilled" ? needsRes.value : [];
      const systemStats =
        statsRes.status === "fulfilled" ? statsRes.value : null;
      const donations =
        donationsRes.status === "fulfilled" ? donationsRes.value : [];

      if (orgsRes.status === "fulfilled") {
        setOrganizations(orgs);
      }
      if (statsRes.status === "fulfilled") {
        setStats(systemStats);
      }
      if (donationsRes.status === "fulfilled") {
        const rawDonations = donations || [];
        // Group and interleave donations across organizations to showcase diverse donor contributions
        const orgMap = new Map<string, PublicDonation[]>();
        rawDonations.forEach((d) => {
          const org = d.organization_name || "Organization";
          if (!orgMap.has(org)) {
            orgMap.set(org, []);
          }
          orgMap.get(org)!.push(d);
        });

        if (orgMap.size > 1) {
          const interleaved: PublicDonation[] = [];
          const orgGroups = Array.from(orgMap.values());
          const maxCount = Math.max(...orgGroups.map((g) => g.length));
          for (let i = 0; i < maxCount; i++) {
            for (const group of orgGroups) {
              if (i < group.length) {
                interleaved.push(group[i]);
              }
            }
          }
          setRecentDonations(interleaved);
        } else {
          setRecentDonations(rawDonations);
        }
      }

      if (needsRes.status === "fulfilled" && allNeeds.length > 0) {
        // Filter for active, unfulfilled critical needs across all registered organizations
        const urgentNeeds = allNeeds.filter(
          (n) =>
            n.priority === "CRITICAL" &&
            n.quantity_confirmed < n.quantity_required,
        );

        if (urgentNeeds.length > 0) {
          // Rank by least fulfilled (lowest fulfillment ratio) and newest (most recently created)
          const sortedNeeds = urgentNeeds.sort((a, b) => {
            // 1. Least fulfilled ratio first (e.g. 0% fulfilled before 30% fulfilled)
            const ratioA =
              a.quantity_required > 0
                ? a.quantity_confirmed / a.quantity_required
                : 0;
            const ratioB =
              b.quantity_required > 0
                ? b.quantity_confirmed / b.quantity_required
                : 0;

            // If there is a noticeable difference in fulfillment ratio, prioritize least fulfilled
            if (Math.abs(ratioA - ratioB) > 0.05) {
              return ratioA - ratioB;
            }

            // 2. Newest critical need first (latest created_at timestamp)
            const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
            const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
            if (dateB !== dateA) {
              return dateB - dateA;
            }

            // 3. Fallback: highest remaining shortage
            const remainingA = a.quantity_required - a.quantity_confirmed;
            const remainingB = b.quantity_required - b.quantity_confirmed;
            return remainingB - remainingA;
          });
          setUrgentNeed(sortedNeeds[0]);
        } else {
          // If no unfulfilled critical need, find newest critical need or newest registered need
          const anyCritical = allNeeds
            .filter((n) => n.priority === "CRITICAL")
            .sort(
              (a, b) =>
                new Date(b.created_at || 0).getTime() -
                new Date(a.created_at || 0).getTime(),
            );

          if (anyCritical.length > 0) {
            setUrgentNeed(anyCritical[0]);
          } else {
            const sortedAll = [...allNeeds].sort(
              (a, b) =>
                new Date(b.created_at || 0).getTime() -
                new Date(a.created_at || 0).getTime(),
            );
            setUrgentNeed(sortedAll[0] || null);
          }
        }

        // Compute top 6 success story needs across all organizations with fair diversity
        // Strictly only show needs where required quantity === received quantity (no surplus, fully fulfilled)
        const eligibleNeeds = allNeeds
          .filter(
            (n) =>
              n.quantity_required > 0 &&
              n.quantity_received === n.quantity_required,
          )
          .map((n) => {
            return {
              id: n.id,
              name: n.name,
              orgName:
                n.section_detail?.organization_name || "Verified Facility",
              progress: 100,
              quantityReceived: n.quantity_received,
              quantityRequired: n.quantity_required,
              unit: n.unit,
              createdAt: n.created_at ? new Date(n.created_at).getTime() : 0,
            };
          })
          .sort((a, b) => b.createdAt - a.createdAt);

        // Group by organization to ensure diverse representation across different organizations
        const orgBuckets = new Map<string, typeof eligibleNeeds>();
        const seenNames = new Set<string>();
        for (const item of eligibleNeeds) {
          const nameKey = `${item.name.toLowerCase().trim()}_${item.orgName.toLowerCase().trim()}`;
          if (seenNames.has(nameKey)) continue;
          seenNames.add(nameKey);

          const list = orgBuckets.get(item.orgName) || [];
          list.push(item);
          orgBuckets.set(item.orgName, list);
        }

        const selectedStories: typeof eligibleNeeds = [];
        let maxOrgItems = 0;
        orgBuckets.forEach((list) => {
          if (list.length > maxOrgItems) maxOrgItems = list.length;
        });

        for (let round = 0; round < maxOrgItems; round++) {
          for (const [, list] of orgBuckets) {
            if (round < list.length && selectedStories.length < 6) {
              selectedStories.push(list[round]);
            }
          }
          if (selectedStories.length >= 6) break;
        }

        // Fill remaining slots up to 6 if needed from remaining eligible items
        if (
          selectedStories.length < 6 &&
          eligibleNeeds.length > selectedStories.length
        ) {
          const selectedKeys = new Set(
            selectedStories.map(
              (s) =>
                `${s.name.toLowerCase().trim()}_${s.orgName.toLowerCase().trim()}`,
            ),
          );
          for (const item of eligibleNeeds) {
            const key = `${item.name.toLowerCase().trim()}_${item.orgName.toLowerCase().trim()}`;
            if (!selectedKeys.has(key) && selectedStories.length < 6) {
              selectedKeys.add(key);
              selectedStories.push(item);
            }
          }
        }

        const storiesList: SuccessStory[] = selectedStories.map(
          (item, index) => ({
            id: item.id,
            title: `Success Story ${index + 1}`,
            name: item.name,
            orgName: item.orgName,
            progress: item.progress,
            quantityReceived: item.quantityReceived,
            quantityRequired: item.quantityRequired,
            unit: item.unit,
          }),
        );

        setStories(storiesList);
      }
    } catch (err) {
      console.warn(
        "Backend API not available. Start with: python manage.py runserver",
        err instanceof Error ? err.message : "Failed to load data",
      );
    } finally {
      if (!isBackground && shouldApply()) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (authLoading || user?.role === "DONOR") return;

    let isMounted = true;
    let latestRequestId = 0;

    const runFetch = (isBackground: boolean) => {
      if (!isMounted) return;
      const requestId = ++latestRequestId;
      void fetchData(
        isBackground,
        () => isMounted && requestId === latestRequestId,
      );
    };

    // Initial fetch
    queueMicrotask(() => {
      runFetch(false);
    });

    // Auto-refresh data every 30 seconds for real-time synchronization
    const pollInterval = setInterval(() => {
      runFetch(true);
    }, 30000);

    // Refresh immediately when window/tab regains visibility
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        runFetch(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchData, authLoading, user?.role]);

  if (authLoading) return <StandardLoader />;

  if (user?.role === "DONOR") {
    return <DonorDashboard />;
  }

  const urgentUnit = t(
    (urgentNeed && unitLabels[urgentNeed.unit]) || "Units",
  );

  // Real-time backend stats with graceful zero defaults
  const provinces =
    stats?.provinces_covered ??
    (organizations.length > 0
      ? new Set(organizations.map((o) => o.district).filter(Boolean)).size
      : 0);
  const totalOrgs = stats?.verified_hospitals ?? organizations.length;
  const donorsOnboarded = stats?.donors_onboarded ?? 0;
  const deliverySuccessRate = stats?.delivery_success_rate ?? 0;

  return (
    <div className="min-h-screen bg-white font-sans overflow-x-clip">
      {loadFailed && (
        <div
          role="alert"
          className="fixed bottom-4 left-4 right-20 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-50 bg-white border border-rose-200 rounded-xl shadow-lg px-4 py-3 flex items-center gap-4 text-sm text-slate-700"
        >
          <span>{t("Some information on this page could not be loaded.")}</span>
          <button
            type="button"
            onClick={() => void fetchData()}
            className="font-semibold text-primary hover:text-teal-700 cursor-pointer"
          >
            {t("Retry")}
          </button>
        </div>
      )}
      {/* Hero Section */}
      <section
        id="hero-section"
        className="relative bg-[#030B1C] overflow-hidden flex flex-col justify-center min-h-[680px] lg:min-h-screen pt-24 sm:pt-28 pb-20 sm:pb-24 lg:pt-20 lg:pb-16"
      >
        {/* Dual-Scene Transitioning Background Images & Balanced Scrim */}
        <div className="absolute inset-0 z-0">
          {heroScenes.map((scene, idx) => (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={scene.id}
              src={scene.image}
              alt={scene.alt}
              loading="eager"
              fetchPriority={idx === 0 ? "high" : "auto"}
              className={`absolute inset-0 w-full h-full object-cover object-center animate-slow-zoom transition-opacity duration-1000 ease-in-out ${
                activeSceneIndex === idx ? "opacity-100" : "opacity-0"
              }`}
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/76 via-slate-900/40 to-slate-900/15"></div>
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/50 via-transparent to-slate-950/70"></div>
        </div>

        {/* Marquee (Live Feed) - Positioned at bottom of hero */}
        <div className="absolute bottom-0 left-0 w-full z-20 bg-transparent border-t border-white/10">
          <div className="w-full py-2.5 sm:py-3 md:py-3.5 flex items-center relative overflow-hidden bg-black/20 backdrop-blur-sm">
            <div className="flex-1 overflow-hidden relative">
              {recentDonations.length > 0 ? (
                <div className="whitespace-nowrap inline-flex animate-marquee hover:[animation-play-state:paused] items-center">
                  {[...recentDonations, ...recentDonations].map(
                    (donation, i) => (
                      <span
                        key={i}
                        className="text-white text-sm sm:text-base md:text-lg lg:text-xl font-sans font-normal tracking-wide mr-8 sm:mr-14 shrink-0 flex items-center gap-2 sm:gap-3"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span>{donation.donor_name}</span>
                          {donation.donor_type && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-xs  font-bold uppercase tracking-wider border ${
                                donation.donor_type === "organization"
                                  ? "bg-teal-500/15 text-teal-300 border-teal-400/30"
                                  : "bg-sky-500/15 text-sky-300 border-sky-400/30"
                              }`}
                            >
                              {donation.donor_type === "organization"
                                ? t("Organization")
                                : t("Private")}
                            </span>
                          )}
                        </span>
                        <span className="text-xs  font-bold tracking-widest uppercase text-slate-400 mt-0.5">
                          {t("DONATED {quantity} {item} TO", {
                            quantity: donation.quantity,
                            item: donation.need_item_name,
                          })}
                        </span>
                        {donation.organization_name}
                      </span>
                    ),
                  )}
                </div>
              ) : (
                <div className="text-slate-400 text-xs sm:text-sm md:text-base font-medium animate-pulse px-4 sm:px-6">
                  {t("Waiting for live updates... Be the first to contribute!")}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full flex-1 flex flex-col justify-center mb-4 lg:mb-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 xl:gap-12 items-end">
            {/* Left Column */}
            <div className="lg:col-span-7 lg:self-center space-y-5 sm:space-y-6 xl:space-y-7 animate-fade-in-up flex flex-col items-start text-left w-full mt-4 lg:mt-0">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/5 backdrop-blur-md rounded-sm border border-white/10 shadow-lg">
                <span className="w-2 h-2 bg-success rounded-sm animate-pulse-ring"></span>
                <span className="text-xs font-bold text-slate-300 uppercase tracking-widest">
                  {t("Live across Sri Lanka")}
                </span>
              </div>

              <div
                key={currentContentIndex}
                className="animate-fade-in space-y-4 sm:space-y-5 xl:space-y-6 w-full min-h-[170px] sm:min-h-[190px] md:min-h-[205px] lg:min-h-[190px] xl:min-h-[230px]"
              >
                <h1 className="text-left font-heading text-2xl sm:text-3xl md:text-4xl lg:text-3xl xl:text-5xl font-bold leading-tight tracking-tight text-white max-w-3xl uppercase">
                  {heroContents[currentContentIndex].prefix}{" "}
                  <span className="text-teal-300">
                    {heroContents[currentContentIndex].highlight}
                  </span>{" "}
                  {heroContents[currentContentIndex].suffix}
                </h1>

                <p className="text-left font-label text-sm sm:text-base text-slate-300 font-medium leading-relaxed max-w-xl">
                  {heroContents[currentContentIndex].subtext}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 pt-1 pb-3 lg:pb-0 w-full justify-start sm:items-center">
                <Link
                  href="/needs"
                  className="w-full sm:w-auto px-6 sm:px-7 py-3 sm:py-3.5 bg-primary hover:bg-teal-700 text-white text-sm sm:text-base font-bold rounded-full shadow-lg shadow-teal-900/20 transition-all inline-flex items-center justify-center gap-2"
                >
                  <Heart className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  {t("Donate Now")}
                </Link>
                <Link
                  href="/login?tab=org-admin"
                  className="w-full sm:w-auto px-5 sm:px-6 py-3 sm:py-3.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-sm sm:text-base font-semibold rounded-full backdrop-blur-sm transition-colors inline-flex items-center justify-center gap-2"
                >
                  <Building className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  {t("Manage an Organization")}
                </Link>
              </div>
            </div>

            {/* Right Column: Compact Lower-Right Most Urgent Need Widget (keeps background faces clear) */}
            <div
              className="lg:col-span-5 lg:self-end lg:mt-36 xl:mt-44 relative animate-fade-in-up w-full"
              style={{ animationDelay: "0.2s" }}
            >
              <div className="bg-slate-950/60 backdrop-blur-md border border-white/15 rounded-xl p-4 sm:p-5 shadow-2xl relative overflow-hidden group">
                <div className="absolute -inset-20 bg-red-700/15 blur-3xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none"></div>
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-800 to-red-600"></div>
                <div className="flex items-center justify-between mb-3 relative z-10">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-red-400 animate-pulse" />
                    <span className="font-label text-xs font-bold text-red-400 uppercase tracking-widest">
                      {t("Most Urgent Need")}
                    </span>
                  </div>
                </div>
                {urgentNeed ? (
                  <div className="space-y-3.5 relative z-10">
                    <div>
                      <h3 className="font-heading text-lg sm:text-xl font-bold text-white mb-1 leading-tight">
                        {urgentNeed.name}
                      </h3>
                      <p className="font-body text-slate-300 font-medium flex items-center gap-2 text-xs sm:text-sm">
                        <Building className="w-3.5 h-3.5 text-red-400 shrink-0" />
                        <span className="truncate">
                          {urgentNeed.section_detail?.organization_name ||
                            organizations.find(
                              (o) =>
                                o.id ===
                                  urgentNeed.section_detail?.organization ||
                                o.id ===
                                  (
                                    urgentNeed as unknown as {
                                      organization?: number;
                                    }
                                  ).organization,
                            )?.name ||
                            t("Verified Healthcare Facility")}
                        </span>
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-xs font-bold font-label tracking-wide">
                        <span className="text-slate-300">
                          <AnimatedStat
                            value={urgentNeed.quantity_received || 0}
                            suffix={` ${t("{unit} fulfilled", { unit: urgentUnit })}`}
                          />
                        </span>
                        <span className="text-red-400">
                          {t("Target: {quantity} {unit}", {
                            quantity: urgentNeed.quantity_required,
                            unit: urgentUnit,
                          })}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden shadow-inner">
                        <div
                          className="h-full bg-gradient-to-r from-red-800 to-red-600 rounded-full transition-all duration-1000 relative"
                          style={{
                            width: `${Math.min(100, Math.round(((urgentNeed.quantity_received || 0) / urgentNeed.quantity_required) * 100))}%`,
                          }}
                        >
                          <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
                        </div>
                      </div>
                    </div>
                    <Link
                      href={`/needs`}
                      className="w-full flex items-center justify-center gap-2 px-5 py-2.5 sm:py-3 bg-red-700 hover:bg-red-800 text-white text-xs sm:text-sm font-bold rounded-full transition-all shadow-lg"
                    >
                      {t("Fulfill this need")}{" "}
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                ) : loading ? (
                  <div className="rounded-lg overflow-hidden bg-slate-50">
                    <StandardLoader variant="section" />
                  </div>
                ) : (
                  <div className="text-center py-6 space-y-3">
                    <p className="text-slate-300 text-sm">
                      {t("All critical needs are currently covered or in progress.")}
                    </p>
                    <Link
                      href="/needs"
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs sm:text-sm font-semibold rounded-full transition-colors"
                    >
                      {t("Browse All Needs")}
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it Works (Timeline) */}
      <section
        id="how-it-works"
        ref={howItWorksSectionRef}
        className="py-24 bg-slate-50 relative overflow-hidden"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div
            className="text-center space-y-4 mb-20 transition-all duration-700 ease-out"
            style={{
              opacity: howItWorksVisible ? 1 : 0,
              transform: howItWorksVisible
                ? "translateY(0)"
                : "translateY(20px)",
            }}
          >
            <div className="inline-block px-4 py-1.5 bg-primary/10 rounded-full font-label text-sm font-bold tracking-[0.2em] uppercase text-cyan-500">
              {t("How it works")}
            </div>
            <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-3 tracking-tight">
              {t("Making an impact is simple")}
            </h2>
          </div>

          <div className="relative">
            {/* Desktop Connecting Line Segments */}
            {/* Segment 1: Step 1 to Step 2 (Left 16.66% to 50%) */}
            <div className="hidden md:block absolute top-12 left-[16.66%] w-[33.34%] h-0.5 z-0 pointer-events-none">
              {/* Base inactive gray dashed line */}
              <div className="absolute inset-0 border-t-2 border-dashed border-slate-300"></div>

              {/* Continuously coloring teal dashed line */}
              <div
                className="absolute inset-0 border-t-2 border-dashed border-primary transition-[clip-path] ease-linear"
                style={{
                  clipPath: howItWorksVisible
                    ? "inset(0 0% 0 0)"
                    : "inset(0 100% 0 0)",
                  transitionDuration: howItWorksVisible ? "850ms" : "0ms",
                  transitionDelay: howItWorksVisible ? "700ms" : "0ms",
                }}
              ></div>

              {/* Glowing traveling spark head */}
              {howItWorksVisible && (
                <div
                  className="absolute top-1/2 -mt-[1px] w-3 h-3 rounded-full bg-primary shadow-[0_0_12px_#0d9488]"
                  style={{
                    animation:
                      "lineTravel 850ms cubic-bezier(0.4, 0, 0.2, 1) 700ms forwards",
                    opacity: 0,
                  }}
                />
              )}
            </div>

            {/* Segment 2: Step 2 to Step 3 (Left 50% to 83.33%) */}
            <div className="hidden md:block absolute top-12 left-[50%] w-[33.34%] h-0.5 z-0 pointer-events-none">
              {/* Base inactive gray dashed line */}
              <div className="absolute inset-0 border-t-2 border-dashed border-slate-300"></div>

              {/* Continuously coloring green dashed line */}
              <div
                className="absolute inset-0 border-t-2 border-dashed border-green-600 transition-[clip-path] ease-linear"
                style={{
                  clipPath: howItWorksVisible
                    ? "inset(0 0% 0 0)"
                    : "inset(0 100% 0 0)",
                  transitionDuration: howItWorksVisible ? "850ms" : "0ms",
                  transitionDelay: howItWorksVisible ? "2100ms" : "0ms",
                }}
              ></div>

              {/* Glowing traveling spark head */}
              {howItWorksVisible && (
                <div
                  className="absolute top-1/2 -mt-[1px] w-3 h-3 rounded-full bg-green-500 shadow-[0_0_12px_#16a34a]"
                  style={{
                    animation:
                      "lineTravel 850ms cubic-bezier(0.4, 0, 0.2, 1) 2100ms forwards",
                    opacity: 0,
                  }}
                />
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-12 relative z-10">
              {/* Step 1 */}
              <div
                className="flex flex-col items-center text-center transition-all ease-out"
                style={{
                  opacity: howItWorksVisible ? 1 : 0,
                  transform: howItWorksVisible
                    ? "translateY(0) scale(1)"
                    : "translateY(28px) scale(0.9)",
                  transitionDuration: howItWorksVisible ? "700ms" : "0ms",
                  transitionDelay: howItWorksVisible ? "150ms" : "0ms",
                }}
              >
                <div
                  className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center border-4 border-white shadow-xl mb-6 relative hover:scale-110 transition-all duration-300"
                  style={{
                    boxShadow: howItWorksVisible
                      ? "0 20px 25px -5px rgba(13, 148, 136, 0.2), 0 8px 10px -6px rgba(13, 148, 136, 0.1)"
                      : undefined,
                  }}
                >
                  <div
                    className="absolute -top-2 -right-2 w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center font-bold text-sm shadow-md transition-all duration-500"
                    style={{
                      transform: howItWorksVisible ? "scale(1)" : "scale(0)",
                      transitionDelay: howItWorksVisible ? "300ms" : "0ms",
                    }}
                  >
                    1
                  </div>
                  <Eye
                    className="w-[40px] h-[40px] text-primary"
                    strokeWidth={1.5}
                  />
                </div>
                <h3 className="font-heading text-xl font-semibold text-slate-900 mb-3">
                  {t("Browse Needs")}
                </h3>
                <p className="font-body text-base text-slate-500 leading-relaxed max-w-xs">
                  {t("Verified organizations post their critical requirements. Browse and find a cause that resonates with you.")}
                </p>
              </div>

              {/* Step 2 */}
              <div
                className="flex flex-col items-center text-center transition-all ease-out"
                style={{
                  opacity: howItWorksVisible ? 1 : 0,
                  transform: howItWorksVisible
                    ? "translateY(0) scale(1)"
                    : "translateY(28px) scale(0.9)",
                  transitionDuration: howItWorksVisible ? "700ms" : "0ms",
                  transitionDelay: howItWorksVisible ? "1550ms" : "0ms",
                }}
              >
                <div
                  className="w-24 h-24 rounded-full bg-gradient-to-br from-green-50 to-green-100 flex items-center justify-center border-4 border-white shadow-xl mb-6 relative hover:scale-110 transition-all duration-300"
                  style={{
                    boxShadow: howItWorksVisible
                      ? "0 20px 25px -5px rgba(22, 163, 74, 0.2), 0 8px 10px -6px rgba(22, 163, 74, 0.1)"
                      : undefined,
                  }}
                >
                  <div
                    className="absolute -top-2 -right-2 w-8 h-8 bg-green-600 text-white rounded-full flex items-center justify-center font-bold text-sm shadow-md transition-all duration-500"
                    style={{
                      transform: howItWorksVisible ? "scale(1)" : "scale(0)",
                      transitionDelay: howItWorksVisible ? "1700ms" : "0ms",
                    }}
                  >
                    2
                  </div>
                  <HandHeart
                    className="w-[40px] h-[40px] text-green-600"
                    strokeWidth={1.5}
                  />
                </div>
                <h3 className="font-heading text-xl font-semibold text-slate-900 mb-3">
                  {t("Donate Securely")}
                </h3>
                <p className="font-body text-base text-slate-500 leading-relaxed max-w-xs">
                  {t("Commit to fulfilling a need entirely or partially. Every contribution moves the progress bar forward.")}
                </p>
              </div>

              {/* Step 3 */}
              <div
                className="flex flex-col items-center text-center transition-all ease-out"
                style={{
                  opacity: howItWorksVisible ? 1 : 0,
                  transform: howItWorksVisible
                    ? "translateY(0) scale(1)"
                    : "translateY(28px) scale(0.9)",
                  transitionDuration: howItWorksVisible ? "700ms" : "0ms",
                  transitionDelay: howItWorksVisible ? "2950ms" : "0ms",
                }}
              >
                <div
                  className="w-24 h-24 rounded-full bg-gradient-to-br from-cyan-50 to-cyan-100 flex items-center justify-center border-4 border-white shadow-xl mb-6 relative hover:scale-110 transition-all duration-300"
                  style={{
                    boxShadow: howItWorksVisible
                      ? "0 20px 25px -5px rgba(0, 180, 216, 0.2), 0 8px 10px -6px rgba(0, 180, 216, 0.1)"
                      : undefined,
                  }}
                >
                  <div
                    className="absolute -top-2 -right-2 w-8 h-8 bg-accent text-white rounded-full flex items-center justify-center font-bold text-sm shadow-md transition-all duration-500"
                    style={{
                      transform: howItWorksVisible ? "scale(1)" : "scale(0)",
                      transitionDelay: howItWorksVisible ? "3100ms" : "0ms",
                    }}
                  >
                    3
                  </div>
                  <CheckCircle
                    className="w-[40px] h-[40px] text-accent"
                    strokeWidth={1.5}
                  />
                </div>
                <h3 className="font-heading text-xl font-semibold text-slate-900 mb-3">
                  {t("Track Impact")}
                </h3>
                <p className="font-body text-base text-slate-500 leading-relaxed max-w-xs">
                  {t("Follow your donation end-to-end. Get notified when your items are received by the organization.")}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Impact Banner */}
      <section
        id="stats-banner"
        ref={statsSectionRef}
        className="bg-slate-950 py-3 sm:py-4 border-y border-white/5 relative z-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 md:gap-6 md:divide-x divide-white/10">
            {/* Stat 1: Provinces Covered */}
            <div
              style={{ transitionDelay: statsVisible ? "0ms" : "0ms" }}
              className={`group text-center px-2 sm:px-4 py-1 rounded-xl transition-all duration-300 ease-out cursor-default hover:scale-105 hover:bg-white/[0.03] ${
                statsVisible
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-6"
              }`}
            >
              <div className="flex justify-center mb-1">
                <Navigation className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-slate-500 transition-all duration-300 group-hover:text-cyan-400 group-hover:-translate-y-1 group-hover:translate-x-0.5 group-hover:-rotate-12 group-hover:scale-115 group-hover:drop-shadow-[0_0_10px_rgba(34,211,238,0.75)]" />
              </div>
              <div className="font-body text-2xl sm:text-3xl md:text-[34px] leading-none font-black text-cyan-400 tabular-nums mb-0.5 transition-all duration-300 group-hover:text-cyan-300 group-hover:drop-shadow-[0_0_12px_rgba(34,211,238,0.4)]">
                <AnimatedStat
                  value={statsVisible ? provinces : 0}
                  duration={1200}
                />
              </div>
              <div className="font-label text-xs  font-semibold tracking-wider sm:tracking-widest uppercase text-slate-400 mt-1 transition-colors duration-300 group-hover:text-slate-200">
                {t("Provinces Covered")}
              </div>
            </div>

            {/* Stat 2: Verified Organizations */}
            <div
              style={{ transitionDelay: statsVisible ? "120ms" : "0ms" }}
              className={`group text-center px-2 sm:px-4 py-1 rounded-xl transition-all duration-300 ease-out cursor-default hover:scale-105 hover:bg-white/[0.03] ${
                statsVisible
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-6"
              }`}
            >
              <div className="flex justify-center mb-1">
                <ShieldCheck className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-slate-500 transition-all duration-300 group-hover:text-emerald-400 group-hover:scale-120 group-hover:-translate-y-0.5 group-hover:drop-shadow-[0_0_10px_rgba(52,211,153,0.75)]" />
              </div>
              <div className="font-body text-2xl sm:text-3xl md:text-[34px] leading-none font-black text-cyan-400 tabular-nums mb-0.5 transition-all duration-300 group-hover:text-emerald-300 group-hover:drop-shadow-[0_0_12px_rgba(52,211,153,0.4)]">
                <AnimatedStat
                  value={statsVisible ? totalOrgs : 0}
                  duration={1200}
                />
              </div>
              <div className="font-label text-xs  font-semibold tracking-wider sm:tracking-widest uppercase text-slate-400 mt-1 transition-colors duration-300 group-hover:text-slate-200">
                {t("Verified Organizations")}
              </div>
            </div>

            {/* Stat 3: Donors Onboarded */}
            <div
              style={{ transitionDelay: statsVisible ? "240ms" : "0ms" }}
              className={`group text-center px-2 sm:px-4 py-1 rounded-xl transition-all duration-300 ease-out cursor-default hover:scale-105 hover:bg-white/[0.03] ${
                statsVisible
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-6"
              }`}
            >
              <div className="flex justify-center mb-1">
                <Heart className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-slate-500 transition-all duration-300 group-hover:text-rose-400 group-hover:scale-125 group-hover:-translate-y-0.5 group-hover:drop-shadow-[0_0_10px_rgba(251,113,133,0.75)] group-hover:fill-rose-500/20" />
              </div>
              <div className="font-body text-2xl sm:text-3xl md:text-[34px] leading-none font-black text-cyan-400 tabular-nums mb-0.5 transition-all duration-300 group-hover:text-rose-300 group-hover:drop-shadow-[0_0_12px_rgba(251,113,133,0.4)]">
                <AnimatedStat
                  value={statsVisible ? donorsOnboarded : 0}
                  duration={1200}
                />
              </div>
              <div className="font-label text-xs  font-semibold tracking-wider sm:tracking-widest uppercase text-slate-400 mt-1 transition-colors duration-300 group-hover:text-slate-200">
                {t("Donors Onboarded")}
              </div>
            </div>

            {/* Stat 4: Delivery Success Rate */}
            <div
              style={{ transitionDelay: statsVisible ? "360ms" : "0ms" }}
              className={`group text-center px-2 sm:px-4 py-1 rounded-xl transition-all duration-300 ease-out cursor-default hover:scale-105 hover:bg-white/[0.03] ${
                statsVisible
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-6"
              }`}
            >
              <div className="flex justify-center mb-1">
                <CheckCircle2 className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-slate-500 transition-all duration-300 group-hover:text-teal-300 group-hover:scale-120 group-hover:-translate-y-0.5 group-hover:drop-shadow-[0_0_10px_rgba(45,212,191,0.75)]" />
              </div>
              <div className="font-body text-2xl sm:text-3xl md:text-[34px] leading-none font-black text-cyan-400 tabular-nums mb-0.5 transition-all duration-300 group-hover:text-teal-200 group-hover:drop-shadow-[0_0_12px_rgba(45,212,191,0.4)]">
                <AnimatedStat
                  value={statsVisible ? deliverySuccessRate : 0}
                  suffix="%"
                  duration={1200}
                />
              </div>
              <div className="font-label text-xs  font-semibold tracking-wider sm:tracking-widest uppercase text-slate-400 mt-1 transition-colors duration-300 group-hover:text-slate-200">
                {t("Delivery Success Rate")}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Success Stories Carousel */}
      <section
        ref={storiesSectionRef}
        className="py-16 sm:py-20 md:py-24 bg-gradient-to-b from-white via-slate-50/60 to-white relative overflow-hidden"
        onMouseEnter={() => setIsCarouselPaused(true)}
        onMouseLeave={() => setIsCarouselPaused(false)}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Header with Title and Carousel Controls */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 sm:mb-14">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full font-label text-xs font-bold tracking-widest uppercase text-emerald-700">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                {t("Community Impact Milestones")}
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 tracking-tight">
                {t("Recent Successes")}
              </h2>
              <p className="text-slate-500 max-w-2xl text-sm sm:text-base">
                {t("Discover the top verified needs fulfilled through generous donor contributions across diverse Sri Lankan institutions.")}
              </p>
            </div>

            {/* Navigation Buttons & Progress Status */}
            {totalCarouselPages > 1 && (
              <div className="flex items-center gap-3 self-start md:self-auto shrink-0">
                <button
                  onClick={handlePrevSlide}
                  aria-label={t("Previous slide")}
                  className="w-10 h-10 rounded-full border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 text-slate-700 hover:text-slate-900 flex items-center justify-center transition-all shadow-sm hover:shadow"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="text-xs font-semibold text-slate-400 px-1 font-label">
                  <span className="text-slate-800 font-bold">
                    {visibleCarouselPage + 1}
                  </span>{" "}
                  / {totalCarouselPages}
                </div>
                <button
                  onClick={handleNextSlide}
                  aria-label={t("Next slide")}
                  className="w-10 h-10 rounded-full border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 text-slate-700 hover:text-slate-900 flex items-center justify-center transition-all shadow-sm hover:shadow"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>

          {stories.length > 0 ? (
            <div ref={cardsTrackRef} className="relative">
              {/* Sliding Carousel Track */}
              <div className="overflow-hidden rounded-2xl py-2">
                <div
                  className="flex transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)]"
                  style={{
                    transform: `translateX(-${visibleCarouselPage * 100}%)`,
                  }}
                >
                  {Array.from({ length: totalCarouselPages }).map(
                    (_, pageIdx) => {
                      const pageStories = stories.slice(
                        pageIdx * cardsPerPage,
                        (pageIdx + 1) * cardsPerPage,
                      );
                      return (
                        <div
                          key={pageIdx}
                          className="w-full shrink-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8 px-1"
                        >
                          {pageStories.map((story, i) => (
                            <div
                              key={story.id || `${pageIdx}-${i}`}
                              className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/90 shadow-sm hover:shadow-xl transition-all duration-300 group flex flex-col justify-between relative overflow-hidden transform hover:-translate-y-1.5"
                            >
                              {/* Top Accent Gradient Bar */}
                              <div
                                className={`absolute top-0 left-0 right-0 h-1.5 ${
                                  story.progress >= 100
                                    ? "bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600"
                                    : "bg-gradient-to-r from-amber-500 via-orange-400 to-emerald-500"
                                }`}
                              />

                              <div>
                                {/* Header Badges */}
                                <div className="flex items-center justify-between gap-2 mb-4">
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200/80 rounded-full font-label text-xs font-semibold tracking-wider uppercase text-slate-600">
                                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                    {t("Verified")}
                                  </span>
                                  {story.progress >= 100 ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-full">
                                      <Sparkles className="w-3 h-3 text-emerald-500" />
                                      {t("100% Fulfilled")}
                                    </span>
                                  ) : (
                                    <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                                      {t("{n}% Reached", { n: story.progress })}
                                    </span>
                                  )}
                                </div>

                                {/* Title */}
                                <h3 className="font-heading text-lg sm:text-xl font-bold text-slate-900 group-hover:text-primary transition-colors leading-snug mb-1.5 line-clamp-2">
                                  {story.name}
                                </h3>

                                {/* Facility / Organization */}
                                <p className="text-xs sm:text-sm text-slate-500 font-medium flex items-center gap-2 mb-6">
                                  <Building className="w-4 h-4 text-slate-400 shrink-0" />
                                  <span className="truncate">
                                    {story.orgName}
                                  </span>
                                </p>
                              </div>

                              {/* Progress & Metrics */}
                              <div className="space-y-2.5 pt-4 border-t border-slate-100">
                                <div className="flex justify-between items-center text-xs sm:text-sm">
                                  <span className="font-label text-xs font-semibold tracking-wider uppercase text-slate-400">
                                    {t("Fulfillment Progress")}
                                  </span>
                                  <span className="font-body text-xs sm:text-sm font-bold text-slate-800 tabular-nums">
                                    {story.quantityReceived !== undefined &&
                                    story.quantityRequired !== undefined ? (
                                      <span>
                                        <strong className="text-emerald-600">
                                          {story.quantityReceived}
                                        </strong>{" "}
                                        / {story.quantityRequired}{" "}
                                        {t(unitLabels[story.unit])}
                                      </span>
                                    ) : (
                                      <AnimatedStat
                                        value={
                                          storiesVisible ? story.progress : 0
                                        }
                                        suffix="%"
                                      />
                                    )}
                                  </span>
                                </div>

                                {/* Animated Progress Bar */}
                                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden p-0.5 relative shadow-inner">
                                  <div
                                    className="h-full rounded-full transition-all duration-[2200ms] ease-[cubic-bezier(0.16,1,0.3,1)] bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 relative shadow-sm"
                                    style={{
                                      width: storiesVisible ? "100%" : "0%",
                                      transitionDelay: `${(i % cardsPerPage) * 120}ms`,
                                    }}
                                  >
                                    {storiesVisible && (
                                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-pulse" />
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between pt-1 text-xs text-slate-400 font-medium">
                                  <span>{t("Fulfilled by donors")}</span>
                                  <span className="font-bold text-emerald-600 tabular-nums">
                                    <AnimatedStat
                                      value={storiesVisible ? 100 : 0}
                                      suffix="%"
                                      duration={2200}
                                    />
                                  </span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    },
                  )}
                </div>
              </div>

              {/* Bottom Pagination Dots */}
              {totalCarouselPages > 1 && (
                <div className="flex justify-center items-center gap-2 mt-8">
                  {Array.from({ length: totalCarouselPages }).map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setCarouselPage(idx)}
                      aria-label={t("Go to slide {n}", { n: idx + 1 })}
                      className={`h-2.5 rounded-full transition-all duration-300 ${
                        visibleCarouselPage === idx
                          ? "w-8 bg-emerald-600"
                          : "w-2.5 bg-slate-200 hover:bg-slate-300"
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="py-16 px-6 text-center flex flex-col items-center justify-center bg-white rounded-2xl border border-dashed border-slate-200">
              <ShieldCheck className="w-10 h-10 text-slate-300 mb-3" />
              <h3 className="font-heading font-bold text-slate-800 text-base mb-1">
                {t("No Success Stories Published")}
              </h3>
              <p className="font-body text-xs sm:text-sm text-slate-500 max-w-sm">
                {t("Impact milestones and successful fulfillment records will appear here as ongoing hospital needs are met.")}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Donation Trends / Impact Analytics */}
      <section
        id="impact"
        className="py-12 sm:py-16 md:py-20 bg-slate-50 border-t border-slate-100 relative"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center space-y-3 mb-8 sm:mb-12 animate-fade-in-up">
            <div className="inline-block px-3 sm:px-4 py-1 sm:py-1.5 bg-primary/10 rounded-full font-label text-xs sm:text-sm font-bold tracking-[0.2em] uppercase text-cyan-600">
              {t("Live Impact Analytics")}
            </div>
            <h2 className="font-heading text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900 tracking-tight">
              {t("Donation Volume Trends")}
            </h2>
            <p className="font-body text-slate-500 max-w-2xl mx-auto text-sm sm:text-base px-2">
              {t("Real-time monthly metrics tracking count of pledge donations vs verified fulfilled donations across all registered donors.")}
            </p>
          </div>

          <div className="bg-white rounded-lg shadow-xl shadow-slate-200/50 p-4 sm:p-6 md:p-8 lg:p-10 border border-slate-100 overflow-hidden">
            <AnalyticsLineChart data={stats?.monthly_trends} />
          </div>
        </div>
      </section>

      {/* Trust Section */}
      <section className="py-14 sm:py-20 lg:py-24 bg-slate-50 border-y border-slate-100 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="space-y-10 lg:space-y-14 animate-fade-in-up">
            <h2 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight leading-tight lg:text-center">
              {t("Built on transparency")} <br />
              {t("and accountability.")}
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12">
              <div className="flex gap-5">
                <div className="shrink-0 pt-1 text-secondary">
                  <Eye className="w-10 h-10" strokeWidth={2.5} />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-slate-900 mb-1">
                    {t("100% Transparent")}
                  </h4>
                  <p className="text-slate-600 leading-relaxed text-sm">
                    {t("Every need, donation, and fulfillment status is publicly visible on the platform.")}
                  </p>
                </div>
              </div>
              <div className="flex gap-5">
                <div className="shrink-0 pt-1 text-secondary">
                  <Shield className="w-10 h-10" strokeWidth={2.5} />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-slate-900 mb-1">
                    {t("Super Admin Verified")}
                  </h4>
                  <p className="text-slate-600 leading-relaxed text-sm">
                    {t("Organizations undergo strict vetting before they can publish requirements.")}
                  </p>
                </div>
              </div>
              <div className="flex gap-5">
                <div className="shrink-0 pt-1 text-secondary">
                  <Activity className="w-10 h-10" strokeWidth={2.5} />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-slate-900 mb-1">
                    {t("Real-time Tracking")}
                  </h4>
                  <p className="text-slate-600 leading-relaxed text-sm">
                    {t("Follow your contribution from the moment you pledge until it reaches the destination.")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Registration CTA Section */}
      <section className="py-24 bg-white relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Donor CTA */}
            <div className="bg-slate-900 rounded-xl p-10 md:p-14 relative overflow-hidden group hover:shadow-2xl hover:shadow-slate-900/20 transition-all duration-300 transform hover:-translate-y-1">
              <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-success/20 rounded-full blur-3xl transition-colors pointer-events-none"></div>
              <div className="relative z-10 flex flex-col h-full justify-between items-start space-y-10">
                <Heart className="w-12 h-12 text-primary mb-4" />
                <div>
                  <h2 className="font-heading text-2xl font-bold text-white mb-4 tracking-tight">
                    {t("I want to donate")}
                  </h2>
                  <p className="font-body text-sm text-slate-300 leading-relaxed mt-2 mb-8 max-w-sm">
                    {t("Create a free account and start contributing directly to verified organizational needs today.")}
                  </p>
                  <Link
                    href="/login?tab=register"
                    className="relative group/donor-btn inline-flex items-center gap-3 px-9 py-4 rounded-full font-heading text-base font-bold text-white transition-all duration-300 transform hover:-translate-y-1 hover:scale-105 active:scale-95 overflow-hidden shadow-[0_10px_35px_-5px_rgba(13,148,136,0.65)] hover:shadow-[0_15px_45px_-5px_rgba(16,185,129,0.85)] ring-2 ring-emerald-400/40 hover:ring-emerald-300/70"
                  >
                    {/* Animated radiant gradient backdrop */}
                    <span className="absolute inset-0 bg-gradient-to-r from-teal-600 via-emerald-500 to-cyan-500 bg-[length:200%_auto] animate-gradient-shift"></span>

                    {/* Ambient breathing aura glow */}
                    <span className="absolute -inset-1 rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 opacity-70 blur-md group-hover/donor-btn:opacity-100 group-hover/donor-btn:blur-lg transition-all duration-300 animate-pulse-slow -z-10"></span>

                    {/* Continuous passing light reflection sheen */}
                    <span className="absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/40 to-transparent -skew-x-12 translate-x-[-150%] animate-btn-shimmer pointer-events-none"></span>

                    {/* Button text & icon with micro-interaction */}
                    <span className="relative z-10 flex items-center gap-2.5 tracking-wide drop-shadow-sm font-bold">
                      {t("Become a Donor")}
                      <ArrowRight className="w-5 h-5 transition-transform duration-300 group-hover/donor-btn:translate-x-1.5" />
                    </span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Hospital/Org CTA */}
            <div className="bg-white rounded-xl p-[2px] relative overflow-hidden group hover:shadow-2xl hover:shadow-primary/20 transition-all duration-300 transform hover:-translate-y-1">
              <div className="absolute inset-0 bg-gradient-to-br from-accent to-secondary opacity-100 transition-opacity"></div>
              <div className="bg-white rounded-[10px] p-10 md:p-14 h-full relative z-10 flex flex-col justify-between items-start space-y-10">
                <Building className="w-12 h-12 text-primary mb-4" />
                <div>
                  <h2 className="font-heading text-2xl font-bold text-slate-900 mb-4 tracking-tight">
                    {t("We're an organization")}
                  </h2>
                  <p className="font-body text-sm text-slate-500 leading-relaxed mt-2 mb-8 max-w-sm">
                    {t("Join NeedMap to publish your requirements, manage donations, and reach donors nationwide.")}
                  </p>
                  <Link
                    href="/login?tab=org-admin"
                    className="inline-flex items-center gap-2 px-8 py-4 bg-white border border-slate-200 hover:border-primary hover:bg-primary/5 text-slate-900 rounded-full transition-all shadow-sm font-body text-sm font-semibold"
                  >
                    {t("Register Organization")}{" "}
                    <ArrowRight className="w-5 h-5 text-primary" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Network Coverage Map */}
      <section className="pt-24 pb-0 bg-slate-50 relative overflow-hidden border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 mb-12">
          <div className="text-center space-y-4 animate-fade-in-up">
            <h2 className="font-heading text-3xl font-bold text-slate-900 tracking-tight">
              {t("Live Network Map")}
            </h2>
            <p className="font-body text-base text-blue-600 leading-relaxed mt-2 max-w-2xl mx-auto">
              {t("Explore verified organizations and current active needs across Sri Lanka.")}
            </p>
          </div>
        </div>
        <div className="relative h-[380px] sm:h-[520px] md:h-[620px] w-full animate-scale-up z-10 border-y border-slate-200">
          <AdvancedSriLankaMap organizations={organizations} />
        </div>
      </section>

      {/* Footer */}
      <HomeFooter provinces={provinces} totalOrgs={totalOrgs} />
    </div>
  );
}
