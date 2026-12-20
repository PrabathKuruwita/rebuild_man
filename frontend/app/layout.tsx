import type { Metadata } from "next";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import OrgAdminLayoutWrapper from "@/components/OrgAdminLayoutWrapper";
import NewsBroadcastPopup from "@/components/NewsBroadcastPopup";
import FloatingReportIssueButton from "@/components/FloatingReportIssueButton";
import { AuthProvider } from "@/lib/AuthContext";
import { NotificationProvider } from "@/lib/NotificationContext";
import { ThemeProvider } from "@/lib/ThemeContext";
import { getPaletteAndThemeInitScript } from "@/lib/colorPalettes";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-inter",
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-outfit",
  display: "swap",
});

export const metadata: Metadata = {
  title: "NeedMap — Hospital Donation Platform",
  description: "Track and manage organizational needs with priority-based allocation",
  icons: {
    icon: "/icon.svg",
    apple: "/images/NeedMap_Logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`light ${inter.variable} ${outfit.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: getPaletteAndThemeInitScript() }}
        />
      </head>
      <body
        suppressHydrationWarning
        className={`antialiased bg-gray-50 text-gray-900 font-sans transition-colors duration-200`}
      >
        <ThemeProvider>
          <AuthProvider>
            <NotificationProvider>
              <Navbar />
              <NewsBroadcastPopup />
              <FloatingReportIssueButton />
              <OrgAdminLayoutWrapper>
                {children}
              </OrgAdminLayoutWrapper>
            </NotificationProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
