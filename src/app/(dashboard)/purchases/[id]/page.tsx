"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";

interface PurchaseItem {
  id: string;
  quantity: number;
  unitCost: { toString(): string };
  totalCost: { toString(): string };
  product: { id: string; name: string; sku: string | null };
}

interface Purchase {
  id: string;
  invoiceNo: string;
  totalCost: { toString(): string };
  paymentStatus: string;
  status: string;
  notes: string | null;
  createdAt: string;
  supplier: { id: string; name: string } | null;
  items: PurchaseItem[];
}

const paymentStatusVariant: Record<string, "default" | "success" | "warning" | "destructive"> = {
  PAID: "success",
  PARTIAL: "warning",
  PENDING: "default",
  CANCELLED: "destructive",
};

const purchaseStatusVariant: Record<string, "default" | "success" | "warning" | "destructive"> = {
  RECEIVED: "success",
  ORDERED: "warning",
  DRAFT: "default",
  CANCELLED: "destructive",
};

export default function PurchaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [loading, setLoading] = useState(true);
  const [receiving, setReceiving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchPurchase() {
      try {
        const res = await fetch(`/api/purchases/${id}`);
        if (!res.ok) throw new Error("Failed to fetch purchase");
        const data = await res.json();
        setPurchase(data);
      } catch {
        setError("Failed to load purchase");
      } finally {
        setLoading(false);
      }
    }
    fetchPurchase();
  }, [id]);

  async function handleReceive() {
    if (!confirm("Confirm receiving this stock? This will update product quantities.")) {
      return;
    }

    setReceiving(true);
    setError("");

    try {
      const res = await fetch(`/api/purchases/${id}/receive`, {
        method: "POST",
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to receive stock");
      }

      const updated = await res.json();
      setPurchase(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setReceiving(false);
    }
  }

  if (loading) {
    return <div className="text-center py-8 text-neutral-500">Loading...</div>;
  }

  if (!purchase) {
    return <div className="text-center py-8 text-red-500">{error || "Purchase not found"}</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">
            Purchase {purchase.invoiceNo}
          </h2>
          <p className="text-neutral-500">
            Created {formatDate(purchase.createdAt)}
          </p>
        </div>
        <div className="flex gap-2">
          {purchase.status === "ORDERED" && (
            <Button onClick={handleReceive} disabled={receiving}>
              {receiving ? "Receiving..." : "Receive Stock"}
            </Button>
          )}
          <Button variant="outline" onClick={() => router.back()}>
            Back
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 text-sm text-red-600 bg-red-50 rounded-md">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Purchase Details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-neutral-500">Invoice #</span>
              <p className="font-medium font-mono">{purchase.invoiceNo}</p>
            </div>
            <div>
              <span className="text-neutral-500">Supplier</span>
              <p className="font-medium">{purchase.supplier?.name || "—"}</p>
            </div>
            <div>
              <span className="text-neutral-500">Payment Status</span>
              <div className="mt-1">
                <Badge variant={paymentStatusVariant[purchase.paymentStatus]}>
                  {purchase.paymentStatus}
                </Badge>
              </div>
            </div>
            <div>
              <span className="text-neutral-500">Purchase Status</span>
              <div className="mt-1">
                <Badge variant={purchaseStatusVariant[purchase.status]}>
                  {purchase.status}
                </Badge>
              </div>
            </div>
            {purchase.notes && (
              <div className="col-span-2">
                <span className="text-neutral-500">Notes</span>
                <p className="font-medium">{purchase.notes}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Line Items</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-medium">Product</th>
                  <th className="text-left p-3 font-medium">SKU</th>
                  <th className="text-right p-3 font-medium">Qty</th>
                  <th className="text-right p-3 font-medium">Unit Cost</th>
                  <th className="text-right p-3 font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {purchase.items.map((item) => (
                  <tr key={item.id} className="border-b hover:bg-neutral-50">
                    <td className="p-3 font-medium">{item.product.name}</td>
                    <td className="p-3 text-neutral-500 font-mono text-xs">
                      {item.product.sku || "—"}
                    </td>
                    <td className="p-3 text-right">{item.quantity}</td>
                    <td className="p-3 text-right">
                      {formatCurrency(Number(item.unitCost))}
                    </td>
                    <td className="p-3 text-right font-medium">
                      {formatCurrency(Number(item.totalCost))}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2">
                  <td colSpan={4} className="p-3 text-right font-bold">
                    Grand Total:
                  </td>
                  <td className="p-3 text-right font-bold text-lg">
                    {formatCurrency(Number(purchase.totalCost))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
