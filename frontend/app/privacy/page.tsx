import Link from "next/link";
import {
  ShieldCheck,
  Database,
  Lock,
  EyeOff,
  Trash2,
  UserCog,
  ArrowRight,
  Clock,
  FileText,
} from "lucide-react";
import PublicPageFooter from "@/components/PublicPageFooter";
import T from "@/components/T";
import { msg } from "@/lib/i18n/text";

const commitments = [
  {
    title: msg("Data Minimization"),
    detail: msg("Only essential coordination fields collected"),
    icon: Database,
    badgeClass: "bg-teal-50 text-primary border-teal-200/70",
  },
  {
    title: msg("Role-Based Access"),
    detail: msg("Scoped permissions for Admins, Org Admins, and Donors"),
    icon: Lock,
    badgeClass: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
  },
  {
    title: msg("Zero Data Selling"),
    detail: msg("Donor and hospital records are never sold or brokered"),
    icon: EyeOff,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
  },
  {
    title: msg("Auto-Cleanup Safeguards"),
    detail: msg("Resolved community issue photos auto-expire from storage"),
    icon: Trash2,
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200/70",
  },
];

const sections = [
  {
    id: "collect",
    number: "01",
    title: msg("What we collect"),
    text: msg("We collect account details, organization information, donation activity, and contact data needed to operate the platform."),
    bullets: [
      msg("Account profile details: name, username, email address, phone number, and assigned role."),
      msg("Organization records: verified facility name, registration number, district, map coordinates, and departmental sections."),
      msg("Donation & pledge activity: pledged item quantities, fulfillment confirmations, and optional uploaded verification documents."),
      msg("Community issue reports: submitted descriptions, facility context, and optional photo evidence."),
    ],
  },
  {
    id: "purpose",
    number: "02",
    title: msg("Why we collect it"),
    text: msg("Data is used to match donations to needs, maintain records, support verification, and improve platform reporting."),
    bullets: [
      msg("Coordinate supply pledges directly between registered donors and verified hospitals."),
      msg("Enable administrators to approve legitimate healthcare facilities and prevent fraudulent listings."),
      msg("Deliver pledge reminders, fulfillment confirmations, and urgent platform broadcasts."),
      msg("Compute real-time regional coverage and delivery success metrics across Sri Lanka."),
    ],
  },
  {
    id: "protection",
    number: "03",
    title: msg("How we protect it"),
    text: msg("Access is role-based, and sensitive platform operations are limited to authenticated users with appropriate permissions."),
    bullets: [
      msg("Strict role separation across Donors, Organization Admins, and System Admins."),
      msg("Authenticated token sessions protecting account edits, pledge confirmations, and facility approvals."),
      msg("Automated abuse and honeypot safeguards on public issue reporting endpoints."),
    ],
  },
  {
    id: "visibility",
    number: "04",
    title: msg("Public vs. private visibility"),
    text: msg("NeedMap balances public transparency for hospital needs with privacy for individual user accounts."),
    bullets: [
      msg("Verified hospital profiles, active supply needs, and aggregated progress metrics are visible publicly to encourage support."),
      msg("Personal contact numbers, email addresses, and administrative review logs are restricted to authorized personnel only."),
    ],
  },
  {
    id: "retention",
    number: "05",
    title: msg("Data retention & cleanup"),
    text: msg("Records are maintained only as long as necessary to support active coordination, audit history, and accountability."),
    bullets: [
      msg("Solved or expired community issue reports and their uploaded photos are automatically purged via storage TTL cleanup."),
      msg("Verified donation logs are retained to preserve hospital accountability and national impact reporting."),
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="admin-flat min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Executive Hero Banner */}
      <section className="dashboard-hero-banner relative overflow-hidden bg-slate-900 dashboard-hero-pattern border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold tracking-wider uppercase text-teal-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              <T text="Privacy Policy" />
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/15 text-xs font-medium text-slate-300">
              <Clock className="w-3.5 h-3.5" />
              <T text="Last Updated: December 2026" />
            </span>
          </div>

          <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight text-white max-w-3xl leading-tight">
            <T text="Privacy that supports safe donation coordination." />
          </h1>
          <p className="mt-4 max-w-2xl text-sm sm:text-base text-slate-300 leading-relaxed">
            <T text="We keep privacy simple: collect what is needed to run the service, protect access, and use data only to improve donation workflows and accountability." />
          </p>
        </div>
      </section>

      {/* Main Content */}
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Privacy Commitments Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {commitments.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white rounded-xl border border-slate-200 p-4 flex items-start gap-3"
              >
                <span
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${item.badgeClass}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    <T text={item.title} />
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                    <T text={item.detail} />
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Two-Column Reader Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sticky Table of Contents */}
          <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-24 space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p
                id="on-this-page"
                className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3"
              >
                <T text="On This Page" />
              </p>
              <nav aria-labelledby="on-this-page" className="space-y-1">
                {sections.map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                  >
                    <span className="font-mono text-xs font-bold text-primary">
                      {section.number}
                    </span>
                    <span className="min-w-0">
                      <T text={section.title} />
                    </span>
                  </a>
                ))}
                <a
                  href="#choices"
                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                >
                  <span className="font-mono text-xs font-bold text-primary">
                    06
                  </span>
                  <span className="min-w-0">
                    <T text="Your choices" />
                  </span>
                </a>
              </nav>

              <div className="mt-4 pt-3.5 border-t border-slate-100">
                <Link
                  href="/terms"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-teal-700 transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <T text="Read Terms of Service" />
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          </aside>

          {/* Right Legal Sections */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-5">
            {sections.map((section) => (
              <article
                key={section.id}
                id={section.id}
                className="scroll-mt-24 bg-white rounded-xl border border-slate-200 p-4 sm:p-6"
              >
                <div className="flex items-center gap-2.5 mb-2">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-teal-50 text-primary border border-teal-200/70">
                    {section.number}
                  </span>
                  <h2 className="text-lg font-bold text-slate-900">
                    <T text={section.title} />
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-slate-600">
                  <T text={section.text} />
                </p>
                <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                  {section.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-primary mt-2 shrink-0" />
                      <span>
                        <T text={bullet} />
                      </span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}

            {/* Your Choices CTA Card */}
            <article
              id="choices"
              className="scroll-mt-24 rounded-xl border border-cyan-100 bg-cyan-50 p-4 sm:p-6"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-white border border-cyan-100 flex items-center justify-center text-cyan-700 shrink-0">
                  <UserCog className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-cyan-700">
                      06
                    </span>
                    <h2 className="text-lg font-bold text-slate-900">
                      <T text="Your choices" />
                    </h2>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    <T text="You can update your profile details, limit sharing to the extent supported by your role, and contact us if you need help understanding how your information is used." />
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    <Link
                      href="/contact"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-cyan-700 hover:text-cyan-800 transition-colors"
                    >
                      <T text="Contact us about privacy" />
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link
                      href="/profile"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
                    >
                      <T text="Manage profile settings" />
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </div>

      <PublicPageFooter />
    </div>
  );
}
