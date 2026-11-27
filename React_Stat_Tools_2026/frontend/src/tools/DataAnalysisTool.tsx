import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import {
  apiPost,
  type PlotlyFigure,
  type TablePayload,
  type WorkbookMetadata,
} from "../api/client";
import {
  ErrorBanner,
  FieldLabel,
  SectionCard,
  SelectInput,
} from "../components/ControlCard";
import { DataTable } from "../components/DataTable";
import { PlotlyChart } from "../components/PlotlyChart";
import { getDefaultSheet, SheetPicker } from "../components/SheetPicker";

interface DataAnalysisResp {
  chart_type_used: string;
  quantitative_columns: string[];
  categorical_columns: string[];
  filtered_row_count: number;
  figure: PlotlyFigure;
  preview_table: TablePayload;
}

export function DataAnalysisTool({
  workbook,
  onUploadFile,
}: {
  workbook: WorkbookMetadata;
  onUploadFile: (file: File | null) => Promise<void>;
}) {
  const [sheetName, setSheetName] = useState(() => getDefaultSheet(workbook, "Bivariate", 0)?.name ?? "");
  const [xCol, setXCol] = useState("");
  const [yCol, setYCol] = useState("");
  const [colorCol, setColorCol] = useState("");
  const [filterCol, setFilterCol] = useState("");
  const [selectedFilterVals, setSelectedFilterVals] = useState<string[]>([]);

  const [resp, setResp] = useState<DataAnalysisResp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const def = getDefaultSheet(workbook, "Bivariate", 0);
    if (def) setSheetName(def.name);
  }, [workbook.workbook_id]);

  const sheetInfo = workbook.sheets.find((s) => s.name === sheetName) ?? workbook.sheets[0];
  const allCols = sheetInfo?.columns ?? [];

  useEffect(() => {
    if (!sheetInfo) return;
    setXCol((prev) => (allCols.includes(prev) ? prev : allCols[0] ?? ""));
    setYCol((prev) => (allCols.includes(prev) ? prev : allCols[1] ?? allCols[0] ?? ""));
    setColorCol((prev) => (allCols.includes(prev) ? prev : ""));
    setFilterCol((prev) => (allCols.includes(prev) ? prev : ""));
  }, [sheetInfo?.name, workbook.workbook_id]);

  const availableFilterVals =
    filterCol && sheetInfo ? (sheetInfo.unique_values[filterCol] ?? []).map(String) : [];

  useEffect(() => {
    if (!filterCol) {
      setSelectedFilterVals([]);
    } else {
      setSelectedFilterVals(availableFilterVals);
    }
  }, [filterCol, sheetInfo?.name]);

  useEffect(() => {
    if (!sheetName || !xCol || !yCol) return;
    let cancelled = false;
    setError(null);
    apiPost<DataAnalysisResp>("/api/data-analysis/plot", {
      workbook_id: workbook.workbook_id,
      sheet_name: sheetName,
      x_col: xCol,
      y_col: yCol,
      color_col: colorCol || null,
      filter_col: filterCol || null,
      filter_values: filterCol ? selectedFilterVals : null,
    })
      .then((res) => {
        if (!cancelled) setResp(res);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [workbook.workbook_id, sheetName, xCol, yCol, colorCol, filterCol, selectedFilterVals]);

  const toggleFilterVal = (val: string) => {
    setSelectedFilterVals((prev) =>
      prev.includes(val) ? prev.filter((v) => v !== val) : [...prev, val]
    );
  };

  return (
    <div className="space-y-5">
      <SectionCard
        title="Excel Data Visualizer"
        subtitle="Automatically chooses Scatter, Boxplot, Horizontal Boxplot, or Contingency Heatmap based on variable types"
        right={
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(e) => void onUploadFile(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Different Excel
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <SheetPicker
            workbook={workbook}
            sheetName={sheetName}
            onSheetChange={setSheetName}
            showPreviewToggle={false}
          />

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-700">
              <strong>Quantitative:</strong> {sheetInfo?.numeric_columns.join(", ") || "None"}
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
              <strong>Categorical:</strong> {sheetInfo?.categorical_columns.join(", ") || "None"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SelectInput label="X-Axis" value={xCol} options={allCols} onChange={setXCol} />
            <SelectInput label="Y-Axis" value={yCol} options={allCols} onChange={setYCol} />
            <SelectInput label="Color (Optional)" value={colorCol} options={allCols} onChange={setColorCol} allowNone />
            <SelectInput label="Filter Column (Optional)" value={filterCol} options={allCols} onChange={setFilterCol} allowNone />
          </div>

          {filterCol && availableFilterVals.length > 0 && (
            <FieldLabel label={`Include values from ${filterCol}`}>
              <div className="mt-1 flex flex-wrap gap-2">
                {availableFilterVals.map((val) => {
                  const checked = selectedFilterVals.includes(val);
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => toggleFilterVal(val)}
                      className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition ${
                        checked
                          ? "border-blue-300 bg-blue-50 text-blue-700"
                          : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </FieldLabel>
          )}
        </div>
      </SectionCard>

      <ErrorBanner message={error} />

      {resp && (
        <>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
            <span>
              Auto-selected visualization:{" "}
              <strong className="text-slate-900">{resp.chart_type_used}</strong>
            </span>
            <span>{resp.filtered_row_count} rows plotted</span>
          </div>
          <PlotlyChart figure={resp.figure} />
          <DataTable table={resp.preview_table} title="Filtered Data Preview" />
        </>
      )}
    </div>
  );
}
