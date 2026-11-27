import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Table2 } from "lucide-react";
import { apiGet, type SheetInfo, type TablePayload, type WorkbookMetadata } from "../api/client";
import { DataTable } from "./DataTable";
import { SelectInput } from "./ControlCard";

interface SheetPickerProps {
  workbook: WorkbookMetadata;
  sheetName: string;
  onSheetChange: (name: string) => void;
  showPreviewToggle?: boolean;
  defaultOpenPreview?: boolean;
}

export function getDefaultSheet(workbook: WorkbookMetadata, preferredName: string, fallbackIndex = 0): SheetInfo | undefined {
  const exact = workbook.sheets.find((s) => s.name.toLowerCase() === preferredName.toLowerCase());
  if (exact) return exact;
  return workbook.sheets[Math.min(fallbackIndex, Math.max(0, workbook.sheets.length - 1))];
}

export function SheetPicker({
  workbook,
  sheetName,
  onSheetChange,
  showPreviewToggle = true,
  defaultOpenPreview = false,
}: SheetPickerProps) {
  const [open, setOpen] = useState(defaultOpenPreview);
  const [preview, setPreview] = useState<TablePayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !sheetName) return;
    let cancelled = false;
    setLoading(true);
    apiGet<{ table: TablePayload }>(
      `/api/workbooks/${encodeURIComponent(workbook.workbook_id)}/sheets/${encodeURIComponent(sheetName)}`
    )
      .then((res) => {
        if (!cancelled) setPreview(res.table);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, workbook.workbook_id, sheetName]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1">
          <SelectInput
            label="Excel Sheet"
            value={sheetName}
            options={workbook.sheets.map((s) => s.name)}
            onChange={onSheetChange}
          />
        </div>
        {showPreviewToggle && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Table2 className="h-3.5 w-3.5 text-slate-500" />
            {open ? "Hide Data" : "Preview Data"}
            {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {open && (
        <div>
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500">
              Loading sheet preview...
            </div>
          ) : (
            <DataTable table={preview} title={`Sheet: ${sheetName}`} maxHeightClass="max-h-60" />
          )}
        </div>
      )}
    </div>
  );
}
