
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { getSalesAction } from "./actions";
import { getSession } from "@/app/login/actions";
import { getInvoiceSettingsAction } from "../admin/actions";
import { SalesListClientContent } from "./sales-list-client-content";
import { PrintLastBillButton } from "../dashboard/print-last-bill-button";
import type { Sale } from "@/lib/types";


export default async function SalesPage() {
  const [sales, session, invoiceSettings] = await Promise.all([
    getSalesAction(),
    getSession(),
    getInvoiceSettingsAction(),
  ]);

  let lastSale: Sale | null = null;
  if (sales.length > 0) {
    lastSale = sales.reduce((latest, current) => {
      const latestTime = new Date(latest.createdAt || latest.saleDate).getTime() || 0;
      const currentTime = new Date(current.createdAt || current.saleDate).getTime() || 0;
      return currentTime > latestTime ? current : latest;
    }, sales[0]);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Sales Records</h1>
          <p className="text-sm text-muted-foreground">View and manage all recorded wholesale sales transactions.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PrintLastBillButton lastSale={lastSale} settings={invoiceSettings} />
          <Button variant="outline" size="sm" asChild className="h-8 text-xs">
            <Link href="/sales/returns">
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Returns & Credit Notes
            </Link>
          </Button>
          <Button size="sm" asChild className="h-8 text-xs font-semibold">
            <Link href="/sales/new">
              <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
              Record New Sale
            </Link>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Sales</CardTitle>
          <CardDescription>View and manage all recorded sales transactions.</CardDescription>
        </CardHeader>
        <CardContent>
          <SalesListClientContent sales={sales} initialRole={session?.role} />
        </CardContent>
      </Card>
    </div>
  );
}
