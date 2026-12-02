import type { Metadata } from "next";
import Script from "next/script";
import { AuthModal } from "@/components/AuthModal";
import { CookieNotice } from "@/components/CookieNotice";
import { FirstVisitCvPrompt } from "@/components/FirstVisitCvPrompt";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { hasSessionCookie } from "@/lib/users";
import { EXCLUDE_ANALYTICS_KEY } from "@/lib/google-analytics";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Good Sort",
  description: "Search current job openings by role or location.",
  metadataBase: new URL("https://thegoodsort.vercel.app"),
  openGraph: {
    title: "The Good Sort",
    description: "Search current job openings by role or location.",
    siteName: "The Good Sort",
    type: "website",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "The Good Sort",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "The Good Sort",
    description: "Search current job openings by role or location.",
    images: ["/og.png"],
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const signedIn = await hasSessionCookie();

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {children}
        {!signedIn && <FirstVisitCvPrompt />}
        <AuthModal />
        <CookieNotice />
        <GoogleAnalytics />
      </body>
      <Script id="microsoft-clarity" strategy="afterInteractive">
        {`
          try {
            if (localStorage.getItem(${JSON.stringify(EXCLUDE_ANALYTICS_KEY)}) === "1") {
            } else {
              (function(c,l,a,r,i,t,y){
                c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
              })(window, document, "clarity", "script", "y5tss9t4xg");
              if (localStorage.getItem("tgs_cookie_consent") === "granted") {
                window.clarity("consentv2", { ad_Storage: "granted", analytics_Storage: "granted" });
                window.clarity("consent", true);
              }
            }
          } catch (e) {}
        `}
      </Script>
    </html>
  );
}
