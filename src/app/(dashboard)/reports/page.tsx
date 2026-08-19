import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";

const reports = [
  {
    title: "Sales Report",
    description: "View sales data, payment methods, and daily breakdowns",
    href: "/reports/sales",
    icon: "&#x1F4C8;",
  },
  {
    title: "Purchases Report",
    description: "Track purchase orders, suppliers, and costs",
    href: "/reports/purchases",
    icon: "&#x1F6D2;",
  },
  {
    title: "Inventory Report",
    description: "View stock levels, values, and low stock items",
    href: "/reports/inventory",
    icon: "&#x1F4E6;",
  },
  {
    title: "Profit Report",
    description: "Analyze profit margins by product and category",
    href: "/reports/profit",
    icon: "&#x1F4B0;",
  },
  {
    title: "Stock Movements",
    description: "Track all stock changes, adjustments, and transfers",
    href: "/reports/stock-movements",
    icon: "&#x1F4CA;",
  },
];

export default async function ReportsPage() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Reports</h2>
        <p className="text-neutral-500">Analyze your business data</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {reports.map((report) => (
          <Link key={report.href} href={report.href}>
            <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <span className="text-3xl" dangerouslySetInnerHTML={{ __html: report.icon }} />
                  <CardTitle className="text-lg">{report.title}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-neutral-500">{report.description}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
