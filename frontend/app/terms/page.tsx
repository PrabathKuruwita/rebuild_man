import Link from "next/link";
import {
  FileText,
  Building2,
  UserCheck,
  Scale,
  HeartHandshake,
  HelpCircle,
  ArrowRight,
  Clock,
  ShieldCheck,
} from "lucide-react";
import PublicPageFooter from "@/components/PublicPageFooter";
import T from "@/components/T";
import { msg } from "@/lib/i18n/text";

const highlights = [
  {
    title: msg("Verified Facilities"),
    detail: msg("Hospitals undergo admin approval prior to publishing"),
    icon: Building2,
    badgeClass: "bg-teal-50 text-primary border-teal-200/70",
  },
  {
    title: msg("Direct Coordination"),
    detail: msg("Supplies are pledged and delivered straight to facilities"),
    icon: HeartHandshake,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
  },
  {
    title: msg("Account Accountability"),
    detail: msg("Users keep credentials secure and records accurate"),
    icon: UserCheck,
    badgeClass: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
  },
  {
    title: msg("Fair Moderation"),
    detail: msg("Abusive or inaccurate listings may be reviewed or removed"),
    icon: Scale,
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200/70",
  },
];

const terms = [
  {
    id: "platform-use",
    number: "01",
    title: msg("Platform use"),
    text: msg("Use the platform to publish needs, coordinate donations, and manage related records in a respectful and lawful manner."),
    bullets: [
      msg("Only publish genuine medical, equipment, or relief requirements needed by your verified institution."),
      msg("Refrain from automated scraping, spam submissions, or disrupting platform availability."),
      msg("Community issue reports must reflect real, observable needs without misleading media."),
    ],
  },
  {
    id: "account-responsibility",
    number: "02",
    title: msg("Account responsibility"),
    text: msg("Keep your login details secure and ensure the information you submit is accurate and up to date."),
    bullets: [
      msg("Do not share account passwords or allow unauthorized personnel to confirm deliveries under your identity."),
      msg("Organization admins are responsible for keeping section heads, contact details, and need quantities current."),
      msg("Notify platform support immediately if you suspect unauthorized access to your account."),
    ],
  },
  {
    id: "verification",
    number: "03",
    title: msg("Facility verification & document uploads"),
    text: msg("Organization registrations and uploaded documents are subject to platform review to uphold trust across Sri Lanka."),
    bullets: [
      msg("New organization accounts remain pending until verified by a System Administrator."),
      msg("AI-extracted need lists from uploaded PDFs or documents must be reviewed by an authorized org admin before publishing."),
    ],
  },
  {
    id: "donations",
    number: "04",
    title: msg("Donation pledges & fulfillment"),
    text: msg("NeedMap facilitates transparent matching between generous donors and verified hospital requirements."),
    bullets: [
      msg("Pledges represent a genuine commitment to deliver the stated quantity within the indicated timeframe."),
      msg("Receiving organizations verify and confirm delivered quantities so public progress remains accurate."),
      msg("NeedMap coordinates visibility and tracking and does not act as a financial escrow intermediary."),
    ],
  },
  {
    id: "content-moderation",
    number: "05",
    title: msg("Content and moderation"),
    text: msg("We may review, limit, or remove content that is inaccurate, abusive, or inconsistent with the platform’s purpose."),
    bullets: [
      msg("Duplicate, misleading, or resolved items may be closed or archived by administrators."),
      msg("Broadcast notifications and issue reports that violate safety or community standards may be removed without prior notice."),
    ],
  },
  {
    id: "updates",
    number: "06",
    title: msg("Updates to these terms"),
    text: msg("As NeedMap evolves to better serve Sri Lanka’s hospitals and donors, we may refine these terms periodically."),
    bullets: [
      msg("Continued use of the platform following published updates constitutes acceptance of the revised guidelines."),
      msg("Material changes affecting verified organizations or donor workflows will be highlighted clearly."),
    ],
  },
];

export default function TermsPage() {
  return (
    <div className="admin-flat min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Executive Hero Banner */}
      <section className="dashboard-hero-banner relative overflow-hidden bg-slate-900 dashboard-hero-pattern border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold tracking-wider uppercase text-amber-300">
              <FileText className="w-3.5 h-3.5" />
              <T text="Terms of Service" />
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/15 text-xs font-medium text-slate-300">
              <Clock className="w-3.5 h-3.5" />
              <T text="Effective: December 2026" />
            </span>
          </div>

          <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight text-white max-w-3xl leading-tight">
            <T text="Clear terms for a trusted donation network." />
          </h1>
          <p className="mt-4 max-w-2xl text-sm sm:text-base text-slate-300 leading-relaxed">
            <T text="These terms describe how the platform should be used and what responsibilities come with creating or managing donation-related records." />
          </p>
        </div>
      </section>

      {/* Main Content */}
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Highlights Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {highlights.map((item) => {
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
                {terms.map((term) => (
                  <a
                    key={term.id}
                    href={`#${term.id}`}
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                  >
                    <span className="font-mono text-xs font-bold text-primary">
                      {term.number}
                    </span>
                    <span className="min-w-0">
                      <T text={term.title} />
                    </span>
                  </a>
                ))}
              </nav>

              <div className="mt-4 pt-3.5 border-t border-slate-100">
                <Link
                  href="/privacy"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-teal-700 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <T text="Read Privacy Policy" />
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          </aside>

          {/* Right Terms Sections */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-5">
            {terms.map((term) => (
              <article
                key={term.id}
                id={term.id}
                className="scroll-mt-24 bg-white rounded-xl border border-slate-200 p-4 sm:p-6"
              >
                <div className="flex items-center gap-2.5 mb-2">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-teal-50 text-primary border border-teal-200/70">
                    {term.number}
                  </span>
                  <h2 className="text-lg font-bold text-slate-900">
                    <T text={term.title} />
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-slate-600">
                  <T text={term.text} />
                </p>
                <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                  {term.bullets.map((bullet) => (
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

            {/* Need Help Card */}
            <div className="rounded-xl border border-amber-100 bg-amber-50 p-4 sm:p-6">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-white border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                  <HelpCircle className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <h2 className="text-lg font-bold text-slate-900">
                    <T text="Need help?" />
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    <T text="If you need clarification on any platform rule or usage guideline, our team can help." />
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    <Link
                      href="/contact"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-amber-700 hover:text-amber-800 transition-colors"
                    >
                      <T text="Reach support" />
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link
                      href="/about"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
                    >
                      <T text="Learn how NeedMap works" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <PublicPageFooter />
    </div>
  );
}
