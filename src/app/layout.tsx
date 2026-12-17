import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/components/AuthProvider.tsx";
import "./globals.css";

export const metadata: Metadata = {
  title: "CookLens: recipes from what you have",
  description: "Enter or photograph your ingredients and get recipes with accurate calorie counts.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf7f1" },
    { media: "(prefers-color-scheme: dark)", color: "#131614" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
