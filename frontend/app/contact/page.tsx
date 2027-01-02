"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Mail,
  Phone,
  Clock,
  MapPin,
  Copy,
  Check,
  Send,
  Building2,
  HeartHandshake,
  ArrowRight,
  ChevronDown,
  MessageSquare,
  Handshake,
  CheckCircle2,
  ClipboardList,
} from "lucide-react";
import PublicPageFooter from "@/components/PublicPageFooter";
import T from "@/components/T";
import { msg, useT } from "@/lib/i18n";

const contacts = [
  {
    id: "support",
    label: msg("General Support"),
    value: "support@parithyaga.lk",
    href: "mailto:support@parithyaga.lk",
    description: msg("Account access, pledge coordination, and technical assistance."),
    icon: Mail,
    badgeClass: "bg-teal-50 text-primary border-teal-200/70",
  },
  {
    id: "partnerships",
    label: msg("Partnerships"),
    value: "partners@parithyaga.lk",
    href: "mailto:partners@parithyaga.lk",
    description: msg("Hospital onboarding, NGO collaborations, and institutional aid."),
    icon: Handshake,
    badgeClass: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
  },
  {
    id: "phone",
    label: msg("Phone"),
    value: "+94 11 234 5678",
    href: "tel:+94112345678",
    description: msg("Direct phone line available Monday to Friday during office hours."),
    icon: Phone,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
  },
];

const INQUIRY_TOPICS = [
  { value: msg("General Support"), recipient: "support@parithyaga.lk" },
  { value: msg("Hospital / Facility Onboarding"), recipient: "partners@parithyaga.lk" },
  { value: msg("Partnerships & Sponsorships"), recipient: "partners@parithyaga.lk" },
  { value: msg("Privacy or Account Inquiry"), recipient: "support@parithyaga.lk" },
];

const FAQS = [
  {
    question: msg("How does a hospital or organization get verified on NeedMap?"),
    answer:
      msg("Organizations register using the Register Organization tab with their official facility details and registration number. System administrators review and approve every facility before requests become public."),
  },
  {
    question: msg("How are donations delivered to hospitals?"),
    answer:
      msg("Donors pledge directly to specific needs listed by a verified facility. Delivery coordination happens directly with the organization, and staff confirm received quantities inside NeedMap so progress stays accurate."),
  },
  {
    question: msg("Does NeedMap charge platform or coordination fees?"),
    answer:
      msg("No. NeedMap connects donors and verified healthcare facilities directly without taking a commission on pledges or supplies."),
  },
  {
    question: msg("How can community members report urgent facility issues?"),
    answer:
      msg("Visitors and donors can click the Report Organization Issue button in the top navigation bar or bottom corner to submit a photo and location report for hospital and admin verification."),
  },
];

export default function ContactPage() {
  const t = useT();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [topic, setTopic] = useState<string>(INQUIRY_TOPICS[0].value);
  const [senderName, setSenderName] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [messageBody, setMessageBody] = useState("");
  const [draftNotice, setDraftNotice] = useState<{
    recipient: string;
    summary: string;
  } | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const handleComposeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const matched =
      INQUIRY_TOPICS.find((item) => item.value === topic) || INQUIRY_TOPICS[0];
    const subject = `[NeedMap ${topic}] Inquiry from ${senderName || "Website Visitor"}`;
    const bodyText = `Name: ${senderName || "Not provided"}\nEmail: ${senderEmail || "Not provided"}\nTopic: ${topic}\n\nMessage:\n${messageBody}`;

    setDraftNotice({
      recipient: matched.recipient,
      summary: `To: ${matched.recipient}\nSubject: ${subject}\n\n${bodyText}`,
    });

    if (typeof window !== "undefined") {
      const mailtoUrl = `mailto:${matched.recipient}?subject=${encodeURIComponent(
        subject,
      )}&body=${encodeURIComponent(bodyText)}`;
      window.location.href = mailtoUrl;
    }
  };

  const handleCopyDraft = async () => {
    if (!draftNotice) return;
    try {
      await navigator.clipboard.writeText(draftNotice.summary);
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="admin-flat min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Executive Hero Banner */}
      <section className="dashboard-hero-banner relative overflow-hidden bg-slate-900 dashboard-hero-pattern border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold tracking-wider uppercase text-emerald-300">
              <MessageSquare className="w-3.5 h-3.5" />
              {t("Contact NeedMap")}
            </span>
            <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
              {t("Contact")}{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-teal-200">
                {t("Us")}
              </span>
            </h1>
            <p className="mt-3 text-lg sm:text-xl font-medium text-teal-100">
              {t("Talk to the team behind the platform.")}
            </p>
            <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              {t("Whether you need help with an account, want to report an issue, or are looking to collaborate, we would like to hear from you.")}
            </p>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Direct Contact Channels */}
        <section aria-labelledby="channels-heading">
          <div className="mb-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              {t("Direct Channels")}
            </p>
            <h2
              id="channels-heading"
              className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5"
            >
              {t("Reach the Right Team Directly")}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {contacts.map((item) => {
              const Icon = item.icon;
              const isCopied = copiedId === item.id;
              return (
                <article
                  key={item.id}
                  className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${item.badgeClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, item.value)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-600 transition-colors cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>{t("Copied")}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>{t("Copy")}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {t(item.label)}
                    </p>
                    <a
                      href={item.href}
                      className="mt-1 block text-base font-bold text-slate-900 hover:text-primary transition-colors break-all"
                    >
                      {item.value}
                    </a>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                      {t(item.description)}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Interactive Message Composer + Response Details / Quick Links */}
        <section className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Left: Message Composer */}
          <article className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {t("Message us")}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t("Share your question and we’ll direct it to the right team member. For urgent platform issues, use the support email so we can respond quickly.")}
                </p>
              </div>
            </div>

            <form onSubmit={handleComposeSubmit} className="p-4 sm:p-5 space-y-4">
              <div>
                <label
                  htmlFor="contact-topic"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
                >
                  {t("Inquiry Topic")}
                </label>
                <select
                  id="contact-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="form-select"
                >
                  {INQUIRY_TOPICS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {t(item.value)} ({item.recipient})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="contact-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
                  >
                    {t("Your Name")}
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder={t("Enter your name")}
                    className="w-full h-9 px-3 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                  />
                </div>
                <div>
                  <label
                    htmlFor="contact-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
                  >
                    {t("Email Address")}
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-9 px-3 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
                >
                  {t("Message Details")}
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                  placeholder={t("Tell us how we can assist with your organization, donation pledge, or account...")}
                  className="w-full p-3 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors resize-none"
                />
              </div>

              {draftNotice && (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      {t("Email draft prepared for {email}", {
                        email: draftNotice.recipient,
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyDraft}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-emerald-200 text-emerald-700 font-semibold cursor-pointer"
                    >
                      {copiedDraft ? (
                        <>
                          <Check className="w-3 h-3" />
                          {t("Copied")}
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          {t("Copy Message")}
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs opacity-90">
                    <T
                      text="If your mail client did not open automatically, copy your formatted message above and send it to {email}."
                      values={{
                        email: (
                          <span className="font-semibold">
                            {draftNotice.recipient}
                          </span>
                        ),
                      }}
                    />
                  </p>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  {t("Opens your default email client pre-addressed to our team")}
                </span>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary hover:bg-teal-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {t("Compose Email Inquiry")}
                </button>
              </div>
            </form>
          </article>

          {/* Right: Response Time, Onboarding Shortcuts & Quick Links */}
          <div className="lg:col-span-5 space-y-5">
            <article className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="rounded-lg bg-cyan-50 border border-cyan-100 p-4">
                <div className="flex items-center gap-2 text-cyan-800">
                  <Clock className="w-4 h-4 shrink-0" />
                  <p className="text-sm font-semibold">{t("Response time")}</p>
                </div>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {t("Most inquiries receive a response within one business day.")}
                </p>
              </div>

              <div className="space-y-2.5 text-xs text-slate-600">
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{t("Operations Desk — Colombo, Sri Lanka")}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{t("Monday – Friday, 8:30 AM – 5:30 PM IST")}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Link
                  href="/login?tab=org-admin"
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors"
                >
                  <Building2 className="w-3.5 h-3.5 text-primary shrink-0" />
                  {t("Register Facility")}
                </Link>
                <Link
                  href="/login?tab=register"
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors"
                >
                  <HeartHandshake className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {t("Become a Donor")}
                </Link>
              </div>
            </article>

            <article className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-center gap-2 mb-3">
                <ClipboardList className="w-4 h-4 text-primary" />
                <h2 className="text-base font-bold text-slate-900">
                  {t("Quick links")}
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {[
                  { href: "/", label: t("View platform impact") },
                  { href: "/impact", label: t("Explore nationwide analytics & map") },
                  { href: "/about", label: t("Learn about the platform") },
                  { href: "/privacy", label: t("Read privacy policy") },
                  { href: "/terms", label: t("Review terms of service") },
                ].map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="py-2.5 flex items-center justify-between text-xs sm:text-sm font-medium text-emerald-700 hover:text-emerald-800 transition-colors group"
                  >
                    <span>{link.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-700 transition-colors" />
                  </Link>
                ))}
              </div>
            </article>
          </div>
        </section>

        {/* Frequently Asked Questions */}
        <section
          aria-labelledby="faq-heading"
          className="bg-white rounded-xl border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              {t("Common Questions")}
            </p>
            <h2
              id="faq-heading"
              className="text-base sm:text-lg font-bold text-slate-900 mt-0.5"
            >
              {t("Frequently Asked Questions")}
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={faq.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpenFaqIndex((prev) => (prev === idx ? null : idx))
                    }
                    className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="text-xs sm:text-sm font-semibold text-slate-900">
                      {t(faq.question)}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t(faq.answer)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <PublicPageFooter />
    </div>
  );
}
