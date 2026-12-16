import { Suspense } from "react";
import type { Metadata } from "next";
import { SiteNav } from "@/components/SiteNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Groceries",
  description: "Shopping list and pantry tracker",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}>
          <SiteNav />
        </Suspense>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 xl:max-w-6xl">
          {children}
        </main>
      </body>
    </html>
  );
}
