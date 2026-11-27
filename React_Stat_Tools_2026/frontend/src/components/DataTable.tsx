import { formatNumber, type TablePayload } from "../api/client";

interface DataTableProps {
  table: TablePayload | null | undefined;
  title?: string;
  maxHeightClass?: string;
  digits?: number;
}

export function DataTable({
  table,
  title,
  maxHeightClass = "max-h-72",
  digits = 4,
}: DataTableProps) {
  if (!table || table.columns.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      {title && (
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
          <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
          <span className="text-xs text-slate-500">
            {table.truncated
              ? `Showing ${table.rows.length} of ${table.total_rows} rows`
              : `${table.total_rows} ${table.total_rows === 1 ? "row" : "rows"}`}
          </span>
        </div>
      )}
      <div className={`overflow-auto ${maxHeightClass}`}>
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600">
            <tr>
              {table.columns.map((col) => (
                <th
                  key={col}
                  className="whitespace-nowrap px-3.5 py-2.5 font-semibold tracking-wide"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {table.rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-blue-50/40">
                {table.columns.map((col, cIdx) => {
                  const val = row[col];
                  const isNumeric = typeof val === "number";
                  return (
                    <td
                      key={col}
                      className={`whitespace-nowrap px-3.5 py-2 ${
                        cIdx === 0 && !isNumeric
                          ? "font-medium text-slate-800"
                          : isNumeric
                          ? "font-mono text-slate-700"
                          : "text-slate-600"
                      }`}
                    >
                      {formatNumber(val, digits)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
