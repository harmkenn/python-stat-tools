import { useEffect, useState } from "react";
import {
  apiPost,
  formatNumber,
  type PlotlyFigure,
  type TablePayload,
  type WorkbookMetadata,
} from "../api/client";
import {
  ErrorBanner,
  FieldLabel,
  SectionCard,
  SegmentedTabs,
  SelectInput,
} from "../components/ControlCard";
import { DataTable } from "../components/DataTable";
import { PlotlyChart } from "../components/PlotlyChart";
import { getDefaultSheet, SheetPicker } from "../components/SheetPicker";

type ChartType = "Histogram" | "Boxplot & Dotplot" | "QQplot" | "Scatterplot";

interface QuantResponse {
  figure: PlotlyFigure;
  shapiro_stat: number | null;
  shapiro_p: number | null;
  summary_table: TablePayload;
  grouped_summary_table: TablePayload | null;
  data_table: TablePayload;
}

export function QuantitativeTool({ workbook }: { workbook: WorkbookMetadata }) {
  const defaultSheet = getDefaultSheet(workbook, "Bivariate", 0);
  const [sheetName, setSheetName] = useState(defaultSheet?.name ?? "");
  const [chartType, setChartType] = useState<ChartType>("Histogram");
  const [xCol, setXCol] = useState("");
  const [yCol, setYCol] = useState("");
  const [colorCol, setColorCol] = useState("");
  const [category, setCategory] = useState("");
  const [bins, setBins] = useState(7);

  const [result, setResult] = useState<QuantResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const sheetInfo = workbook.sheets.find((s) => s.name === sheetName) ?? workbook.sheets[0];

  useEffect(() => {
    const def = getDefaultSheet(workbook, "Bivariate", 0);
    if (def) setSheetName(def.name);
  }, [workbook.workbook_id]);

  useEffect(() => {
    if (!sheetInfo) return;
    const nums = sheetInfo.numeric_columns;
    setXCol((prev) => (nums.includes(prev) ? prev : nums[0] ?? ""));
    setYCol((prev) => (nums.includes(prev) ? prev : nums[1] ?? nums[0] ?? ""));
    setColorCol((prev) => (sheetInfo.categorical_columns.includes(prev) ? prev : ""));
  }, [sheetInfo?.name, workbook.workbook_id]);

  const categories = colorCol && sheetInfo ? (sheetInfo.unique_values[colorCol] ?? []).map(String) : [];

  useEffect(() => {
    if (!colorCol) {
      setCategory("");
    } else if (categories.length > 0 && !categories.includes(category)) {
      setCategory(categories[0]);
    }
  }, [colorCol, sheetInfo?.name]);

  useEffect(() => {
    if (!sheetName || !xCol) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiPost<QuantResponse>("/api/quant/analyze", {
      workbook_id: workbook.workbook_id,
      sheet_name: sheetName,
      chart_type: chartType,
      x_col: xCol,
      y_col: yCol || xCol,
      color_col: colorCol || null,
      category: colorCol && category ? category : null,
      bins,
    })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [workbook.workbook_id, sheetName, chartType, xCol, yCol, colorCol, category, bins]);

  return (
    <div className="space-y-5">
      <SectionCard
        title="Chart & Data Controls"
        right={
          <SegmentedTabs
            options={["Histogram", "Boxplot & Dotplot", "QQplot", "Scatterplot"] as const}
            value={chartType}
            onChange={setChartType}
          />
        }
      >
        <div className="space-y-4">
          <SheetPicker workbook={workbook} sheetName={sheetName} onSheetChange={setSheetName} />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {chartType !== "QQplot" && (
              <SelectInput
                label="X-Axis"
                value={xCol}
                options={sheetInfo?.numeric_columns ?? []}
                onChange={setXCol}
              />
            )}

            {(chartType === "Scatterplot" || chartType === "QQplot") && (
              <SelectInput
                label="Y-Axis"
                value={yCol}
                options={sheetInfo?.numeric_columns ?? []}
                onChange={setYCol}
              />
            )}

            <SelectInput
              label="Group / Color"
              value={colorCol}
              options={sheetInfo?.categorical_columns ?? []}
              onChange={setColorCol}
              allowNone
            />

            {chartType === "QQplot" && colorCol && (
              <SelectInput
                label="Category"
                value={category}
                options={categories}
                onChange={setCategory}
              />
            )}

            {chartType === "Histogram" && (
              <FieldLabel label={`Bins (${bins})`}>
                <input
                  type="range"
                  min={1}
                  max={30}
                  value={bins}
                  onChange={(e) => setBins(Number(e.target.value))}
                  className="mt-2 w-full accent-blue-600"
                />
              </FieldLabel>
            )}
          </div>
        </div>
      </SectionCard>

      <ErrorBanner message={error} />

      <div className={loading ? "opacity-60 transition" : ""}>
        <PlotlyChart figure={result?.figure} />
      </div>

      {chartType === "QQplot" && result?.shapiro_p !== null && result?.shapiro_p !== undefined && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm text-blue-900">
          <span className="font-semibold">Shapiro-Wilk Normality Test:</span> W ={" "}
          <span className="font-mono">{formatNumber(result.shapiro_stat, 4)}</span>, p-Value ={" "}
          <span className="font-mono font-semibold">{formatNumber(result.shapiro_p, 5)}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5">
        <DataTable table={result?.summary_table} title="Descriptive Statistics" />
        {result?.grouped_summary_table && (
          <DataTable
            table={result.grouped_summary_table}
            title={`Grouped Descriptive Statistics (by ${colorCol})`}
          />
        )}
      </div>
    </div>
  );
}
