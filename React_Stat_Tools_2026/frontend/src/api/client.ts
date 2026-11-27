export interface SheetInfo {
  name: string;
  rows: number;
  columns: string[];
  numeric_columns: string[];
  categorical_columns: string[];
  unique_values: Record<string, (string | number | boolean | null)[]>;
}

export interface WorkbookMetadata {
  workbook_id: string;
  filename: string;
  sheets: SheetInfo[];
}

export interface TablePayload {
  columns: string[];
  rows: Record<string, string | number | boolean | null>[];
  total_rows: number;
  truncated: boolean;
}

export interface PlotlyFigure {
  data: Record<string, unknown>[];
  layout?: Record<string, unknown>;
}

export type TailType = "Left Tail" | "Two Tails" | "Right Tail";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) {
        msg = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(path);
  return parseResponse<T>(res);
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseResponse<T>(res);
}

export async function uploadExcelFile(file: File): Promise<WorkbookMetadata> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/workbooks/upload", {
    method: "POST",
    body: form,
  });
  return parseResponse<WorkbookMetadata>(res);
}

export function formatNumber(val: unknown, digits = 4): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "—";
    if (Number.isInteger(val)) return val.toLocaleString();
    if (Math.abs(val) > 0 && Math.abs(val) < 0.0001) return val.toExponential(3);
    return val.toFixed(digits).replace(/\.?0+$/, "");
  }
  return String(val);
}
