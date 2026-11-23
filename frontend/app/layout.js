import "leaflet/dist/leaflet.css";
import "./globals.css";
import "./shell.css";
import "./support-chat.css";
import "./shopping-assistant.css";
import AppShell from "@/components/AppShell";
import { StoreProvider } from "@/lib/store";
import { ThemeProvider } from "@/lib/theme";

export const metadata = {
  title: "Thông Vân — Điện máy giao tận nhà",
  description: "Đặt hàng điện máy, theo dõi lịch giao và biết còn bao nhiêu điểm giao trước bạn.",
  icons: { icon: "/brand-symbol.png" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

// Immediate blocking script to eliminate Flash of Unstyled Content (FOUC)
const themeInitScript = `(function(){try{var k='thongvan_theme';var s=localStorage.getItem(k);var m=window.matchMedia('(prefers-color-scheme: dark)');var r=s==='dark'||(s!=='light'&&m.matches)?'dark':'light';document.documentElement.setAttribute('data-theme',r);document.documentElement.style.colorScheme=r;}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <ThemeProvider>
          <StoreProvider>
            <AppShell>{children}</AppShell>
          </StoreProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
