import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import OrgAdminLayoutWrapper from "@/components/OrgAdminLayoutWrapper";
import NewsBroadcastPopup from "@/components/NewsBroadcastPopup";
import FloatingReportIssueButton from "@/components/FloatingReportIssueButton";
import { AuthProvider } from "@/lib/AuthContext";
import { NotificationProvider } from "@/lib/NotificationContext";
import { ThemeProvider } from "@/lib/ThemeContext";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "NeedMap Donations",
  description: "Track and manage organizational needs with priority-based allocation",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`light ${inter.variable}`}>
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
