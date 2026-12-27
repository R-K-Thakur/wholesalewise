"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Package, IndianRupee, Users, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

const mobileNavItems = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard, exact: true },
  { href: "/sales", label: "Sales", icon: IndianRupee, exact: false },
  { href: "/sales/new", label: "New Bill", icon: Plus, isPrimary: true, exact: true },
  { href: "/products", label: "Stock", icon: Package, exact: false },
  { href: "/customers", label: "Parties", icon: Users, exact: false },
];

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 inset-x-0 z-30 md:hidden border-t bg-background/95 backdrop-blur-md shadow-[0_-2px_10px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom)] print:hidden"
    >
      <div className="grid grid-cols-5 h-16 items-center px-1">
        {mobileNavItems.map((item) => {
          const isActive = item.isPrimary
            ? pathname === item.href
            : item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href) && pathname !== "/sales/new";

          if (item.isPrimary) {
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                className="flex flex-col items-center justify-center -mt-4"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-4 ring-background active:scale-95 transition-transform">
                  <item.icon className="h-6 w-6 stroke-[2.5]" />
                </span>
                <span className="text-[10px] font-semibold mt-0.5 text-foreground">
                  {item.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 h-full rounded-md transition-colors active:bg-muted/60",
                isActive ? "text-foreground" : "text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "flex items-center justify-center rounded-full px-3 py-1 transition-colors",
                  isActive && "bg-primary/25"
                )}
              >
                <item.icon className="h-5 w-5" />
              </span>
              <span className={cn("text-[10px] leading-none", isActive ? "font-bold" : "font-medium")}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
