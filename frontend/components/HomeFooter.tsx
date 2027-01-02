import Link from "next/link";
import {
  ArrowRight,
  HandHeart,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import NeedMapLogo from "@/components/NeedMapLogo";
import { useT } from "@/lib/i18n";

interface HomeFooterProps {
  provinces: number;
  totalOrgs: number;
}

export default function HomeFooter({ provinces, totalOrgs }: HomeFooterProps) {
  const t = useT();
  return (
    <footer className="bg-slate-950 border-t border-slate-800 text-slate-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Pre-Footer Trust & Quick Action Strip */}
        <div className="py-7 border-b border-slate-800/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
              {t("Direct accountability for Sri Lanka’s healthcare network.")}
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                {t("Verified Facilities")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <HandHeart className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                {t("Zero Platform Fees")}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                {t("{provinces} Provinces · {organizations} Organizations", {
                  provinces,
                  organizations: totalOrgs,
                })}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/login?tab=register"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-primary hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              {t("Become a Donor")}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/login?tab=org-admin"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              {t("Register Organization")}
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
                subtitle={t("Hospital Donation Platform")}
              />
            </Link>

            <p className="text-sm leading-relaxed text-slate-400 max-w-sm">
              {t("A transparent, secure platform connecting verified organizations with willing donors to fulfill critical needs across Sri Lanka.")}
            </p>

            <div className="flex items-center gap-2.5 pt-1">
              <a
                href="#facebook"
                onClick={(e) => e.preventDefault()}
                aria-label={t("NeedMap on {network}", { network: "Facebook" })}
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
                aria-label={t("NeedMap on {network}", { network: "X" })}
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
                aria-label={t("NeedMap on {network}", { network: "LinkedIn" })}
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
                aria-label={t("NeedMap on {network}", { network: "Instagram" })}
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
              {t("Platform")}
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/"
                  className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                >
                  {t("Home")}
                </Link>
              </li>
              <li>
                <Link
                  href="/needs"
                  className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                >
                  {t("Current Needs")}
                </Link>
              </li>
              <li>
                <Link
                  href="/impact"
                  className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                >
                  {t("Our Impact")}
                </Link>
              </li>
              <li>
                <Link
                  href="/about"
                  className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                >
                  {t("About Us")}
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                >
                  {t("Contact Us")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Get Involved & Support Contact */}
          <div className="lg:col-span-3 space-y-5">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
                {t("Get Involved")}
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link
                    href="/login?tab=register"
                    className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                  >
                    {t("Become a Donor")}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/login?tab=org-admin"
                    className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                  >
                    {t("Register Organization")}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/login"
                    className="text-slate-400 hover:text-teal-300 transition-colors inline-block"
                  >
                    {t("Sign In")}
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
                <span>{t("Colombo, Sri Lanka · Mon–Fri")}</span>
              </div>
            </div>
          </div>

          {/* Col 4: How donors stay informed */}
          <div className="lg:col-span-3 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">
              {t("Stay Updated")}
            </h4>
            <p className="text-sm leading-relaxed text-slate-400">
              {t("Registered donors receive NeedMap news and urgent needs.")}
            </p>
            <Link
              href="/login?tab=register"
              className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-teal-700"
            >
              {t("Create a free account")}
            </Link>
          </div>
        </div>

        {/* Bottom Legal & Operational Status Bar */}
        <div className="py-6 border-t border-slate-800/80 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-slate-400 lg:pr-60 pb-20 sm:pb-6">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1">
            <p>
              &copy; {new Date().getFullYear()} {t("NeedMap Sri Lanka. All rights reserved.")}
            </p>
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {t("System Operational")}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 font-medium">
            <Link
              href="/privacy"
              className="hover:text-teal-300 transition-colors"
            >
              {t("Privacy Policy")}
            </Link>
            <Link
              href="/terms"
              className="hover:text-teal-300 transition-colors"
            >
              {t("Terms of Service")}
            </Link>
            <Link
              href="/contact"
              className="hover:text-teal-300 transition-colors"
            >
              {t("Contact Us")}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
