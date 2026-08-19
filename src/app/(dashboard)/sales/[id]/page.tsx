"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";

interface SaleData {
  id: string;
  subtotal: { toString(): string };
  discount: { toString(): string };
  tax: { toString(): string };
  total: { toString(): string };
  paymentMethod: string;
  paymentStatus: string;
  notes: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string };
  items: {
    id: string;
    quantity: number;
    unitPrice: { toString(): string };
    total: { toString(): string };
    product: { id: string; name: string; barcode: string | null; sku: string | null };
  }[];
}

export default function SaleDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [sale, setSale] = useState<SaleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchSale = async () => {
      try {
        const res = await fetch(`/api/sales/${params.id}`);
        if (!res.ok) {
          if (res.status === 404) {
            setError("Sale not found");
          } else {
            setError("Failed to load sale");
          }
          return;
        }
        const data = await res.json();
        setSale(data);
      } catch {
        setError("Network error");
      } finally {
        setLoading(false);
      }
    };

    fetchSale();
  }, [params.id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <p className="text-neutral-500">Loading sale details...</p>
      </div>
    );
  }

  if (error || !sale) {
    return (
      <div className="space-y-4">
        <p className="text-red-600">{error || "Sale not found"}</p>
        <Button variant="outline" onClick={() => router.back()}>
          Go Back
        </Button>
      </div>
    );
  }

  const getPaymentMethodLabel = (method: string) => {
    const labels: Record<string, string> = {
      CASH: "Cash",
      CARD: "Card",
      MOBILE_MONEY: "Mobile Money",
      OTHER: "Other",
    };
    return labels[method] || method;
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">
            Sale #{sale.id.slice(-8).toUpperCase()}
          </h2>
          <p className="text-neutral-500">{formatDate(sale.createdAt)}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            Print Receipt
          </Button>
          <Link href="/sales">
            <Button variant="outline">Back to Sales</Button>
          </Link>
        </div>
      </div>

      {/* Sale Info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-neutral-500">
              Cashier
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-medium">{sale.user.name}</div>
            <div className="text-sm text-neutral-500">{sale.user.email}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-neutral-500">
              Payment Method
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-medium">{getPaymentMethodLabel(sale.paymentMethod)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-neutral-500">
              Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Badge
              variant={
                sale.paymentStatus === "PAID"
                  ? "success"
                  : sale.paymentStatus === "CANCELLED"
                  ? "destructive"
                  : "warning"
              }
            >
              {sale.paymentStatus}
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Sale Items */}
      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-medium">Product</th>
                  <th className="text-left p-3 font-medium">Barcode/SKU</th>
                  <th className="text-right p-3 font-medium">Price</th>
                  <th className="text-right p-3 font-medium">Qty</th>
                  <th className="text-right p-3 font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {sale.items.map((item) => (
                  <tr key={item.id} className="border-b">
                    <td className="p-3 font-medium">{item.product.name}</td>
                    <td className="p-3 text-neutral-500 font-mono text-xs">
                      {item.product.barcode || item.product.sku || "—"}
                    </td>
                    <td className="p-3 text-right">
                      {formatCurrency(parseFloat(item.unitPrice.toString()))}
                    </td>
                    <td className="p-3 text-right">{item.quantity}</td>
                    <td className="p-3 text-right font-medium">
                      {formatCurrency(parseFloat(item.total.toString()))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="mt-4 border-t pt-4 max-w-xs ml-auto space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-neutral-600">Subtotal</span>
              <span>{formatCurrency(parseFloat(sale.subtotal.toString()))}</span>
            </div>
            {parseFloat(sale.discount.toString()) > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-neutral-600">Discount</span>
                <span className="text-red-600">
                  -{formatCurrency(parseFloat(sale.discount.toString()))}
                </span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-neutral-600">Tax (15%)</span>
              <span>{formatCurrency(parseFloat(sale.tax.toString()))}</span>
            </div>
            <div className="flex justify-between text-lg font-bold border-t pt-2">
              <span>Total</span>
              <span>{formatCurrency(parseFloat(sale.total.toString()))}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Notes */}
      {sale.notes && (
        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-neutral-600">{sale.notes}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
