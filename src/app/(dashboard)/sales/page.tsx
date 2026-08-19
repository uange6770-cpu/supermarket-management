"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";

interface SaleItem {
  id: string;
  quantity: number;
  unitPrice: { toString(): string };
  total: { toString(): string };
  product: { id: string; name: string };
}

interface Sale {
  id: string;
  subtotal: { toString(): string };
  discount: { toString(): string };
  tax: { toString(): string };
  total: { toString(): string };
  paymentMethod: string;
  paymentStatus: string;
  notes: string | null;
  createdAt: string;
  user: { id: string; name: string };
  items: SaleItem[];
}

type DateFilter = "today" | "week" | "month" | "custom";

export default function SalesPage() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState<DateFilter>("today");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const getDateRange = useCallback((filter: DateFilter) => {
    const now = new Date();
    const start = new Date();

    switch (filter) {
      case "today":
        start.setHours(0, 0, 0, 0);
        break;
      case "week":
        start.setDate(now.getDate() - now.getDay());
        start.setHours(0, 0, 0, 0);
        break;
      case "month":
        start.setDate(1);
        start.setHours(0, 0, 0, 0);
        break;
      default:
        return { dateFrom: undefined, dateTo: undefined };
    }

    return {
      dateFrom: start.toISOString(),
      dateTo: now.toISOString(),
    };
  }, []);

  const fetchSales = useCallback(async () => {
    setLoading(true);
    try {
      let params: Record<string, string> = {};

      if (dateFilter === "custom" && dateFrom && dateTo) {
        params.dateFrom = dateFrom;
        params.dateTo = dateTo;
      } else {
        const range = getDateRange(dateFilter);
        if (range.dateFrom) params.dateFrom = range.dateFrom;
        if (range.dateTo) params.dateTo = range.dateTo;
      }

      const query = new URLSearchParams(params).toString();
      const res = await fetch(`/api/sales?${query}`);
      if (res.ok) {
        const data = await res.json();
        setSales(data);
      }
    } catch {
      console.error("Failed to fetch sales");
    } finally {
      setLoading(false);
    }
  }, [dateFilter, dateFrom, dateTo, getDateRange]);

  useEffect(() => {
    fetchSales();
  }, [fetchSales]);

  const totalRevenue = sales.reduce(
    (sum, sale) => sum + parseFloat(sale.total.toString()),
    0
  );

  const getPaymentMethodBadge = (method: string) => {
    const styles: Record<string, string> = {
      CASH: "bg-green-100 text-green-700",
      CARD: "bg-blue-100 text-blue-700",
      MOBILE_MONEY: "bg-purple-100 text-purple-700",
      OTHER: "bg-neutral-100 text-neutral-700",
    };
    const labels: Record<string, string> = {
      CASH: "Cash",
      CARD: "Card",
      MOBILE_MONEY: "Mobile Money",
      OTHER: "Other",
    };
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${styles[method] || styles.OTHER}`}>
        {labels[method] || method}
      </span>
    );
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "success" | "warning" | "destructive" | "secondary"> = {
      PAID: "success",
      PENDING: "warning",
      PARTIAL: "warning",
      CANCELLED: "destructive",
    };
    return (
      <Badge variant={variants[status] || "secondary"}>
        {status}
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Sales</h2>
        <p className="text-neutral-500">View and manage sales transactions</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Sales</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{sales.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {formatCurrency(totalRevenue)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Average Sale</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(sales.length > 0 ? totalRevenue / sales.length : 0)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle>Sales History</CardTitle>
            <div className="flex items-center gap-2">
              {(["today", "week", "month", "custom"] as DateFilter[]).map(
                (filter) => (
                  <button
                    key={filter}
                    onClick={() => setDateFilter(filter)}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                      dateFilter === filter
                        ? "bg-neutral-900 text-white"
                        : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                    }`}
                  >
                    {filter === "today"
                      ? "Today"
                      : filter === "week"
                      ? "This Week"
                      : filter === "month"
                      ? "This Month"
                      : "Custom"}
                  </button>
                )
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {dateFilter === "custom" && (
            <div className="flex items-center gap-4 mb-4 p-3 bg-neutral-50 rounded-lg">
              <div>
                <label className="text-sm font-medium text-neutral-700">From</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="ml-2 h-9 rounded-md border border-neutral-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-neutral-700">To</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="ml-2 h-9 rounded-md border border-neutral-200 px-3 text-sm"
                />
              </div>
              <Button size="sm" onClick={fetchSales}>
                Apply
              </Button>
            </div>
          )}

          {loading ? (
            <div className="text-center py-8 text-neutral-500">Loading sales...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-3 font-medium">Sale ID</th>
                    <th className="text-left p-3 font-medium">Date</th>
                    <th className="text-left p-3 font-medium">Cashier</th>
                    <th className="text-left p-3 font-medium">Items</th>
                    <th className="text-left p-3 font-medium">Total</th>
                    <th className="text-left p-3 font-medium">Payment</th>
                    <th className="text-left p-3 font-medium">Status</th>
                    <th className="text-left p-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((sale) => (
                    <tr key={sale.id} className="border-b hover:bg-neutral-50">
                      <td className="p-3 font-mono text-xs text-neutral-600">
                        #{sale.id.slice(-8).toUpperCase()}
                      </td>
                      <td className="p-3 text-neutral-600">
                        {formatDate(sale.createdAt)}
                      </td>
                      <td className="p-3">{sale.user.name}</td>
                      <td className="p-3">{sale.items.length}</td>
                      <td className="p-3 font-medium">
                        {formatCurrency(parseFloat(sale.total.toString()))}
                      </td>
                      <td className="p-3">
                        {getPaymentMethodBadge(sale.paymentMethod)}
                      </td>
                      <td className="p-3">
                        {getStatusBadge(sale.paymentStatus)}
                      </td>
                      <td className="p-3">
                        <Link href={`/sales/${sale.id}`}>
                          <Button variant="ghost" size="sm">
                            View
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {sales.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="p-8 text-center text-neutral-500"
                      >
                        No sales found for this period
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
