import { AdminTabs } from "@/components/AdminTabs";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <h1 className="text-xl font-semibold">Admin</h1>
      <AdminTabs />
      <div className="mt-6">{children}</div>
    </div>
  );
}
