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
} from "@/lib/api";
import { PageLoading } from "@/components/LoadingSpinner";
import { useAuth } from "@/lib/AuthContext";
import AnimatedStat from "@/components/AnimatedStat";
import NeedMapLogo from "@/components/NeedMapLogo";

const DonorDashboard = dynamic(() => import("@/components/DonorDashboard"), {
  ssr: false,
  loading: () => <PageLoading />,
});

const AdvancedSriLankaMap = dynamic(
  () => import("@/components/AdvancedSriLankaMap"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full bg-slate-100 animate-pulse flex items-center justify-center text-xs font-medium text-slate-400">
        Loading map...
      </div>
    ),
  },
);

const AnalyticsLineChart = dynamic(
  () => import("@/components/AnalyticsLineChart"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[280px] rounded-lg bg-slate-50 border border-slate-100 animate-pulse flex items-center justify-center text-xs font-medium text-slate-400">
        Loading analytics...
      </div>
    ),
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
  Pause,
  Mail,
  Phone,
  MapPin,
} from "lucide-react";


interface SuccessStory {
  id?: number;
  title: string;
  name: string;
  orgName: string;
  progress: number;
  quantityReceived?: number;
  quantityRequired?: number;
  unit?: string;
}

interface TestimonialItem {
  id: number;
  quote: string;
  name: string;
  designation: string;
  organization: string;
  initials: string;
  avatarBg: string;
  avatarTextColor: string;
}

const testimonials: TestimonialItem[] = [
  {
    id: 1,
    quote:
      "NeedMap has completely transformed how we receive supplies. The transparency gives donors confidence, and we get exactly what we need, when we need it most.",
    name: "Dr. Samarakoon",
    designation: "Director",
    organization: "Regional Hospital",
    initials: "DS",
    avatarBg: "bg-slate-200",
    avatarTextColor: "text-slate-700",
  },
  {
    id: 2,
    quote:
      "Directly linking our surgical department's inventory deficits with verified donors has eliminated critical equipment shortages during emergency operations.",
    name: "Dr. Priyantha Senanayake",
    designation: "Head of Surgery",
    organization: "Colombo South Teaching Hospital",
    initials: "PS",
    avatarBg: "bg-sky-100",
    avatarTextColor: "text-sky-800",
  },
  {
    id: 3,
    quote:
      "Receiving essential textbooks and scientific laboratory equipment directly through this platform empowered our students with modern learning resources transparently and rapidly.",
    name: "Mrs. Kanthi Jayawardena",
    designation: "Principal",
    organization: "Bandaranaike National College",
    initials: "KJ",
    avatarBg: "bg-amber-100",
    avatarTextColor: "text-amber-800",
  },
  {
    id: 4,
    quote:
      "Seeing community contributions deliver specialized neonatal care monitors within days of posting an urgent need has saved precious young lives in our pediatric ward.",
    name: "Dr. Nirmala Wickramasinghe",
    designation: "Consultant Pediatrician",
    organization: "Karapitiya National Hospital",
    initials: "NW",
    avatarBg: "bg-emerald-100",
    avatarTextColor: "text-emerald-800",
  },
  {
    id: 5,
    quote:
      "The real-time tracking provides complete accountability from donor pledge to warehouse arrival, establishing unprecedented public trust across all relief operations.",
    name: "Mr. Roshan Perera",
    designation: "Logistics Coordinator",
    organization: "Disaster Relief Foundation",
    initials: "RP",
    avatarBg: "bg-violet-100",
    avatarTextColor: "text-violet-800",
  },
];

export default function Home() {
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
  const testimonialRef = useRef<HTMLDivElement | null>(null);
  const [testimonialVisible, setTestimonialVisible] = useState(false);
  const [activeTestimonialIndex, setActiveTestimonialIndex] = useState(0);
  const [isTestimonialHovered, setIsTestimonialHovered] = useState(false);
  const [isTestimonialTouching, setIsTestimonialTouching] = useState(false);
  const [isTestimonialClicked, setIsTestimonialClicked] = useState(false);

  const isTestimonialPaused =
    isTestimonialHovered || isTestimonialTouching || isTestimonialClicked;
  const [carouselPage, setCarouselPage] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [cardsPerPage, setCardsPerPage] = useState(3);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);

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

  useEffect(() => {
    if (authLoading || user?.role === "DONOR") return;
    const node = testimonialRef.current;
    if (!node) return;

    if (typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              setTestimonialVisible(true);
              observer.disconnect();
              break;
            }
          }
        },
        { threshold: 0.25, rootMargin: "0px 0px -40px 0px" },
      );
      observer.observe(node);
      return () => observer.disconnect();
    } else {
      const handleScroll = () => {
        const rect = node.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.8 && rect.bottom >= 0) {
          setTestimonialVisible(true);
          window.removeEventListener("scroll", handleScroll);
        }
      };
      window.addEventListener("scroll", handleScroll, { passive: true });
      return () => window.removeEventListener("scroll", handleScroll);
    }
  }, [authLoading, user?.role]);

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

  // Auto-advance testimonial every 6.5 seconds when visible and not paused by user
  useEffect(() => {
    if (!testimonialVisible || isTestimonialPaused) return;

    const interval = setInterval(() => {
      setActiveTestimonialIndex((prev) => (prev + 1) % testimonials.length);
    }, 6500);

    return () => clearInterval(interval);
  }, [testimonialVisible, isTestimonialPaused]);

  const handlePrevTestimonial = () => {
    setActiveTestimonialIndex(
      (prev) => (prev - 1 + testimonials.length) % testimonials.length,
    );
  };

  const handleNextTestimonial = () => {
    setActiveTestimonialIndex((prev) => (prev + 1) % testimonials.length);
  };

  const [currentContentIndex, setCurrentContentIndex] = useState(0);
  const heroScenes = [
    {
      id: "donations",
      step: "01",
      label: "Direct Hospital Donations",
      caption: "Equipping verified wards with urgent supplies",
      image: "/images/hero-donation-relief-light.jpg",
      alt: "Healthcare staff and community coordinators organizing essential medical supplies in a bright hospital hall",
    },
    {
      id: "management",
      step: "02",
      label: "Organization Management",
      caption: "Coordinating wards, inventory & live tracking",
      image: "/images/hero-org-management-light.jpg",
      alt: "Hospital administrators managing departmental needs and donation logistics in a bright coordination center",
    },
  ];
  const heroContents = [
    {
      sceneIndex: 0,
      prefix: "The trusted platform to donate directly to ",
      highlight: "Hospitals & Relief",
      suffix: " that need it most.",
      subtext:
        "NeedMap connects generous donors with verified hospitals across Sri Lanka. Browse real, urgent ward needs and contribute in minutes.",
    },
    {
      sceneIndex: 1,
      prefix: "End-to-end management for ",
      highlight: "Hospital Teams",
      suffix: " behind every donation.",
      subtext:
        "Organizations manage internal wards, upload AI-extracted need lists, track live inventory coverage, and verify every incoming delivery.",
    },
    {
      sceneIndex: 0,
      prefix: "Turning community generosity into ",
      highlight: "Verified Care",
      suffix: " where it saves lives.",
      subtext:
        "See exact unit targets, confirm real hospital requests, and watch your medical supplies reach the right wards with full accountability.",
    },
    {
      sceneIndex: 1,
      prefix: "Coordinating sections, pledges, and ",
      highlight: "Real-Time Relief",
      suffix: " in one system.",
      subtext:
        "From departmental coordination maps to nationwide analytics, NeedMap powers every operational step behind each contribution.",
    },
  ];
  const activeSceneIndex = heroContents[currentContentIndex]?.sceneIndex ?? 0;

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentContentIndex((prev) => (prev + 1) % heroContents.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [currentContentIndex, heroContents.length]);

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
              unit: n.unit || "Units",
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

  if (authLoading) return <PageLoading />;

  if (user?.role === "DONOR") {
    return <DonorDashboard />;
  }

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
    <div className="min-h-screen bg-white font-sans">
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
                              className={`px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase tracking-wider border ${
                                donation.donor_type === "organization"
                                  ? "bg-teal-500/15 text-teal-300 border-teal-400/30"
                                  : "bg-sky-500/15 text-sky-300 border-sky-400/30"
                              }`}
                            >
                              {donation.donor_type === "organization"
                                ? "Organization"
                                : "Private"}
                            </span>
                          )}
                        </span>
                        <span className="text-[9px] sm:text-[10px] font-bold tracking-widest uppercase text-slate-400 mt-0.5">
                          DONATED {donation.quantity} {donation.need_item_name}{" "}
                          TO
                        </span>
                        {donation.organization_name}
                      </span>
                    ),
                  )}
                </div>
              ) : (
                <div className="text-slate-400 text-xs sm:text-sm md:text-base font-medium animate-pulse px-4 sm:px-6">
                  Waiting for live updates... Be the first to contribute!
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
                <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">
                  Live across Sri Lanka
                </span>
              </div>

              <div
                key={currentContentIndex}
                className="animate-fade-in space-y-4 sm:space-y-5 xl:space-y-6 w-full min-h-[170px] sm:min-h-[190px] md:min-h-[205px] lg:min-h-[190px] xl:min-h-[230px]"
              >
                <h1 className="text-left font-heading text-2xl sm:text-3xl md:text-4xl lg:text-3xl xl:text-5xl font-bold leading-tight tracking-tight text-white max-w-3xl uppercase">
                  {heroContents[currentContentIndex].prefix}
                  <span className="text-teal-300">
                    {heroContents[currentContentIndex].highlight}
                  </span>
                  {heroContents[currentContentIndex].suffix}
                </h1>

                <p className="text-left font-label text-sm sm:text-base text-slate-300 font-medium leading-relaxed max-w-xl">
                  {heroContents[currentContentIndex].subtext}
                </p>
              </div>

              <div className="flex flex-wrap gap-3 pt-1 pb-3 lg:pb-0 w-full justify-start items-center">
                <Link
                  href="/needs"
                  className="px-6 sm:px-7 py-3 sm:py-3.5 bg-primary hover:bg-teal-700 text-white text-sm sm:text-base font-bold rounded-full shadow-lg shadow-teal-900/20 transition-all inline-flex items-center justify-center gap-2"
                >
                  <Heart className="w-4 h-4 sm:w-5 sm:h-5" />
                  Donate Now
                </Link>
                <Link
                  href="/login?tab=org-admin"
                  className="px-5 sm:px-6 py-3 sm:py-3.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-sm sm:text-base font-semibold rounded-full backdrop-blur-sm transition-colors inline-flex items-center justify-center gap-2"
                >
                  <Building className="w-4 h-4 sm:w-5 sm:h-5" />
                  Manage an Organization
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
                    <span className="font-label text-[11px] font-bold text-red-400 uppercase tracking-widest">
                      Most Urgent Need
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
                            "Verified Healthcare Facility"}
                        </span>
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-bold font-label tracking-wide">
                        <span className="text-slate-300">
                          <AnimatedStat
                            value={urgentNeed.quantity_received || 0}
                            suffix={
                              urgentNeed.unit
                                ? ` ${urgentNeed.unit} fulfilled`
                                : " fulfilled"
                            }
                          />
                        </span>
                        <span className="text-red-400">
                          Target: {urgentNeed.quantity_required}{" "}
                          {urgentNeed.unit}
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
                      Fulfill this need{" "}
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                ) : loading ? (
                  <div className="text-center py-6">
                    <p className="text-slate-300 text-sm mb-3">
                      Finding critical needs...
                    </p>
                    <div className="animate-spin w-7 h-7 border-4 border-white/20 border-t-white rounded-full mx-auto"></div>
                  </div>
                ) : (
                  <div className="text-center py-6 space-y-3">
                    <p className="text-slate-300 text-sm">
                      All critical needs are currently covered or in progress.
                    </p>
                    <Link
                      href="/needs"
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs sm:text-sm font-semibold rounded-full transition-colors"
                    >
                      Browse All Needs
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
              How it works
            </div>
            <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-3 tracking-tight">
              Making an impact is simple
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
                  Browse Needs
                </h3>
                <p className="font-body text-base text-slate-500 leading-relaxed max-w-xs">
                  Verified organizations post their critical requirements.
                  Browse and find a cause that resonates with you.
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
                  Donate Securely
                </h3>
                <p className="font-body text-base text-slate-500 leading-relaxed max-w-xs">
                  Commit to fulfilling a need entirely or partially. Every
                  contribution moves the progress bar forward.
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
                  Track Impact
                </h3>
                <p className="font-body text-base text-slate-500 leading-relaxed max-w-xs">
                  Follow your donation end-to-end. Get notified when your items
                  are received by the organization.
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
              <div className="font-label text-[10px] sm:text-[11px] font-semibold tracking-wider sm:tracking-widest uppercase text-slate-400 mt-1 transition-colors duration-300 group-hover:text-slate-200">
                Provinces Covered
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
              <div className="font-label text-[10px] sm:text-[11px] font-semibold tracking-wider sm:tracking-widest uppercase text-slate-400 mt-1 transition-colors duration-300 group-hover:text-slate-200">
                Verified Organizations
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
              <div className="font-label text-[10px] sm:text-[11px] font-semibold tracking-wider sm:tracking-widest uppercase text-slate-400 mt-1 transition-colors duration-300 group-hover:text-slate-200">
                Donors Onboarded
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
              <div className="font-label text-[10px] sm:text-[11px] font-semibold tracking-wider sm:tracking-widest uppercase text-slate-400 mt-1 transition-colors duration-300 group-hover:text-slate-200">
                Delivery Success Rate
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
                Community Impact Milestones
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 tracking-tight">
                Recent Successes
              </h2>
              <p className="text-slate-500 max-w-2xl text-sm sm:text-base">
                Discover the top verified needs fulfilled through generous donor
                contributions across diverse Sri Lankan institutions.
              </p>
            </div>

            {/* Navigation Buttons & Progress Status */}
            {totalCarouselPages > 1 && (
              <div className="flex items-center gap-3 self-start md:self-auto shrink-0">
                <button
                  onClick={handlePrevSlide}
                  aria-label="Previous slide"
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
                  aria-label="Next slide"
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
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200/80 rounded-full font-label text-[11px] font-semibold tracking-wider uppercase text-slate-600">
                                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                    Verified
                                  </span>
                                  {story.progress >= 100 ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-full">
                                      <Sparkles className="w-3 h-3 text-emerald-500" />
                                      100% Fulfilled
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                                      {story.progress}% Reached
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
                                    Fulfillment Progress
                                  </span>
                                  <span className="font-body text-xs sm:text-sm font-bold text-slate-800 tabular-nums">
                                    {story.quantityReceived !== undefined &&
                                    story.quantityRequired !== undefined ? (
                                      <span>
                                        <strong className="text-emerald-600">
                                          {story.quantityReceived}
                                        </strong>{" "}
                                        / {story.quantityRequired}{" "}
                                        {story.unit || "Units"}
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

                                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400 font-medium">
                                  <span>Fulfilled by donors</span>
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
                      aria-label={`Go to slide ${idx + 1}`}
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
                No Success Stories Published
              </h3>
              <p className="font-body text-xs sm:text-sm text-slate-500 max-w-sm">
                Impact milestones and successful fulfillment records will appear
                here as ongoing hospital needs are met.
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
              Live Impact Analytics
            </div>
            <h2 className="font-heading text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900 tracking-tight">
              Donation Volume Trends
            </h2>
            <p className="font-body text-slate-500 max-w-2xl mx-auto text-sm sm:text-base px-2">
              Real-time monthly metrics tracking count of pledge donations vs
              verified fulfilled donations across all registered donors.
            </p>
          </div>

          <div className="bg-white rounded-lg shadow-xl shadow-slate-200/50 p-4 sm:p-6 md:p-8 lg:p-10 border border-slate-100 overflow-hidden">
            <AnalyticsLineChart data={stats?.monthly_trends} />
          </div>
        </div>
      </section>

      {/* Trust Section */}
      <section className="py-24 bg-slate-50 border-y border-slate-100 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-10 animate-fade-in-up">
              <h2 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight leading-tight">
                Built on transparency <br />
                and accountability.
              </h2>

              <div className="space-y-8">
                <div className="flex gap-5">
                  <div className="shrink-0 pt-1 text-secondary">
                    <Eye className="w-10 h-10" strokeWidth={2.5} />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-slate-900 mb-1">
                      100% Transparent
                    </h4>
                    <p className="text-slate-600 leading-relaxed text-sm">
                      Every need, donation, and fulfillment status is publicly
                      visible on the platform.
                    </p>
                  </div>
                </div>
                <div className="flex gap-5">
                  <div className="shrink-0 pt-1 text-secondary">
                    <Shield className="w-10 h-10" strokeWidth={2.5} />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-slate-900 mb-1">
                      Super Admin Verified
                    </h4>
                    <p className="text-slate-600 leading-relaxed text-sm">
                      Organizations undergo strict vetting before they can
                      publish requirements.
                    </p>
                  </div>
                </div>
                <div className="flex gap-5">
                  <div className="shrink-0 pt-1 text-secondary">
                    <Activity className="w-10 h-10" strokeWidth={2.5} />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-slate-900 mb-1">
                      Real-time Tracking
                    </h4>
                    <p className="text-slate-600 leading-relaxed text-sm">
                      Follow your contribution from the moment you pledge until
                      it reaches the destination.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div ref={testimonialRef} className="relative group">
              <div className="absolute inset-0 bg-gradient-to-tr from-primary/25 to-teal-400/20 rounded-2xl transform rotate-2 scale-105 blur-xl opacity-75 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"></div>

              <div
                className="bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100/90 relative z-10 overflow-hidden transition-all duration-300"
                onMouseEnter={() => setIsTestimonialHovered(true)}
                onMouseLeave={() => {
                  setIsTestimonialHovered(false);
                  setIsTestimonialClicked(false);
                }}
                onTouchStart={() => setIsTestimonialTouching(true)}
                onTouchEnd={() => setIsTestimonialTouching(false)}
                onTouchCancel={() => setIsTestimonialTouching(false)}
                onClick={() => setIsTestimonialClicked((prev) => !prev)}
                title={
                  isTestimonialPaused
                    ? "Click or leave to resume auto-rotation"
                    : "Click or hover to pause and read"
                }
              >
                {/* Header row: Double quote icon + Reading Mode / Auto-advancing Badge */}
                <div className="p-8 pb-0 md:p-11 md:pb-0 flex items-center justify-between">
                  <svg
                    className="w-12 h-12 text-teal-200/90 transition-all duration-700 ease-out"
                    style={{
                      opacity: testimonialVisible ? 1 : 0,
                      transform: testimonialVisible
                        ? "scale(1) rotate(0deg)"
                        : "scale(0.7) rotate(-10deg)",
                    }}
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z" />
                  </svg>

                  {/* Reading mode / auto-advancing pill */}
                  {isTestimonialPaused ? (
                    <div
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold border border-amber-200/80 shadow-2xs transition-all duration-300"
                      title="Paused to give you time to read. Move mouse away or click to continue."
                    >
                      <Pause className="w-3 h-3 text-amber-600 fill-amber-600" />
                      <span>Reading mode • Paused</span>
                    </div>
                  ) : (
                    <div
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50/90 text-teal-700 text-xs font-medium border border-teal-100 transition-all duration-300"
                      title="Auto-advancing through verified testimonials. Hover, touch, or click to pause."
                    >
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-teal-500"></span>
                      </span>
                      <span>
                        Auto-advancing ({activeTestimonialIndex + 1}/
                        {testimonials.length})
                      </span>
                    </div>
                  )}
                </div>

                {/* Sliding Card Carousel Track */}
                <div className="overflow-hidden">
                  <div
                    className="flex transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)]"
                    style={{
                      transform: `translateX(-${activeTestimonialIndex * 100}%)`,
                    }}
                  >
                    {testimonials.map((item, cardIdx) => {
                      const words = item.quote.split(" ");
                      const isActive = activeTestimonialIndex === cardIdx;
                      return (
                        <div
                          key={item.id}
                          className="w-full shrink-0 p-8 pt-4 pb-6 md:p-11 md:pt-6 md:pb-6 flex flex-col justify-between"
                        >
                          {/* Quote sentence with live staggered streaming words */}
                          <p className="text-lg md:text-xl text-slate-700 italic font-medium leading-relaxed mb-8 min-h-[110px] md:min-h-[96px]">
                            <span
                              className="text-primary font-bold text-2xl mr-1 select-none transition-opacity duration-500"
                              style={{
                                opacity: testimonialVisible && isActive ? 1 : 0,
                              }}
                            >
                              &ldquo;
                            </span>
                            {words.map((word, wIdx) => (
                              <span
                                key={wIdx}
                                className="inline-block transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                                style={{
                                  opacity:
                                    testimonialVisible && isActive ? 1 : 0,
                                  transform:
                                    testimonialVisible && isActive
                                      ? "translateY(0)"
                                      : "translateY(8px)",
                                  filter:
                                    testimonialVisible && isActive
                                      ? "blur(0px)"
                                      : "blur(4px)",
                                  transitionDelay: isActive
                                    ? `${100 + wIdx * 35}ms`
                                    : "0ms",
                                }}
                              >
                                {word}&nbsp;
                              </span>
                            ))}
                            <span
                              className="text-primary font-bold text-2xl ml-0.5 select-none transition-opacity duration-500"
                              style={{
                                opacity: testimonialVisible && isActive ? 1 : 0,
                                transitionDelay: isActive
                                  ? `${100 + words.length * 35}ms`
                                  : "0ms",
                              }}
                            >
                              &rdquo;
                            </span>
                          </p>

                          {/* Author info & avatar */}
                          <div
                            className="flex items-center gap-4 transition-all duration-700 ease-out"
                            style={{
                              opacity: testimonialVisible && isActive ? 1 : 0,
                              transform:
                                testimonialVisible && isActive
                                  ? "translateY(0)"
                                  : "translateY(12px)",
                              transitionDelay: isActive
                                ? `${100 + words.length * 35 + 80}ms`
                                : "0ms",
                            }}
                          >
                            <div
                              className={`w-12 h-12 ${item.avatarBg} ${item.avatarTextColor} rounded-full flex items-center justify-center font-bold text-sm tracking-wide shrink-0 border border-slate-200/80 ring-2 ring-teal-50 shadow-sm`}
                            >
                              {item.initials}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 leading-tight">
                                {item.name}
                              </div>
                              <div className="text-sm text-slate-500 font-medium">
                                {item.designation}, {item.organization}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Navigation Toolbar */}
                <div className="px-8 pb-5 pt-3 md:px-11 md:pb-6 border-t border-slate-100 flex items-center justify-between gap-4 bg-slate-50/40">
                  {/* Interactive Pagination Dots */}
                  <div
                    className="flex items-center gap-2"
                    role="tablist"
                    aria-label="Testimonials"
                  >
                    {testimonials.map((_, dotIdx) => (
                      <button
                        key={dotIdx}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTestimonialIndex(dotIdx);
                        }}
                        className={`h-2 rounded-full transition-all duration-300 ${
                          activeTestimonialIndex === dotIdx
                            ? "w-7 bg-primary"
                            : "w-2 bg-slate-200 hover:bg-slate-300"
                        }`}
                        aria-label={`Go to testimonial ${dotIdx + 1}`}
                      />
                    ))}
                  </div>

                  {/* Previous / Next Controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePrevTestimonial();
                      }}
                      className="w-8 h-8 rounded-full border border-slate-200 hover:border-slate-300 hover:bg-white text-slate-600 flex items-center justify-center transition-colors shadow-2xs"
                      aria-label="Previous testimonial"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNextTestimonial();
                      }}
                      className="w-8 h-8 rounded-full border border-slate-200 hover:border-slate-300 hover:bg-white text-slate-600 flex items-center justify-center transition-colors shadow-2xs"
                      aria-label="Next testimonial"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Bottom Animated Progress Line */}
                <div className="w-full bg-slate-100 h-1 overflow-hidden">
                  <div
                    key={`progress-${activeTestimonialIndex}`}
                    className="h-full bg-gradient-to-r from-teal-400 to-primary"
                    style={{
                      animation: !isTestimonialPaused
                        ? "testimonialTimer 6500ms linear forwards"
                        : "none",
                      width: isTestimonialPaused ? "100%" : undefined,
                      opacity: isTestimonialPaused ? 0.35 : 1,
                      transition: "opacity 0.2s ease",
                    }}
                  />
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
                    I want to donate
                  </h2>
                  <p className="font-body text-sm text-slate-300 leading-relaxed mt-2 mb-8 max-w-sm">
                    Create a free account and start contributing directly to
                    verified organizational needs today.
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
                      Become a Donor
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
                    We&apos;re an organization
                  </h2>
                  <p className="font-body text-sm text-slate-500 leading-relaxed mt-2 mb-8 max-w-sm">
                    Join NeedMap to publish your requirements, manage
                    donations, and reach donors nationwide.
                  </p>
                  <Link
                    href="/login?tab=org-admin"
                    className="inline-flex items-center gap-2 px-8 py-4 bg-white border border-slate-200 hover:border-primary hover:bg-primary/5 text-slate-900 rounded-full transition-all shadow-sm font-body text-sm font-semibold"
                  >
                    Register Organization{" "}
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
              Live Network Map
            </h2>
            <p className="font-body text-base text-blue-600 leading-relaxed mt-2 max-w-2xl mx-auto">
              Explore verified organizations and current active needs across Sri
              Lanka.
            </p>
          </div>
        </div>
        <div className="relative h-[480px] sm:h-[560px] md:h-[650px] w-full animate-scale-up z-10 border-y border-slate-200">
          <AdvancedSriLankaMap organizations={organizations} />
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 border-t border-slate-800 text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Pre-Footer Trust & Quick Action Strip */}
          <div className="py-7 border-b border-slate-800/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Direct accountability for Sri Lanka&rsquo;s healthcare network.
              </h3>
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  Verified Facilities
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <HandHeart className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  Zero Platform Fees
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  {provinces} Provinces &middot; {totalOrgs} Organizations
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/login?tab=register"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-primary hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                Become a Donor
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/login?tab=org-admin"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                Register Organization
              </Link>
            </div>
          </div>

          {/* Main 4-Column Directory */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 py-12">
            {/* Col 1: Brand, Mission & Social */}
            <div className="lg:col-span-4 space-y-5">
              <Link href="/" className="inline-flex items-center">
                <NeedMapLogo
                  variant="inverse"
                  size="md"
                  subtitle="Hospital Donation Platform"
                />
              </Link>

              <p className="text-sm leading-relaxed text-slate-400 max-w-sm">
                A transparent, secure platform connecting verified organizations
                with willing donors to fulfill critical needs across Sri Lanka.
              </p>

              <div className="flex items-center gap-2.5 pt-1">
                <a
                  href="#facebook"
                  onClick={(e) => e.preventDefault()}
                  aria-label="NeedMap on Facebook"
                  className="w-9 h-9 rounded-lg bg-[#1877F2] flex items-center justify-center text-white hover:opacity-90 transition-opacity shadow-xs"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-[18px] h-[18px]"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M13.5 21v-7.6h2.55l.38-2.96H13.5V8.55c0-.86.24-1.44 1.47-1.44h1.57V4.46c-.27-.04-1.2-.12-2.29-.12-2.26 0-3.81 1.38-3.81 3.92v2.18H7.88v2.96h2.56V21h3.06Z" />
                  </svg>
                </a>
                <a
                  href="#x"
                  onClick={(e) => e.preventDefault()}
                  aria-label="NeedMap on X"
                  className="w-9 h-9 rounded-lg bg-black border border-white/20 flex items-center justify-center text-white hover:opacity-90 transition-opacity shadow-xs"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-4 h-4"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
                <a
                  href="#linkedin"
                  onClick={(e) => e.preventDefault()}
                  aria-label="NeedMap on LinkedIn"
                  className="w-9 h-9 rounded-lg bg-[#0A66C2] flex items-center justify-center text-white hover:opacity-90 transition-opacity shadow-xs"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-[17px] h-[17px]"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.6V19.5H20.44V13.02Z" />
                  </svg>
                </a>
                <a
                  href="#instagram"
                  onClick={(e) => e.preventDefault()}
                  aria-label="NeedMap on Instagram"
                  className="w-9 h-9 rounded-lg overflow-hidden flex items-center justify-center hover:opacity-90 transition-opacity shadow-xs"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-9 h-9"
                    aria-hidden="true"
                  >
                    <defs>
                      <radialGradient
                        id="needmap-ig-grad"
                        cx="30%"
                        cy="107%"
                        r="150%"
                      >
                        <stop offset="0%" stopColor="#fdf497" />
                        <stop offset="5%" stopColor="#fdf497" />
                        <stop offset="45%" stopColor="#fd5949" />
                        <stop offset="60%" stopColor="#d6249f" />
                        <stop offset="90%" stopColor="#285AEB" />
                      </radialGradient>
                    </defs>
                    <rect
                      width="24"
                      height="24"
                      rx="5"
                      fill="url(#needmap-ig-grad)"
                    />
                    <rect
                      x="6"
                      y="6"
                      width="12"
                      height="12"
                      rx="3.4"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="1.65"
                    />
                    <circle
                      cx="12"
                      cy="12"
                      r="2.8"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="1.65"
                    />
                    <circle cx="15.35" cy="8.65" r="0.9" fill="#ffffff" />
                  </svg>
                </a>
              </div>
            </div>

            {/* Col 2: Platform Links */}
            <div className="lg:col-span-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
                Platform
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link
                    href="/"
                    className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                  >
                    Home
                  </Link>
                </li>
                <li>
                  <Link
                    href="/needs"
                    className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                  >
                    Current Needs
                  </Link>
                </li>
                <li>
                  <Link
                    href="/impact"
                    className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                  >
                    Our Impact
                  </Link>
                </li>
                <li>
                  <Link
                    href="/about"
                    className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                  >
                    About Us
                  </Link>
                </li>
                <li>
                  <Link
                    href="/contact"
                    className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                  >
                    Contact Us
                  </Link>
                </li>
              </ul>
            </div>

            {/* Col 3: Get Involved & Support Contact */}
            <div className="lg:col-span-3 space-y-5">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
                  Get Involved
                </h4>
                <ul className="space-y-2.5 text-sm">
                  <li>
                    <Link
                      href="/login?tab=register"
                      className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                    >
                      Become a Donor
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/login?tab=org-admin"
                      className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                    >
                      Register Organization
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/login"
                      className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                    >
                      Sign In
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="pt-4 border-t border-slate-800/80 space-y-2 text-xs text-slate-400">
                <a
                  href="mailto:support@parithyaga.lk"
                  className="flex items-center gap-2 hover:text-teal-300 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>support@parithyaga.lk</span>
                </a>
                <a
                  href="tel:+94112345678"
                  className="flex items-center gap-2 hover:text-teal-300 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>+94 11 234 5678</span>
                </a>
                <div className="flex items-center gap-2 text-slate-500">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>Colombo, Sri Lanka &middot; Mon&ndash;Fri</span>
                </div>
              </div>
            </div>

            {/* Col 4: Newsletter */}
            <div className="lg:col-span-3 space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                Stay Updated
              </h4>
              <p className="text-sm leading-relaxed text-slate-400">
                Subscribe to our newsletter for the latest updates on critical
                needs and success stories.
              </p>
              {newsletterSubscribed ? (
                <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Subscribed to NeedMap alerts</span>
                  </div>
                  <p className="text-[11px] text-emerald-200/80 leading-relaxed">
                    Updates will be sent to{" "}
                    <span className="font-semibold text-white">
                      {newsletterEmail}
                    </span>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setNewsletterSubscribed(false);
                      setNewsletterEmail("");
                    }}
                    className="text-[11px] font-semibold text-teal-300 hover:text-white underline cursor-pointer"
                  >
                    Use a different email
                  </button>
                </div>
              ) : (
                <form
                  className="space-y-2.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newsletterEmail.trim()) {
                      setNewsletterSubscribed(true);
                    }
                  }}
                >
                  <input
                    id="newsletter-email"
                    name="email"
                    autoComplete="email"
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="Enter your email address"
                    aria-label="Email address for newsletter"
                    className="w-full h-10 bg-slate-900 border border-slate-700 rounded-lg px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                  />
                  <button
                    type="submit"
                    className="w-full h-10 bg-primary hover:bg-teal-700 text-white px-5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Subscribe
                  </button>
                </form>
              )}
              <p className="text-xs text-slate-500 font-medium">
                We respect your privacy. No spam.
              </p>
            </div>
          </div>

          {/* Bottom Legal & Operational Status Bar */}
          <div className="py-6 border-t border-slate-800/80 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-slate-400 lg:pr-60 pb-16 sm:pb-6">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1">
              <p>
                &copy; {new Date().getFullYear()} NeedMap Sri Lanka. All rights
                reserved.
              </p>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                System Operational
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6 font-medium">
              <Link
                href="/privacy"
                className="hover:text-teal-300 transition-colors"
              >
                Privacy Policy
              </Link>
              <Link
                href="/terms"
                className="hover:text-teal-300 transition-colors"
              >
                Terms of Service
              </Link>
              <Link
                href="/contact"
                className="hover:text-teal-300 transition-colors"
              >
                Contact Us
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
