import Link from "next/link";
import NeedMapLogo from "./NeedMapLogo";

const FOOTER_LINKS = [
  { href: "/", label: "Home" },
  { href: "/needs", label: "Current Needs" },
  { href: "/impact", label: "Our Impact" },
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact Us" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
];

export default function PublicPageFooter() {
  return (
    <footer className="bg-white border-t border-slate-200 mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <Link href="/" className="inline-flex items-center">
            <NeedMapLogo
              size="sm"
              subtitle="Verified hospital & community donation coordination across Sri Lanka"
              subtitleClassName="text-[11px] font-normal normal-case tracking-normal text-slate-500"
            />
          </Link>

          <nav
            aria-label="Public footer navigation"
            className="flex flex-wrap items-center gap-x-5 gap-y-2"
          >
            {FOOTER_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-xs font-medium text-slate-600 hover:text-primary transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} NeedMap. Supporting verified healthcare facilities.</p>
          <p>Direct accountability from pledge to confirmed delivery.</p>
        </div>
      </div>
    </footer>
  );
}
