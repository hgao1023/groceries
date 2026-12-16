"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const left = [
  { href: "/list", label: "Shopping list" },
  { href: "/pantry", label: "At home" },
  { href: "/browse", label: "Browse" },
];

const pill = "rounded-full px-3 py-1.5 text-sm transition-colors";

export function SiteNav() {
  const pathname = usePathname();
  return (
    <header className="bg-accent-strong">
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 xl:max-w-6xl">
        <Link href="/list" className="flex items-center gap-2 text-sm font-bold text-white">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-base shadow-sm"
          >
            🛒
          </span>
          Groceries
        </Link>
        <nav className="flex flex-wrap items-center gap-1 sm:gap-2" aria-label="Main">
          {left.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`${pill} ${
                  active
                    ? "bg-white font-semibold text-accent-strong"
                    : "text-white/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/admin"
            aria-current={pathname.startsWith("/admin") ? "page" : undefined}
            className={`${pill} ml-1 ${
              pathname.startsWith("/admin")
                ? "bg-white font-semibold text-accent-strong"
                : "text-white/85 hover:bg-white/10 hover:text-white"
            }`}
          >
            Admin
          </Link>
        </nav>
      </div>
    </header>
  );
}
