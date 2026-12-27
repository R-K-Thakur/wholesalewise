"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Eye, EyeOff, IndianRupee, Users } from "lucide-react";
import { cn } from "@/lib/utils";

interface SensitiveStatCardProps {
  title: string;
  amount: number;
  variant: "revenue" | "dues";
  subtitle?: string;
  href?: string;
}

export function SensitiveStatCard({
  title,
  amount,
  variant,
  subtitle,
  href,
}: SensitiveStatCardProps) {
  // Always hidden by default when opening the dashboard for privacy
  const [isVisible, setIsVisible] = useState(false);

  const formattedAmount = amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const isDues = variant === "dues";

  return (
    <Card
      className={cn(
        "h-full transition-shadow duration-200 hover:shadow-md",
        isDues && "border-l-4 border-l-destructive"
      )}
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setIsVisible((prev) => !prev)}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            aria-label={isVisible ? `Hide ${title}` : `Show ${title}`}
            title={isVisible ? `Hide ${title}` : `Show ${title}`}
          >
            {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
          {isDues ? (
            <Users className="h-4 w-4 text-destructive" />
          ) : (
            <IndianRupee className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </CardHeader>
      <CardContent>
        {href ? (
          <Link href={href} className="block group">
            <div
              className={cn(
                "text-2xl font-bold tracking-tight select-none",
                isDues ? "text-destructive" : "text-foreground",
                "group-hover:underline decoration-1 underline-offset-4"
              )}
            >
              {isVisible ? `Rs. ${formattedAmount}` : "Rs. ••••••"}
            </div>
            {subtitle && (
              <p className="text-xs text-muted-foreground mt-1">
                {isVisible ? subtitle : "Hidden • Click eye to view"}
              </p>
            )}
          </Link>
        ) : (
          <>
            <div
              className={cn(
                "text-2xl font-bold tracking-tight select-none",
                isDues ? "text-destructive" : "text-foreground"
              )}
            >
              {isVisible ? `Rs. ${formattedAmount}` : "Rs. ••••••"}
            </div>
            {!isVisible && (
              <p className="text-xs text-muted-foreground mt-1">
                Hidden • Click eye to view
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
