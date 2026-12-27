
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Loader2, UserCircle, CalendarDays, ShieldAlert, Edit3, Wand2 } from "lucide-react";
import * as React from "react";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PRODUCT_CATEGORIES, PRODUCT_UNITS } from "@/lib/constants";
import { useToast } from "@/hooks/use-toast";
import { getProductByIdAction, updateProductAction } from "../../actions";
import { productFormSchema, type ValidatedProductFormData } from "../../schema";
import type { Product } from '@/lib/types';
import { getSession, type SessionData } from "@/app/login/actions";

export default function EditProductPage() {
  const router = useRouter();
  const params = useParams();
  const productId = params.id as string;
  const { toast } = useToast();

  const [session, setSession] = useState<SessionData | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [userRole, setUserRole] = useState<SessionData['role'] | undefined>(undefined);

  const [isLoadingProduct, setIsLoadingProduct] = React.useState(true);
  const [productNotFound, setProductNotFound] = React.useState(false);
  const [productName, setProductName] = React.useState("Product");
  const [productDetails, setProductDetails] = React.useState<Product | null>(null);
  const [backToProductsUrl, setBackToProductsUrl] = React.useState("/products");

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const pageParam = parseInt(new URLSearchParams(window.location.search).get("page") || "1", 10);
      if (Number.isFinite(pageParam) && pageParam > 1) {
        setBackToProductsUrl(`/products?page=${pageParam}`);
      }
    }
  }, []);


  const form = useForm<ValidatedProductFormData>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
        productName: "",
        category: PRODUCT_CATEGORIES[0],
        baseUnit: PRODUCT_UNITS[0],
        purchaseUnit: PRODUCT_UNITS[0],
        purchaseUnitConversionFactor: 1,
        purchasePrice: '' as unknown as number,
        retailPricePerBaseUnit: '' as unknown as number, // Will be handled by Zod default
        wholesalePricePerBaseUnit: '' as unknown as number,
        initialStock: '' as unknown as number,
        reorderThreshold: 0,
        sku: '',
        barcode: '',
    }
  });

  const watchedBaseUnit = useWatch({ control: form.control, name: "baseUnit" });
  const watchedPurchaseUnit = useWatch({ control: form.control, name: "purchaseUnit" });

  const showConversionFactorInput = React.useMemo(() => {
    if (watchedBaseUnit === watchedPurchaseUnit) return false;
    if (watchedPurchaseUnit === "dozen" && watchedBaseUnit === "piece") return false;
    return true;
  }, [watchedBaseUnit, watchedPurchaseUnit]);

  React.useEffect(() => {
    async function fetchInitialData() {
      setIsLoadingSession(true);
      setIsLoadingProduct(true);

      const currentSession = await getSession();
      setSession(currentSession);
      setUserRole(currentSession?.role);
      setIsLoadingSession(false);

      if (productId) {
        try {
          const product = await getProductByIdAction(productId);
          if (product) {
            setProductName(product.name);
            setProductDetails(product);
            let conversionFactor = product.purchaseUnitConversionFactor;
            if (product.purchaseUnit === "dozen" && product.baseUnit === "piece") {
              conversionFactor = 12;
            } else if (product.baseUnit === product.purchaseUnit) {
              conversionFactor = 1;
            }

            // Determine wholesale price to display in form
            // If purchase unit is different from base unit, display price per purchase unit
            let wholesalePriceForForm = product.wholesalePricePerBaseUnit;
            if (product.baseUnit !== product.purchaseUnit && product.purchaseUnitConversionFactor && product.purchaseUnitConversionFactor > 0) {
              wholesalePriceForForm = product.wholesalePricePerBaseUnit * product.purchaseUnitConversionFactor;
            }


            form.reset({
              productName: product.name,
              category: product.category,
              baseUnit: product.baseUnit,
              purchaseUnit: product.purchaseUnit,
              purchaseUnitConversionFactor: conversionFactor,
              purchasePrice: product.purchasePrice,
              retailPricePerBaseUnit: product.retailPricePerBaseUnit ?? 0,
              wholesalePricePerBaseUnit: parseFloat(wholesalePriceForForm.toFixed(2)), // This is what user edits
              initialStock: product.quantityInStock,
              reorderThreshold: product.reorderThreshold ?? 0,
              sku: product.sku || '',
              barcode: product.barcode || '',
            });
            setProductNotFound(false);
          } else {
            setProductNotFound(true);
            toast({ title: "Error", description: "Product not found.", variant: "destructive" });
          }
        } catch (error) {
          console.error("Failed to fetch product:", error);
          toast({ title: "Error", description: "Failed to load product details.", variant: "destructive" });
          setProductNotFound(true);
        } finally {
          setIsLoadingProduct(false);
        }
      } else {
        setIsLoadingProduct(false);
        setProductNotFound(true);
      }
    }
    fetchInitialData();
  }, [productId, form, toast]);


  React.useEffect(() => {
    if (watchedPurchaseUnit === "dozen" && watchedBaseUnit === "piece") {
      form.setValue("purchaseUnitConversionFactor", 12, { shouldValidate: true });
    } else if (watchedBaseUnit === watchedPurchaseUnit) {
      const currentFactor = form.getValues("purchaseUnitConversionFactor");
      if (currentFactor !== 1) {
        form.setValue("purchaseUnitConversionFactor", 1, { shouldValidate: true });
      }
    }
  }, [watchedBaseUnit, watchedPurchaseUnit, form]);


  const { isSubmitting } = form.formState;

  async function onSubmit(data: ValidatedProductFormData) {
    let submissionData = {...data};

    if (submissionData.baseUnit === submissionData.purchaseUnit) {
      submissionData.purchaseUnitConversionFactor = 1;
    } else if (submissionData.purchaseUnit === "dozen" && submissionData.baseUnit === "piece") {
      submissionData.purchaseUnitConversionFactor = 12;
    }

    if (submissionData.baseUnit !== submissionData.purchaseUnit &&
        !(submissionData.purchaseUnit === "dozen" && submissionData.baseUnit === "piece") &&
        (!submissionData.purchaseUnitConversionFactor || submissionData.purchaseUnitConversionFactor < 1) ) {
        toast({ title: "Error", description: "A valid conversion factor (>0) is required if units differ and are not dozen/piece.", variant: "destructive" });
        form.setError("purchaseUnitConversionFactor", { type: "manual", message: "Conversion factor is required and must be > 0."});
        return;
    }

    if (userRole === 'staff' && productDetails) {
        submissionData.purchasePrice = productDetails.purchasePrice;
    }

    // Convert wholesale price to per base unit if entered per purchase unit
    if (submissionData.baseUnit !== submissionData.purchaseUnit && submissionData.purchaseUnitConversionFactor && submissionData.purchaseUnitConversionFactor > 0) {
      const enteredWholesalePrice = submissionData.wholesalePricePerBaseUnit; // User entered this as "per purchase unit"
      submissionData.wholesalePricePerBaseUnit = parseFloat((enteredWholesalePrice / submissionData.purchaseUnitConversionFactor).toFixed(2));
    }


    try {
      const result = await updateProductAction(productId, submissionData);
      if (result.success) {
        toast({
          title: "Success!",
          description: result.message,
        });
        router.push(backToProductsUrl);
        router.refresh();
      } else {
        toast({
          title: "Error",
          description: result.message || "Failed to update product.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Failed to update product:", error);
      toast({
        title: "Error",
        description: "An unexpected error occurred. Please try again.",
        variant: "destructive",
      });
    }
  }

  const canEditStock = userRole === 'owner';
  const canEditPurchasePrice = userRole === 'owner';
  const wholesalePriceUnitLabel = watchedBaseUnit === watchedPurchaseUnit ? watchedBaseUnit : watchedPurchaseUnit || "Purchase Unit";


  if (isLoadingProduct || isLoadingSession) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-lg text-muted-foreground mt-4">Loading product details...</p>
      </div>
    );
  }

  if (productNotFound) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <p className="text-xl text-muted-foreground">Product not found.</p>
        <Button variant="outline" asChild className="mt-4">
          <Link href={backToProductsUrl}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Products
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href={backToProductsUrl}>
            <ArrowLeft className="h-5 w-5" />
            <span className="sr-only">Back to Products</span>
          </Link>
        </Button>
        <h1 className="text-3xl font-bold tracking-tight font-headline">Edit Product: {productName}</h1>
      </div>

      <Card className="max-w-2xl mx-auto w-full">
        <CardHeader>
          <CardTitle>Edit Product Details</CardTitle>
          <CardDescription>Modify the information for product: {productName}.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="productName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Product Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Lavender Bliss Soap" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a category..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {PRODUCT_CATEGORIES.map(category => (
                          <SelectItem key={category} value={category}>{category}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="barcode"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel>Barcode (Optional)</FormLabel>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 text-xs text-primary gap-1 px-1.5 hover:bg-primary/10"
                          onClick={() => {
                            const randomDigits = Math.floor(100000000 + Math.random() * 900000000);
                            const generatedCode = `890${randomDigits}`;
                            field.onChange(generatedCode);
                            toast({
                              title: "Barcode Generated",
                              description: `Generated code: ${generatedCode}. You can print or use this on product labels later.`,
                            });
                          }}
                        >
                          <Wand2 className="h-3 w-3" /> Auto-Generate
                        </Button>
                      </div>
                      <FormControl>
                        <Input placeholder="Leave blank or scan/enter barcode" {...field} />
                      </FormControl>
                      <p className="text-[11px] text-muted-foreground">
                        Not using barcodes yet? You can safely leave this blank and add or generate barcodes anytime later.
                      </p>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sku"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SKU / Item Code</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. SOAP-LAV-01" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="purchaseUnit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Purchase Unit (Bought As)</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select purchase unit..." /></SelectTrigger></FormControl>
                        <SelectContent>
                          {PRODUCT_UNITS.map(unit => (<SelectItem key={`purchase-${unit}`} value={unit}>{unit}</SelectItem>))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="baseUnit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Base Unit (Smallest Sellable)</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select base unit..." /></SelectTrigger></FormControl>
                        <SelectContent>
                          {PRODUCT_UNITS.map(unit => (<SelectItem key={`base-${unit}`} value={unit}>{unit}</SelectItem>))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {showConversionFactorInput && (
                <FormField
                  control={form.control}
                  name="purchaseUnitConversionFactor"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Conversion Factor ({watchedBaseUnit}s per {watchedPurchaseUnit})</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="e.g., 12" step="1" {...field} onChange={e => field.onChange(parseInt(e.target.value, 10) || '')} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              {(watchedPurchaseUnit === "dozen" && watchedBaseUnit === "piece") && (
                <div className="text-sm text-muted-foreground p-2 border rounded-md bg-muted/50">
                  Automatic conversion: 1 dozen = 12 pieces. Factor is set to 12.
                </div>
              )}

              {canEditPurchasePrice ? (
                <FormField
                  control={form.control}
                  name="purchasePrice"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Purchase Price (Rs. per {watchedPurchaseUnit || 'Purchase Unit'})</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="e.g., 350.00" step="0.01" {...field} onChange={e => field.onChange(e.target.value)}/>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                 productDetails && (productDetails.purchasePrice === undefined || productDetails.purchasePrice <= 0) && (
                  <div className="space-y-1">
                    <FormLabel>Purchase Price</FormLabel>
                    <div className="p-3 border rounded-md bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 text-sm">
                      <div className="flex items-start gap-2">
                        <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
                        <span>Purchase price needs to be set by an owner.</span>
                      </div>
                    </div>
                  </div>
                )
              )}


              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="retailPricePerBaseUnit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Retail Price (Rs. per {watchedBaseUnit || 'Base Unit'}) (Optional)</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="e.g., 50.00" step="0.01" {...field} onChange={e => field.onChange(e.target.value)} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="wholesalePricePerBaseUnit" // Name remains for RHF, label is dynamic
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Wholesale Price (Rs. per {wholesalePriceUnitLabel})</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="e.g., 40.00" step="0.01" {...field} onChange={e => field.onChange(e.target.value)} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="initialStock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Current Stock (in {watchedBaseUnit || 'Base Units'})</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          placeholder="e.g., 100"
                          step="1"
                          {...field}
                          onChange={e => field.onChange(parseInt(e.target.value, 10) || '')}
                          disabled={!canEditStock && userRole === 'staff'}
                        />
                      </FormControl>
                      {!canEditStock && userRole === 'staff' && (
                        <p className="text-xs text-muted-foreground">Staff can update stock via "Add Stock" on product list page.</p>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                 <FormField
                  control={form.control}
                  name="reorderThreshold"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Reorder Threshold (in {watchedBaseUnit || 'Base Units'}) (Optional)</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="e.g., 24" step="1" {...field} onChange={e => field.onChange(parseInt(e.target.value, 10) || 0)} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" asChild disabled={isSubmitting}>
                  <Link href={backToProductsUrl}>Cancel</Link>
                </Button>
                <Button type="submit" disabled={isSubmitting || isLoadingProduct || isLoadingSession}>
                  {(isSubmitting || isLoadingProduct || isLoadingSession) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save Changes
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
        {productDetails && (
          <CardFooter className="pt-6 border-t mt-6">
            <div className="w-full space-y-2 text-sm text-muted-foreground">
              <h3 className="text-base font-medium text-foreground mb-2">Product History</h3>
              {(productDetails.createdByName || productDetails.createdByEmail) && (
                <div className="flex items-center gap-2 justify-between">
                  <div className="flex items-center gap-2">
                    <UserCircle className="h-4 w-4" />
                    <span>Created by: {productDetails.createdByName || productDetails.createdByEmail}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4" />
                    <span>{format(new Date(productDetails.createdAt), "PPp")}</span>
                  </div>
                </div>
              )}
              {(productDetails.lastStockUpdateByName || productDetails.lastStockUpdateByEmail) &&
                (productDetails.lastStockUpdateByEmail !== productDetails.createdByEmail || productDetails.lastStockUpdateByName !== productDetails.createdByName || productDetails.updatedAt !== productDetails.createdAt) && (
                <div className="flex items-center gap-2 justify-between">
                  <div className="flex items-center gap-2">
                    <UserCircle className="h-4 w-4" />
                    <span>Last stock updated by: {productDetails.lastStockUpdateByName || productDetails.lastStockUpdateByEmail}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4" />
                    <span>{format(new Date(productDetails.updatedAt), "PPp")}</span>
                  </div>
                </div>
              )}
            </div>
          </CardFooter>
        )}
      </Card>
    </div>
  );
}
