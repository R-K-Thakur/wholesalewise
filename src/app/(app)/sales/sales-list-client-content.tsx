
"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation"; // Import useRouter
import { Button } from "@/components/ui/button";
import type { Sale } from "@/lib/types";
import { ChevronLeft, ChevronRight, Trash2, Loader2, AlertTriangle } from "lucide-react"; // Added Trash2, Loader2, AlertTriangle
import { ITEMS_PER_PAGE_STORAGE_KEY } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getSession, type SessionData } from "@/app/login/actions"; // Import getSession
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"; // Import AlertDialog components
import { useToast } from "@/hooks/use-toast"; // Import useToast
import { deleteSaleAction } from "./actions"; // Import deleteSaleAction

const DEFAULT_ITEMS_PER_PAGE = 10;

interface SalesListClientContentProps {
  sales: Sale[];
  initialRole?: 'owner' | 'staff';
}

export function SalesListClientContent({ sales: initialSales, initialRole }: SalesListClientContentProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [sales, setSales] = React.useState<Sale[]>(initialSales);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageJumpInput, setPageJumpInput] = React.useState("");
  const [itemsPerPage, setItemsPerPage] = React.useState(DEFAULT_ITEMS_PER_PAGE);
  const hasHydratedRef = React.useRef(false);
  const [isMounted, setIsMounted] = React.useState(false);
  const [session, setSession] = React.useState<SessionData | null>(initialRole ? ({ role: initialRole } as any) : null);

  // State for delete confirmation
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [saleToDelete, setSaleToDelete] = React.useState<Sale | null>(null);
  const [restoreStockOnDelete, setRestoreStockOnDelete] = React.useState<boolean | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const syncPageInUrl = React.useCallback((page: number) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (page <= 1) {
      url.searchParams.delete("page");
    } else {
      url.searchParams.set("page", String(page));
    }
    window.history.replaceState(null, "", url.pathname + url.search);
  }, []);

  React.useEffect(() => {
    setIsMounted(true);
    if (!initialRole) {
      async function fetchSessionData() {
        const currentSession = await getSession();
        setSession(currentSession);
      }
      fetchSessionData();
    }
    const storedItemsPerPage = localStorage.getItem(ITEMS_PER_PAGE_STORAGE_KEY);
    if (storedItemsPerPage) {
      setItemsPerPage(parseInt(storedItemsPerPage, 10) || DEFAULT_ITEMS_PER_PAGE);
    }

    // Restore current page from URL (?page=N) so reloads, edits & deletes stay on the same page
    if (typeof window !== "undefined") {
      const pageParam = parseInt(new URLSearchParams(window.location.search).get("page") || "1", 10);
      if (Number.isFinite(pageParam) && pageParam > 1) {
        setCurrentPage(pageParam);
      }
    }
    hasHydratedRef.current = true;
  }, [initialRole]);

  // Keep current page intact when sales list refreshes after a delete or edit
  React.useEffect(() => {
    setSales(initialSales);
  }, [initialSales]);

  const totalPages = Math.max(1, Math.ceil(sales.length / itemsPerPage));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  React.useEffect(() => {
    if (!hasHydratedRef.current) return;
    if (currentPage !== safeCurrentPage) {
      setCurrentPage(safeCurrentPage);
      syncPageInUrl(safeCurrentPage);
    }
  }, [currentPage, safeCurrentPage, syncPageInUrl]);

  const paginatedSales = sales.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  );

  const goToPage = (targetPage: number) => {
    const clamped = Math.min(Math.max(1, targetPage), totalPages);
    setCurrentPage(clamped);
    syncPageInUrl(clamped);
  };

  const handleNextPage = () => goToPage(safeCurrentPage + 1);
  const handlePrevPage = () => goToPage(safeCurrentPage - 1);

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageJumpInput, 10);
    if (!Number.isNaN(parsed)) {
      goToPage(parsed);
      setPageJumpInput("");
    }
  };

  const getStatusBadgeVariant = (status: Sale['paymentStatus']): "default" | "secondary" | "destructive" => {
    switch (status) {
      case 'paid':
        return 'default';
      case 'partially_paid':
        return 'secondary';
      case 'unpaid':
        return 'destructive';
      default:
        return 'secondary';
    }
  };

  const handleDeleteClick = (sale: Sale) => {
    setSaleToDelete(sale);
    setRestoreStockOnDelete(null); // Require explicit choice every time
    setIsDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!saleToDelete || restoreStockOnDelete === null) return;
    setIsDeleting(true);
    const result = await deleteSaleAction(saleToDelete.id, restoreStockOnDelete);
    if (result.success) {
      toast({
        title: "Success!",
        description: result.message,
      });
      router.refresh(); // Refresh data on the page
    } else {
      toast({
        title: "Error",
        description: result.message || "Failed to delete sale.",
        variant: "destructive",
      });
    }
    setIsDeleting(false);
    setIsDeleteDialogOpen(false);
    setSaleToDelete(null);
    setRestoreStockOnDelete(null);
  };


  if (!isMounted) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        Loading sales records...
      </div>
    );
  }

  return (
    <>
      {/* Mobile App Card View (Android / iOS) */}
      <div className="md:hidden space-y-2.5">
        {paginatedSales.map((sale) => (
          <div
            key={`mob-${sale.id}`}
            className="rounded-xl border bg-card p-3.5 shadow-xs space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Link
                    href={safeCurrentPage > 1 ? `/sales/${sale.id}?page=${safeCurrentPage}` : `/sales/${sale.id}`}
                    className="font-semibold text-sm text-foreground hover:text-primary truncate"
                  >
                    {sale.customerName || "Walk-in Customer"}
                  </Link>
                  <span
                    className={cn(
                      "text-[9px] px-1.5 py-0.5 rounded uppercase font-semibold shrink-0",
                      sale.saleType === 'retail'
                        ? "bg-purple-500/15 text-purple-700 dark:text-purple-300"
                        : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                    )}
                  >
                    {sale.saleType === 'retail' ? 'Retail' : 'Wholesale'}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {new Date(sale.saleDate).toLocaleDateString()}
                </p>
              </div>
              <Badge variant={getStatusBadgeVariant(sale.paymentStatus)} className="capitalize text-[10px] shrink-0">
                {sale.paymentStatus.replace('_', ' ')}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2 text-center">
              <div>
                <p className="text-[10px] text-muted-foreground uppercase">Total</p>
                <p className="text-xs font-bold text-foreground">Rs. {sale.totalAmount.toFixed(0)}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground uppercase">Paid</p>
                <p className="text-xs font-semibold text-foreground">Rs. {sale.totalPaidAmount.toFixed(0)}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground uppercase">Due</p>
                <p className={cn("text-xs font-bold", sale.totalAmountDue > 0 ? "text-destructive" : "text-green-600")}>
                  Rs. {sale.totalAmountDue.toFixed(0)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" asChild className="flex-1 h-9 text-xs font-medium">
                <Link href={safeCurrentPage > 1 ? `/sales/${sale.id}?page=${safeCurrentPage}` : `/sales/${sale.id}`}>View / Print Bill</Link>
              </Button>
              {session?.role === 'owner' && (
                <Button
                  variant="destructive"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  onClick={() => handleDeleteClick(sale)}
                  disabled={isDeleting}
                  title="Delete Sale"
                >
                  {isDeleting && saleToDelete?.id === sale.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </Button>
              )}
            </div>
          </div>
        ))}
        {sales.length === 0 && (
          <div className="py-8 text-center text-sm text-muted-foreground border rounded-lg border-dashed">
            No sales recorded yet.
          </div>
        )}
      </div>

      {/* Desktop Table View (Windows / Tablet) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="min-w-full divide-y divide-border">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Date</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Customer Name</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Total (Rs.)</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Paid (Rs.)</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Due (Rs.)</th>
              <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground uppercase tracking-wider">Status</th>
              <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-card divide-y divide-border">
            {paginatedSales.map((sale) => (
              <tr key={sale.id}>
                <td className="px-4 py-4 whitespace-nowrap text-sm text-muted-foreground">
                  {new Date(sale.saleDate).toLocaleDateString()}
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-foreground">
                  <div className="flex items-center gap-1.5">
                    {sale.customerId ? (
                      <Link href={`/customers/${sale.customerId}`} className="text-primary hover:underline font-medium">
                        {sale.customerName || "Walk-in Customer"}
                      </Link>
                    ) : (
                      <span>{sale.customerName || "Walk-in Customer"}</span>
                    )}
                    <span className={cn(
                      "text-[10px] px-1.5 py-0.5 rounded uppercase font-semibold",
                      sale.saleType === 'retail' 
                        ? "bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/20" 
                        : "bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/20"
                    )}>
                      {sale.saleType === 'retail' ? 'Retail' : 'Wholesale'}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm text-muted-foreground text-right">{sale.totalAmount.toFixed(2)}</td>
                <td className="px-4 py-4 whitespace-nowrap text-sm text-muted-foreground text-right">{sale.totalPaidAmount.toFixed(2)}</td>
                <td className={cn(
                  "px-4 py-4 whitespace-nowrap text-sm text-right font-medium",
                  sale.totalAmountDue > 0 ? "text-destructive" : "text-green-600"
                )}>
                  {sale.totalAmountDue.toFixed(2)}
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm text-muted-foreground text-center">
                  <Badge variant={getStatusBadgeVariant(sale.paymentStatus)} className="capitalize">
                    {sale.paymentStatus.replace('_', ' ')}
                  </Badge>
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-center space-x-1">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={safeCurrentPage > 1 ? `/sales/${sale.id}?page=${safeCurrentPage}` : `/sales/${sale.id}`}>View Details</Link>
                  </Button>
                  {session?.role === 'owner' && (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDeleteClick(sale)}
                      disabled={isDeleting}
                      title="Delete Sale"
                    >
                      {isDeleting && saleToDelete?.id === sale.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {sales.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-4 text-center text-sm text-muted-foreground">No sales recorded yet.</td>
              </tr>
            )}
            {sales.length > 0 && paginatedSales.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-4 text-center text-sm text-muted-foreground">
                  No sales records on this page. Try adjusting filters or page number.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Page {safeCurrentPage} of {totalPages} ({sales.length} total bills)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {totalPages > 2 && (
              <form onSubmit={handlePageJumpSubmit} className="flex items-center gap-1.5 mr-1">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={totalPages}
                  value={pageJumpInput}
                  onChange={(e) => setPageJumpInput(e.target.value)}
                  placeholder="Page #"
                  className="h-8 w-20 rounded-md border border-input bg-background px-2 text-xs"
                  aria-label="Go to page number"
                />
                <Button type="submit" variant="outline" size="sm" className="h-8 px-2.5 text-xs">
                  Go
                </Button>
              </form>
            )}
            <Button variant="outline" size="sm" onClick={handlePrevPage} disabled={safeCurrentPage === 1}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Previous
            </Button>
            <Button variant="outline" size="sm" onClick={handleNextPage} disabled={safeCurrentPage === totalPages}>
              Next <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {saleToDelete && (
        <AlertDialog
          open={isDeleteDialogOpen}
          onOpenChange={(open) => {
            setIsDeleteDialogOpen(open);
            if (!open) {
              setSaleToDelete(null);
              setRestoreStockOnDelete(null);
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-6 w-6 text-destructive" />
                <AlertDialogTitle>Delete Sale Record?</AlertDialogTitle>
              </div>
              <AlertDialogDescription asChild>
                <div className="space-y-3 text-sm text-muted-foreground">
                  <p>
                    Delete the sale record for <strong className="text-foreground">&quot;{saleToDelete.customerName || `ID: ${saleToDelete.id.substring(0, 8)}...`}&quot;</strong> on{" "}
                    <strong className="text-foreground">{new Date(saleToDelete.saleDate).toLocaleDateString()}</strong>? This action cannot be undone.
                  </p>

                  <div className="space-y-2 pt-1">
                    <p className="font-semibold text-foreground text-xs uppercase tracking-wide">
                      Do you want to add the products back to inventory?
                    </p>
                    <label
                      className={cn(
                        "flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer transition-colors",
                        restoreStockOnDelete === true
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border hover:bg-muted/50"
                      )}
                    >
                      <input
                        type="radio"
                        name="restoreStockChoice"
                        checked={restoreStockOnDelete === true}
                        onChange={() => setRestoreStockOnDelete(true)}
                        className="mt-0.5 h-4 w-4 accent-primary cursor-pointer"
                      />
                      <div>
                        <p className="font-semibold text-foreground text-sm leading-tight">
                          Yes, restore stock to inventory
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Use for mistaken or cancelled bills where items are still in the shop.
                        </p>
                      </div>
                    </label>

                    <label
                      className={cn(
                        "flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer transition-colors",
                        restoreStockOnDelete === false
                          ? "border-destructive bg-destructive/10 text-foreground"
                          : "border-border hover:bg-muted/50"
                      )}
                    >
                      <input
                        type="radio"
                        name="restoreStockChoice"
                        checked={restoreStockOnDelete === false}
                        onChange={() => setRestoreStockOnDelete(false)}
                        className="mt-0.5 h-4 w-4 accent-destructive cursor-pointer"
                      />
                      <div>
                        <p className="font-semibold text-foreground text-sm leading-tight">
                          No, do NOT add stock back
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Use for test bills or when inventory count should stay unchanged.
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel
                onClick={() => {
                  setIsDeleteDialogOpen(false);
                  setSaleToDelete(null);
                  setRestoreStockOnDelete(null);
                }}
                disabled={isDeleting}
              >
                Cancel
              </AlertDialogCancel>
              <Button
                type="button"
                variant="destructive"
                onClick={confirmDelete}
                disabled={isDeleting || restoreStockOnDelete === null}
              >
                {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Delete Sale
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}

