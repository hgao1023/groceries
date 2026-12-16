"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/admin/stores", label: "Stores" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/items", label: "Items" },
];

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav className="mt-4 flex gap-4 border-b border-gray-200 pb-2 text-sm">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={
            pathname.startsWith(tab.href)
              ? "font-semibold text-accent"
              : "text-gray-500 hover:text-gray-900"
          }
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
