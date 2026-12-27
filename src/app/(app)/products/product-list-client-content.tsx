
"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import type { Product } from "@/lib/types";
import { deleteProductAction, addStockToProductAction } from "./actions";
import { ChevronLeft, ChevronRight, PlusCircle, Edit, Trash2, PackagePlus, Loader2, Search, AlertTriangle } from "lucide-react";
import { ITEMS_PER_PAGE_STORAGE_KEY } from "@/lib/constants";
import { getSession, type SessionData } from "@/app/login/actions";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const DEFAULT_ITEMS_PER_PAGE = 10;

interface ProductListClientContentProps {
  products: Product[];
  initialRole?: 'owner' | 'staff';
}

export function ProductListClientContent({ products: initialProducts, initialRole }: ProductListClientContentProps) {
  const router = useRouter();
  const { toast } = useToast();
  
  const [searchTerm, setSearchTerm] = React.useState("");
  
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [productToDelete, setProductToDelete] = React.useState<Product | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const [isAddStockDialogOpen, setIsAddStockDialogOpen] = React.useState(false);
  const [productForStockAdd, setProductForStockAdd] = React.useState<Product | null>(null);
  const [quantityToAdd, setQuantityToAdd] = React.useState<number | string>("");
  const [newPurchasePrice, setNewPurchasePrice] = React.useState<number | string>("");
  const [isSubmittingStock, setIsSubmittingStock] = React.useState(false);

  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageJumpInput, setPageJumpInput] = React.useState("");
  const [itemsPerPage, setItemsPerPage] = React.useState(DEFAULT_ITEMS_PER_PAGE);
  const hasHydratedRef = React.useRef(false);
  
  const isOwner = initialRole === 'owner';
  const [session, setSession] = React.useState<SessionData | null>(initialRole ? ({ role: initialRole } as any) : null);
  const [sessionLoaded, setSessionLoaded] = React.useState(Boolean(initialRole));
  const [isMounted, setIsMounted] = React.useState(false);

  const [showPurchasePriceColumn, setShowPurchasePriceColumn] = React.useState(isOwner);
  const [tableColSpan, setTableColSpan] = React.useState(isOwner ? 8 : 7);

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
        if (currentSession && currentSession.role !== 'staff') {
          setShowPurchasePriceColumn(true);
          setTableColSpan(8);
        } else {
          setShowPurchasePriceColumn(false);
          setTableColSpan(7);
        }
        setSessionLoaded(true);
      }
      fetchSessionData();
    }

    const storedItemsPerPage = localStorage.getItem(ITEMS_PER_PAGE_STORAGE_KEY);
    if (storedItemsPerPage) {
      setItemsPerPage(parseInt(storedItemsPerPage, 10) || DEFAULT_ITEMS_PER_PAGE);
    }

    // Restore current page from URL (?page=N) so edits, reloads & deletes stay on the same page
    if (typeof window !== "undefined") {
      const pageParam = parseInt(new URLSearchParams(window.location.search).get("page") || "1", 10);
      if (Number.isFinite(pageParam) && pageParam > 1) {
        setCurrentPage(pageParam);
      }
    }
    hasHydratedRef.current = true;
  }, [initialRole]);

  const filteredProducts = React.useMemo(() => {
    const lowercasedSearchTerm = searchTerm.toLowerCase().trim();
    if (!lowercasedSearchTerm) return initialProducts;
    return initialProducts.filter(product =>
      product.name.toLowerCase().includes(lowercasedSearchTerm) ||
      product.category.toLowerCase().includes(lowercasedSearchTerm) ||
      (product.sku && product.sku.toLowerCase().includes(lowercasedSearchTerm)) ||
      (product.barcode && product.barcode.toLowerCase().includes(lowercasedSearchTerm))
    );
  }, [initialProducts, searchTerm]);

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
    syncPageInUrl(1);
  };


  const handleDeleteClick = (product: Product) => {
    setProductToDelete(product);
    setIsDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (productToDelete) {
      setIsDeleting(true);
      const result = await deleteProductAction(productToDelete.id);
      if (result.success) {
        toast({
          title: "Success!",
          description: result.message,
        });
        router.refresh(); 
      } else {
        toast({
          title: "Error",
          description: result.message || "Failed to delete product.",
          variant: "destructive",
        });
      }
      setIsDeleting(false);
    }
    setProductToDelete(null);
    setIsDeleteDialogOpen(false);
  };

  const handleAddStockClick = (product: Product) => {
    setProductForStockAdd(product);
    setQuantityToAdd("");
    if (showPurchasePriceColumn) {
      setNewPurchasePrice(product.purchasePrice !== undefined ? product.purchasePrice.toString() : "");
    } else {
      setNewPurchasePrice(""); 
    }
    setIsAddStockDialogOpen(true);
  };

  const handleConfirmAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForStockAdd || quantityToAdd === "" || Number(quantityToAdd) <= 0) {
      toast({ title: "Input Error", description: "Please enter a valid quantity to add.", variant: "destructive" });
      return;
    }
    setIsSubmittingStock(true);
    const qty = Number(quantityToAdd);
    
    let price: number | undefined = undefined;
    if (showPurchasePriceColumn && newPurchasePrice !== "") {
      price = Number(newPurchasePrice);
      if (price !== undefined && price < 0) {
          toast({ title: "Input Error", description: "Purchase price cannot be negative.", variant: "destructive" });
          setIsSubmittingStock(false);
          return;
      }
    }

    const result = await addStockToProductAction(productForStockAdd.id, qty, price);
    if (result.success) {
      toast({ title: "Success", description: result.message });
      setIsAddStockDialogOpen(false);
      router.refresh(); 
    } else {
      toast({ title: "Error", description: result.message, variant: "destructive" });
    }
    setIsSubmittingStock(false);
  };

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / itemsPerPage));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  // If deleting the last item on the final page shrinks totalPages, clamp gracefully instead of jumping to page 1
  React.useEffect(() => {
    if (!hasHydratedRef.current) return;
    if (currentPage !== safeCurrentPage) {
      setCurrentPage(safeCurrentPage);
      syncPageInUrl(safeCurrentPage);
    }
  }, [currentPage, safeCurrentPage, syncPageInUrl]);

  const paginatedProducts = filteredProducts.slice(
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
  
  if (!isMounted || !sessionLoaded) {
    return <div className="py-10 text-center text-muted-foreground">Loading products list and user data...</div>;
  }

  return (
    <>
      <div className="mb-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search products by name, category, or SKU..."
            value={searchTerm}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="pl-10 w-full md:w-1/2 lg:w-1/3"
          />
        </div>
      </div>

      {/* Mobile App Card View (Android / iOS) */}
      <div className="md:hidden space-y-2.5">
        {paginatedProducts.map((product) => (
          <div
            key={`mob-${product.id}`}
            className="rounded-xl border bg-card p-3.5 shadow-xs space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-sm text-foreground leading-snug">{product.name}</p>
                <div className="flex items-center gap-1.5 flex-wrap mt-1">
                  <span className="text-[11px] text-muted-foreground">{product.category}</span>
                  {product.sku && (
                    <span className="text-[10px] font-mono bg-muted text-muted-foreground px-1.5 py-0.5 rounded">
                      SKU: {product.sku}
                    </span>
                  )}
                </div>
              </div>
              <Badge
                variant={product.quantityInStock <= (product.reorderThreshold || 0) ? "destructive" : "secondary"}
                className="text-xs shrink-0 font-semibold"
              >
                {product.quantityInStock} {product.baseUnit}
              </Badge>
            </div>

            <div className={cn("grid gap-2 rounded-lg bg-muted/40 p-2 text-center", showPurchasePriceColumn ? "grid-cols-3" : "grid-cols-2")}>
              {showPurchasePriceColumn && (
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase">Buy/{product.purchaseUnit}</p>
                  <p className="text-xs font-semibold">Rs. {product.purchasePrice.toFixed(0)}</p>
                </div>
              )}
              <div>
                <p className="text-[10px] text-muted-foreground uppercase">Retail</p>
                <p className="text-xs font-semibold">Rs. {product.retailPricePerBaseUnit.toFixed(0)}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground uppercase">Wholesale</p>
                <p className="text-xs font-bold text-foreground">Rs. {product.wholesalePricePerBaseUnit.toFixed(0)}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => handleAddStockClick(product)} className="flex-1 h-9 text-xs gap-1">
                <PackagePlus className="h-3.5 w-3.5" /> Add Stock
              </Button>
              <Button variant="outline" size="sm" asChild className="h-9 px-3 text-xs gap-1">
                <Link href={safeCurrentPage > 1 ? `/products/${product.id}/edit?page=${safeCurrentPage}` : `/products/${product.id}/edit`}>
                  <Edit className="h-3.5 w-3.5" /> Edit
                </Link>
              </Button>
              {session?.role === 'owner' && (
                <Button
                  variant="destructive"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  onClick={() => handleDeleteClick(product)}
                  disabled={isDeleting && productToDelete?.id === product.id}
                  title="Delete Product"
                >
                  {isDeleting && productToDelete?.id === product.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </Button>
              )}
            </div>
          </div>
        ))}
        {filteredProducts.length === 0 && (
          <div className="py-8 text-center text-sm text-muted-foreground border rounded-lg border-dashed">
            {searchTerm ? `No products found matching "${searchTerm}".` : "No products found."}
          </div>
        )}
      </div>

      {/* Desktop Table View (Windows / Tablet) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="min-w-full divide-y divide-border">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Name</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Category</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Stock</th>
              {showPurchasePriceColumn && (
                <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Purch. Price (Rs.)</th>
              )}
              <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Retail Price (Rs.)</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Wholesale Price (Rs.)</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Units</th>
              <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-card divide-y divide-border">
            {paginatedProducts.map((product) => (
              <tr key={product.id}>
                <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-foreground">
                  <div>{product.name}</div>
                  {(product.sku || product.barcode) && (
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {product.sku && (
                        <span className="text-[10px] font-mono bg-muted text-muted-foreground px-1.5 py-0.5 rounded">
                          SKU: {product.sku}
                        </span>
                      )}
                      {product.barcode && (
                        <span className="text-[10px] font-mono bg-primary/10 text-primary px-1.5 py-0.5 rounded">
                          BARCODE: {product.barcode}
                        </span>
                      )}
                    </div>
                  )}
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm text-muted-foreground">{product.category}</td>
                <td className="px-4 py-4 whitespace-nowrap text-sm text-muted-foreground">{product.quantityInStock} {product.baseUnit}</td>
                {showPurchasePriceColumn && (
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-muted-foreground text-right">{product.purchasePrice.toFixed(2)} <span className="text-xs">/{product.purchaseUnit}</span></td>
                )}
                <td className="px-4 py-4 whitespace-nowrap text-sm text-muted-foreground text-right">{product.retailPricePerBaseUnit.toFixed(2)} <span className="text-xs">/{product.baseUnit}</span></td>
                <td className="px-4 py-4 whitespace-nowrap text-sm text-muted-foreground text-right">{product.wholesalePricePerBaseUnit.toFixed(2)} <span className="text-xs">/{product.baseUnit}</span></td>
                <td className="px-4 py-4 whitespace-nowrap text-sm text-muted-foreground">
                    {product.baseUnit} / {product.purchaseUnit}
                    {product.baseUnit !== product.purchaseUnit && ` (${product.purchaseUnitConversionFactor}:1)`}
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-center space-x-1">
                  <Button variant="outline" size="sm" onClick={() => handleAddStockClick(product)} title="Add Stock">
                    <PackagePlus className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="sm" asChild title="Edit Product">
                    <Link href={safeCurrentPage > 1 ? `/products/${product.id}/edit?page=${safeCurrentPage}` : `/products/${product.id}/edit`}><Edit className="h-4 w-4" /></Link>
                  </Button>
                  {session?.role === 'owner' && (
                    <Button 
                      variant="destructive" 
                      size="sm" 
                      onClick={() => handleDeleteClick(product)} 
                      disabled={isDeleting && productToDelete?.id === product.id}
                      title="Delete Product"
                    >
                      {isDeleting && productToDelete?.id === product.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {filteredProducts.length === 0 && (
              <tr>
                <td colSpan={tableColSpan} className="px-6 py-4 text-center text-sm text-muted-foreground">
                    {searchTerm ? `No products found matching "${searchTerm}".` : "No products found."}
                </td>
              </tr>
            )}
             {filteredProducts.length > 0 && paginatedProducts.length === 0 && currentPage > 1 && (
              <tr>
                <td colSpan={tableColSpan} className="px-6 py-4 text-center text-sm text-muted-foreground">
                  No products on this page. Try adjusting your search or page number.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Page {safeCurrentPage} of {totalPages} ({filteredProducts.length} total items)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {totalPages > 2 && (
              <form onSubmit={handlePageJumpSubmit} className="flex items-center gap-1.5 mr-1">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={totalPages}
                  value={pageJumpInput}
                  onChange={(e) => setPageJumpInput(e.target.value)}
                  placeholder="Page #"
                  className="h-8 w-20 text-xs"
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

      {productToDelete && (
        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-6 w-6 text-destructive" />
                 <AlertDialogTitle>Delete Product: {productToDelete.name}?</AlertDialogTitle>
              </div>
              <AlertDialogDescription>
                This action cannot be undone. This will permanently delete the product
                "{productToDelete.name}". Associated sales records will remain but may show this product as unlisted.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => {setIsDeleteDialogOpen(false); setProductToDelete(null);}} disabled={isDeleting}>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={confirmDelete} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground" disabled={isDeleting}>
                 {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Delete Product
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {productForStockAdd && (
        <Dialog open={isAddStockDialogOpen} onOpenChange={setIsAddStockDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <form onSubmit={handleConfirmAddStock}>
              <DialogHeader>
                <DialogTitle>Add Stock for: {productForStockAdd.name}</DialogTitle>
                <DialogDescription>
                  Current Stock: {productForStockAdd.quantityInStock} {productForStockAdd.baseUnit}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="quantityToAdd" className="text-right col-span-1">
                    Quantity (in {productForStockAdd.purchaseUnit})
                  </Label>
                  <Input
                    id="quantityToAdd"
                    type="number"
                    value={quantityToAdd}
                    onChange={(e) => setQuantityToAdd(e.target.value)}
                    className="col-span-3"
                    min="1"
                    required
                    disabled={isSubmittingStock}
                  />
                </div>
                {showPurchasePriceColumn && ( 
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="newPurchasePrice" className="text-right col-span-1">
                      Price / {productForStockAdd.purchaseUnit} (Rs.)
                    </Label>
                    <Input
                      id="newPurchasePrice"
                      type="number"
                      value={newPurchasePrice}
                      onChange={(e) => setNewPurchasePrice(e.target.value)}
                      className="col-span-3"
                      placeholder={`Optional. Current: Rs. ${productForStockAdd.purchasePrice.toFixed(2)}`}
                      step="0.01"
                      min="0"
                      disabled={isSubmittingStock}
                    />
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsAddStockDialogOpen(false)} disabled={isSubmittingStock}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmittingStock || quantityToAdd === "" || Number(quantityToAdd) <=0}>
                  {isSubmittingStock && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Add Stock
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
