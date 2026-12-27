"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Bell,
  Check,
  DollarSign,
  FileEdit,
  Loader2,
  MessageSquarePlus,
  Package,
  PackageX,
  Plus,
  Trash2,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import type { AppAlert, Product } from "@/lib/types";
import {
  createAppAlertAction,
  deleteAppAlertAction,
  resolveAppAlertAction,
} from "./alerts-actions";

interface DashboardAlertsBellProps {
  products: Product[];
  initialAlerts: AppAlert[];
  userRole: "owner" | "staff";
}

type AlertFilter = "all" | "requests" | "system";

export function DashboardAlertsBell({
  products,
  initialAlerts,
  userRole,
}: DashboardAlertsBellProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<AlertFilter>("all");
  const [alerts, setAlerts] = useState<AppAlert[]>(initialAlerts);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Quick compose form (staff request / owner system message)
  const [showCompose, setShowCompose] = useState(false);
  const [composeType, setComposeType] = useState<
    "product_change_request" | "sale_edit_request" | "system"
  >(userRole === "owner" ? "system" : "product_change_request");
  const [composeTitle, setComposeTitle] = useState("");
  const [composeMessage, setComposeMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  // Auto-generated live alerts from inventory state
  const pendingPriceProducts = useMemo(() => {
    if (userRole !== "owner") return [];
    return products.filter((p) => p.purchasePrice === undefined || p.purchasePrice <= 0);
  }, [products, userRole]);

  const lowStockProducts = useMemo(() => {
    return products.filter((p) => {
      const threshold = typeof p.reorderThreshold === "number" ? p.reorderThreshold : 0;
      return p.quantityInStock <= 0 || (threshold > 0 && p.quantityInStock <= threshold);
    });
  }, [products]);

  const openStoredAlerts = useMemo(
    () => alerts.filter((a) => a.status === "open"),
    [alerts]
  );

  const requestAlerts = useMemo(
    () =>
      openStoredAlerts.filter(
        (a) => a.type === "product_change_request" || a.type === "sale_edit_request"
      ),
    [openStoredAlerts]
  );

  const systemStoredAlerts = useMemo(
    () => openStoredAlerts.filter((a) => a.type === "system"),
    [openStoredAlerts]
  );

  const totalAlertsCount =
    openStoredAlerts.length + pendingPriceProducts.length + lowStockProducts.length;
  const requestsCount = requestAlerts.length;
  const systemCount =
    systemStoredAlerts.length + pendingPriceProducts.length + lowStockProducts.length;

  const hasAlerts = totalAlertsCount > 0;

  const handleResolve = async (alertId: string) => {
    setBusyId(alertId);
    const res = await resolveAppAlertAction(alertId);
    if (res.success) {
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, status: "resolved" } : a))
      );
      toast({ title: "Done", description: res.message });
      router.refresh();
    } else {
      toast({ title: "Error", description: res.message, variant: "destructive" });
    }
    setBusyId(null);
  };

  const handleDelete = async (alertId: string) => {
    setBusyId(alertId);
    const res = await deleteAppAlertAction(alertId);
    if (res.success) {
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      toast({ title: "Deleted", description: res.message });
      router.refresh();
    } else {
      toast({ title: "Error", description: res.message, variant: "destructive" });
    }
    setBusyId(null);
  };

  const handleSendAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeTitle.trim() || !composeMessage.trim()) return;
    setIsSending(true);
    const res = await createAppAlertAction({
      type: composeType,
      title: composeTitle.trim(),
      message: composeMessage.trim(),
    });
    if (res.success && res.alert) {
      setAlerts((prev) => [res.alert!, ...prev]);
      setComposeTitle("");
      setComposeMessage("");
      setShowCompose(false);
      toast({ title: "Sent!", description: res.message });
      router.refresh();
    } else {
      toast({ title: "Error", description: res.message, variant: "destructive" });
    }
    setIsSending(false);
  };

  const showRequests = filter === "all" || filter === "requests";
  const showSystem = filter === "all" || filter === "system";

  return (
    <>
      {/* Glowing Alerts Bell Button */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={hasAlerts ? `${totalAlertsCount} active alerts` : "No active alerts"}
        title={hasAlerts ? `${totalAlertsCount} active alert(s)` : "Alerts"}
        className={cn(
          "relative inline-flex h-9 w-9 items-center justify-center rounded-full border transition-all active:scale-95",
          hasAlerts
            ? "border-amber-500/80 bg-amber-500/15 text-amber-600 dark:text-amber-400 shadow-[0_0_14px_rgba(245,158,11,0.55)] hover:bg-amber-500/25"
            : "border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted"
        )}
      >
        {hasAlerts && (
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-amber-400/30 animate-ping"
          />
        )}
        <Bell className={cn("h-4 w-4 relative z-10", hasAlerts && "fill-amber-500/25")} />
        {hasAlerts && (
          <span className="absolute -top-1.5 -right-1.5 z-20 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground shadow-sm">
            {totalAlertsCount > 99 ? "99+" : totalAlertsCount}
          </span>
        )}
      </button>

      {/* Alerts List Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg w-[95vw] max-h-[85vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 pb-3 border-b space-y-2">
            <div className="flex items-center justify-between gap-2 pr-6">
              <div>
                <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <Bell className={cn("h-4 w-4", hasAlerts ? "text-amber-500" : "text-muted-foreground")} />
                  Alerts &amp; Requests
                  {hasAlerts && (
                    <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-5">
                      {totalAlertsCount}
                    </Badge>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs mt-0.5">
                  Staff requests, pending purchase prices, low stock &amp; system notes.
                </DialogDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant={showCompose ? "secondary" : "outline"}
                onClick={() => setShowCompose((prev) => !prev)}
                className="h-8 text-xs gap-1 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                {userRole === "owner" ? "Note" : "Request"}
              </Button>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  filter === "all"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                All ({totalAlertsCount})
              </button>
              <button
                type="button"
                onClick={() => setFilter("requests")}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  filter === "requests"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                Requests ({requestsCount})
              </button>
              <button
                type="button"
                onClick={() => setFilter("system")}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  filter === "system"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                Stock &amp; System ({systemCount})
              </button>
            </div>
          </DialogHeader>

          {/* Optional Quick Compose Form */}
          {showCompose && (
            <form onSubmit={handleSendAlert} className="p-4 bg-muted/40 border-b space-y-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setComposeType("product_change_request")}
                  className={cn(
                    "px-2.5 py-1 rounded-md border text-[11px] font-medium",
                    composeType === "product_change_request"
                      ? "bg-background border-primary text-foreground"
                      : "border-transparent text-muted-foreground"
                  )}
                >
                  Product Change
                </button>
                <button
                  type="button"
                  onClick={() => setComposeType("sale_edit_request")}
                  className={cn(
                    "px-2.5 py-1 rounded-md border text-[11px] font-medium",
                    composeType === "sale_edit_request"
                      ? "bg-background border-primary text-foreground"
                      : "border-transparent text-muted-foreground"
                  )}
                >
                  Bill Edit Request
                </button>
                {userRole === "owner" && (
                  <button
                    type="button"
                    onClick={() => setComposeType("system")}
                    className={cn(
                      "px-2.5 py-1 rounded-md border text-[11px] font-medium",
                      composeType === "system"
                        ? "bg-background border-primary text-foreground"
                        : "border-transparent text-muted-foreground"
                    )}
                  >
                    System Note
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="alert-title" className="text-xs">Title</Label>
                <Input
                  id="alert-title"
                  value={composeTitle}
                  onChange={(e) => setComposeTitle(e.target.value)}
                  placeholder={
                    composeType === "sale_edit_request"
                      ? "e.g., Fix qty on bill for Ramesh"
                      : composeType === "product_change_request"
                      ? "e.g., Update price for Hair Oil"
                      : "e.g., Supplier delivery at 4 PM"
                  }
                  required
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="alert-msg" className="text-xs">Details</Label>
                <Textarea
                  id="alert-msg"
                  value={composeMessage}
                  onChange={(e) => setComposeMessage(e.target.value)}
                  placeholder="Write short details..."
                  rows={2}
                  required
                  className="text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowCompose(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isSending} className="gap-1.5">
                  {isSending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageSquarePlus className="h-3.5 w-3.5" />}
                  Send Alert
                </Button>
              </div>
            </form>
          )}

          {/* Alerts Scrollable List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {totalAlertsCount === 0 && (
              <div className="py-10 text-center text-sm text-muted-foreground">
                All clear — no pending alerts or requests.
              </div>
            )}

            {/* 1. Staff Requests (Product Change & Sale Bill Edit) */}
            {showRequests &&
              requestAlerts.map((alert) => {
                const isSaleReq = alert.type === "sale_edit_request";
                return (
                  <div
                    key={alert.id}
                    className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="p-1.5 rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5">
                          {isSaleReq ? <FileEdit className="h-4 w-4" /> : <Package className="h-4 w-4" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-semibold text-foreground leading-snug">
                              {alert.title}
                            </p>
                            <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 border-blue-500/40 text-blue-700 dark:text-blue-300">
                              {isSaleReq ? "Bill Edit" : "Product Change"}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5 whitespace-pre-line">
                            {alert.message}
                          </p>
                          <p className="text-[10px] text-muted-foreground mt-1">
                            By {alert.requestedByName || alert.requestedByEmail || "Staff"} •{" "}
                            {new Date(alert.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      {alert.link && (
                        <Button variant="outline" size="sm" asChild className="h-7 text-xs gap-1" onClick={() => setOpen(false)}>
                          <Link href={alert.link}>
                            Open <ExternalLink className="h-3 w-3" />
                          </Link>
                        </Button>
                      )}
                      {userRole === "owner" && (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busyId === alert.id}
                            onClick={() => handleResolve(alert.id)}
                            className="h-7 text-xs gap-1"
                          >
                            {busyId === alert.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                            Mark Done
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={busyId === alert.id}
                            onClick={() => handleDelete(alert.id)}
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            title="Delete alert"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

            {/* 2. System Messages */}
            {showSystem &&
              systemStoredAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-xl border border-border bg-muted/30 p-3 space-y-2"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-1.5 rounded-lg bg-primary/20 text-foreground shrink-0 mt-0.5">
                      <Bell className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-sm font-semibold text-foreground leading-snug">{alert.title}</p>
                        <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4">System</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 whitespace-pre-line">{alert.message}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {new Date(alert.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  {userRole === "owner" && (
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === alert.id}
                        onClick={() => handleResolve(alert.id)}
                        className="h-7 text-xs gap-1"
                      >
                        <Check className="h-3 w-3" /> Dismiss
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={busyId === alert.id}
                        onClick={() => handleDelete(alert.id)}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}

            {/* 3. Pending Purchase Prices (Owner only — moved out of top Dashboard card!) */}
            {showSystem &&
              pendingPriceProducts.map((product) => (
                <div
                  key={`price-${product.id}`}
                  className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 flex items-center justify-between gap-2"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                      <DollarSign className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{product.name}</p>
                      <p className="text-xs text-amber-700 dark:text-amber-400">
                        Purchase price not set ({product.category})
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    asChild
                    onClick={() => setOpen(false)}
                    className="h-8 text-xs border-amber-500/60 text-amber-700 dark:text-amber-400 shrink-0"
                  >
                    <Link href={`/products/${product.id}/edit`}>Set Price</Link>
                  </Button>
                </div>
              ))}

            {/* 4. Low / Out of Stock System Alerts */}
            {showSystem &&
              lowStockProducts.map((product) => {
                const isOut = product.quantityInStock <= 0;
                return (
                  <div
                    key={`stock-${product.id}`}
                    className={cn(
                      "rounded-xl border p-3 flex items-center justify-between gap-2",
                      isOut
                        ? "border-destructive/40 bg-destructive/5"
                        : "border-orange-500/35 bg-orange-500/5"
                    )}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={cn(
                          "p-1.5 rounded-lg shrink-0",
                          isOut
                            ? "bg-destructive/15 text-destructive"
                            : "bg-orange-500/15 text-orange-600 dark:text-orange-400"
                        )}
                      >
                        {isOut ? <PackageX className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{product.name}</p>
                        <p className={cn("text-xs font-medium", isOut ? "text-destructive" : "text-orange-700 dark:text-orange-400")}>
                          {isOut
                            ? "Out of stock (0 left)"
                            : `Low stock: ${product.quantityInStock} ${product.baseUnit} left`}
                        </p>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" asChild onClick={() => setOpen(false)} className="h-8 text-xs shrink-0">
                      <Link href={`/purchases/new`}>Restock</Link>
                    </Button>
                  </div>
                );
              })}

            {filter === "requests" && requestsCount === 0 && (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No pending product change or bill edit requests from staff.
              </div>
            )}
            {filter === "system" && systemCount === 0 && (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No stock or system alerts right now.
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
