import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const ENTITY_TYPES = ["Product", "Category", "Supplier", "Purchase", "Sale", "User"];

function getActionBadgeColor(action: string) {
  switch (action) {
    case "CREATE":
      return "success";
    case "UPDATE":
      return "warning";
    case "DELETE":
      return "destructive";
    default:
      return "secondary";
  }
}

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await auth();

  if (!session || session.user?.role !== "ADMIN") {
    redirect("/login");
  }

  const params = await searchParams;
  const entity = typeof params.entity === "string" ? params.entity : undefined;
  const dateFrom = typeof params.dateFrom === "string" ? params.dateFrom : undefined;
  const dateTo = typeof params.dateTo === "string" ? params.dateTo : undefined;
  const page = parseInt(typeof params.page === "string" ? params.page : "1", 10);

  const where: Record<string, any> = {};

  if (entity) {
    where.entity = entity;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = new Date(dateFrom);
    }
    if (dateTo) {
      const endDate = new Date(dateTo);
      endDate.setHours(23, 59, 59, 999);
      where.createdAt.lte = endDate;
    }
  }

  const limit = 50;
  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        user: {
          select: { name: true, email: true },
        },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  const totalPages = Math.ceil(total / limit);

  function buildFilterUrl(updates: Record<string, string | undefined>) {
    const sp = new URLSearchParams();
    if (updates.entity) sp.set("entity", updates.entity);
    if (updates.dateFrom) sp.set("dateFrom", updates.dateFrom);
    if (updates.dateTo) sp.set("dateTo", updates.dateTo);
    if (updates.page) sp.set("page", updates.page);
    return `/audit-log?${sp.toString()}`;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Audit Log</h2>
        <p className="text-neutral-500">Track all system changes and actions</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <form method="GET" className="flex flex-wrap gap-4 items-end">
            <div className="space-y-1">
              <label className="text-sm font-medium">Entity Type</label>
              <select
                name="entity"
                defaultValue={entity || ""}
                className="border rounded-md px-3 py-2 text-sm bg-white"
              >
                <option value="">All Entities</option>
                {ENTITY_TYPES.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">From Date</label>
              <input
                type="date"
                name="dateFrom"
                defaultValue={dateFrom || ""}
                className="border rounded-md px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">To Date</label>
              <input
                type="date"
                name="dateTo"
                defaultValue={dateTo || ""}
                className="border rounded-md px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="bg-neutral-900 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-neutral-800"
            >
              Filter
            </button>
            <a
              href="/audit-log"
              className="border border-neutral-300 px-4 py-2 rounded-md text-sm font-medium hover:bg-neutral-50"
            >
              Clear
            </a>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Audit Entries ({total} total)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-medium">Timestamp</th>
                  <th className="text-left p-3 font-medium">User</th>
                  <th className="text-left p-3 font-medium">Action</th>
                  <th className="text-left p-3 font-medium">Entity</th>
                  <th className="text-left p-3 font-medium">Entity ID</th>
                  <th className="text-left p-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-b hover:bg-neutral-50">
                    <td className="p-3 text-neutral-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="p-3">
                      <div>
                        <div className="font-medium">{log.user?.name || "Unknown"}</div>
                        <div className="text-xs text-neutral-500">{log.user?.email}</div>
                      </div>
                    </td>
                    <td className="p-3">
                      <Badge variant={getActionBadgeColor(log.action) as any}>
                        {log.action}
                      </Badge>
                    </td>
                    <td className="p-3">
                      <Badge variant="outline">{log.entity}</Badge>
                    </td>
                    <td className="p-3 text-xs text-neutral-500 font-mono">
                      {log.entityId || "—"}
                    </td>
                    <td className="p-3 max-w-xs">
                      {log.oldValue && (
                        <div className="text-xs">
                          <span className="font-medium text-red-600">Old:</span>{" "}
                          <span className="text-neutral-600 break-words">
                            {JSON.stringify(log.oldValue).slice(0, 100)}
                          </span>
                        </div>
                      )}
                      {log.newValue && (
                        <div className="text-xs">
                          <span className="font-medium text-green-600">New:</span>{" "}
                          <span className="text-neutral-600 break-words">
                            {JSON.stringify(log.newValue).slice(0, 100)}
                          </span>
                        </div>
                      )}
                      {!log.oldValue && !log.newValue && (
                        <span className="text-xs text-neutral-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-neutral-500">
                      No audit log entries found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-6 pt-4 border-t">
              <p className="text-sm text-neutral-500">
                Page {page} of {totalPages}
              </p>
              <div className="flex gap-2">
                {page > 1 && (
                  <a
                    href={buildFilterUrl({ entity, dateFrom, dateTo, page: String(page - 1) })}
                    className="border border-neutral-300 px-3 py-1 rounded text-sm hover:bg-neutral-50"
                  >
                    Previous
                  </a>
                )}
                {page < totalPages && (
                  <a
                    href={buildFilterUrl({ entity, dateFrom, dateTo, page: String(page + 1) })}
                    className="border border-neutral-300 px-3 py-1 rounded text-sm hover:bg-neutral-50"
                  >
                    Next
                  </a>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
