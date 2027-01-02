import Link from "next/link";
import {
  Eye,
  ShieldCheck,
  HeartHandshake,
  Building2,
  Users,
  ClipboardList,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Compass,
} from "lucide-react";
import PublicPageFooter from "@/components/PublicPageFooter";
import T from "@/components/T";
import { msg } from "@/lib/i18n/text";

const pillars = [
  {
    title: msg("Donation Visibility"),
    text: msg("We make active needs and donation progress visible so supporters can act quickly and confidently."),
    icon: Eye,
    badgeClass: "bg-teal-50 text-primary border-teal-200/70",
  },
  {
    title: msg("Trusted Coordination"),
    text: msg("Hospitals, organizations, and donors work from a shared source of truth for requests and deliveries."),
    icon: ShieldCheck,
    badgeClass: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
  },
  {
    title: msg("Community Impact"),
    text: msg("The platform helps convert scattered goodwill into measurable, trackable support across Sri Lanka."),
    icon: HeartHandshake,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
  },
];

const outcomes = [
  {
    label: msg("Transparent needs"),
    value: msg("Visible"),
    detail: msg("Live unit targets and priority flags across verified departments."),
    badgeClass: "bg-sky-50 border-sky-100",
    labelClass: "text-sky-700",
  },
  {
    label: msg("Faster response"),
    value: msg("Connected"),
    detail: msg("Direct donor pledges linked straight to specific hospital sections."),
    badgeClass: "bg-emerald-50 border-emerald-100",
    labelClass: "text-emerald-700",
  },
  {
    label: msg("Better outcomes"),
    value: msg("Measured"),
    detail: msg("Real-time fulfillment ratios and nationwide regional analytics."),
    badgeClass: "bg-amber-50 border-amber-100",
    labelClass: "text-amber-700",
  },
  {
    label: msg("Community trust"),
    value: msg("Strengthened"),
    detail: msg("Verified delivery confirmation from pledge to warehouse arrival."),
    badgeClass: "bg-indigo-50 border-indigo-100",
    labelClass: "text-indigo-700",
  },
];

const lifecycleSteps = [
  {
    step: "01",
    title: msg("Facility Verification"),
    description:
      msg("Hospitals and relief organizations register and undergo system admin approval before publishing official supply requests."),
    icon: ShieldCheck,
  },
  {
    step: "02",
    title: msg("Structured Need Publishing"),
    description:
      msg("Authorized admins list prioritized needs manually or via AI-assisted document uploads organized by internal hospital sections."),
    icon: Sparkles,
  },
  {
    step: "03",
    title: msg("Direct Donor Pledges"),
    description:
      msg("Donors browse verified needs by district, facility, or urgency and pledge exact quantities directly to the hospital."),
    icon: ClipboardList,
  },
  {
    step: "04",
    title: msg("Confirmed Delivery Tracking"),
    description:
      msg("Hospital staff confirm received quantities upon delivery, updating public progress bars and national impact metrics in real time."),
    icon: CheckCircle2,
  },
];

const audienceCards = [
  {
    title: msg("Hospitals & Healthcare Facilities"),
    description:
      msg("Organize ward and departmental requests, upload need lists quickly, and confirm incoming donor deliveries in one place."),
    href: "/login?tab=org-admin",
    cta: msg("Register an Organization"),
    icon: Building2,
    badgeClass: "bg-teal-50 text-primary border-teal-200/70",
  },
  {
    title: msg("Individual & Corporate Donors"),
    description:
      msg("Discover urgent medical needs across Sri Lanka, pledge specific units with full visibility, and track delivery confirmation."),
    href: "/login?tab=register",
    cta: msg("Become a Donor"),
    icon: HeartHandshake,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
  },
  {
    title: msg("Community & Public Visitors"),
    description:
      msg("Explore regional needs on the interactive Sri Lanka map or report urgent local facility issues for rapid review."),
    href: "/needs",
    cta: msg("Browse Active Needs"),
    icon: Users,
    badgeClass: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
  },
];

export default function AboutPage() {
  return (
    <div className="admin-flat min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Executive Hero Banner */}
      <section className="dashboard-hero-banner relative overflow-hidden bg-slate-900 dashboard-hero-pattern border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold tracking-wider uppercase text-teal-200">
              <Compass className="w-3.5 h-3.5" />
              <T text="About NeedMap" />
            </span>
            <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
              <T text="Turning donation needs into" />{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-teal-200">
                <T text="clear action" />
              </span>{" "}
              <T text="and measurable impact." />
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
              <T text="NeedMap helps organizations publish urgent needs, donors discover where support matters most, and administrators monitor how contributions change outcomes across Sri Lanka." />
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-teal-700 hover:bg-slate-50 transition-colors"
              >
                <T text="View Impact Stories" />
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/needs"
                className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                <T text="Browse Active Needs" />
              </Link>
              <Link
                href="/impact"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium text-teal-200 hover:text-white transition-colors"
              >
                <T text="Live National Metrics" />
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        {/* Three Core Pillars */}
        <section aria-labelledby="pillars-heading">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              <T text="Core Foundation" />
            </p>
            <h2
              id="pillars-heading"
              className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5"
            >
              <T text="Built for Healthcare Accountability" />
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {pillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article
                  key={pillar.title}
                  className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-col justify-between"
                >
                  <div>
                    <div
                      className={`w-10 h-10 rounded-lg border flex items-center justify-center mb-4 ${pillar.badgeClass}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900">
                      <T text={pillar.title} />
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      <T text={pillar.text} />
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Our Mission & Measured Outcomes */}
        <section
          aria-labelledby="mission-heading"
          className="bg-white rounded-xl border border-slate-200 p-5 sm:p-8"
        >
          <div className="grid gap-8 lg:grid-cols-12 items-start">
            <div className="lg:col-span-5">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-teal-50 text-primary border border-teal-200/70 text-xs font-semibold uppercase tracking-wider">
                <T text="Our Mission" />
              </span>
              <h2
                id="mission-heading"
                className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-3"
              >
                <T text="Our mission" />
              </h2>
              <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600">
                <T text="The platform exists to reduce friction in donation coordination. Instead of relying on scattered messages and manual follow-ups, NeedMap organizes requests, tracks progress, and highlights where help is still needed." />
              </p>
              <div className="mt-5 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs font-semibold">
                <Link
                  href="/impact"
                  className="inline-flex items-center gap-1.5 text-primary hover:text-teal-700 transition-colors"
                >
                  <T text="Explore regional data" />
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 transition-colors"
                >
                  <T text="Partner with NeedMap" />
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {outcomes.map((item) => (
                <div
                  key={item.label}
                  className={`rounded-xl border p-4 ${item.badgeClass}`}
                >
                  <p className={`text-xs font-semibold ${item.labelClass}`}>
                    <T text={item.label} />
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    <T text={item.value} />
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    <T text={item.detail} />
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How NeedMap Works Lifecycle */}
        <section aria-labelledby="workflow-heading">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              <T text="End-to-End Transparency" />
            </p>
            <h2
              id="workflow-heading"
              className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5"
            >
              <T text="How Donation Coordination Works" />
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {lifecycleSteps.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3.5">
                      <span className="text-xs font-bold font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                        <T text="STEP {n}" values={{ n: item.step }} />
                      </span>
                      <Icon className="w-4 h-4 text-primary" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">
                      <T text={item.title} />
                    </h3>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                      <T text={item.description} />
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Who NeedMap Serves */}
        <section aria-labelledby="audience-heading">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              <T text="Platform Ecosystem" />
            </p>
            <h2
              id="audience-heading"
              className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5"
            >
              <T text="Designed for Every Role in Relief" />
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {audienceCards.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.title}
                  className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between gap-5"
                >
                  <div>
                    <div
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center mb-3.5 ${card.badgeClass}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900">
                      <T text={card.title} />
                    </h3>
                    <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      <T text={card.description} />
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-100">
                    <Link
                      href={card.href}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-teal-700 transition-colors"
                    >
                      <T text={card.cta} />
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>

      <PublicPageFooter />
    </div>
  );
}
