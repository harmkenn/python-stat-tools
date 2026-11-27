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
  NumberInput,
  SectionCard,
  SegmentedTabs,
  SelectInput,
} from "../components/ControlCard";
import { DataTable } from "../components/DataTable";
import { MetricGrid } from "../components/MetricGrid";
import { PlotlyChart } from "../components/PlotlyChart";
import { getDefaultSheet, SheetPicker } from "../components/SheetPicker";

interface RegressionResp {
  label: string;
  describe_table: TablePayload;
  metrics: Record<string, string | number>;
  scatter_figure: PlotlyFigure;
  residual_qq_figure: PlotlyFigure;
  shapiro_stat: number | null;
  shapiro_p: number | null;
  prediction: {
    given_x: number;
    predicted_y: number;
    confidence_level_percent: number;
    slope_ci: [number, number];
    prediction_interval: [number, number];
    mean_confidence_interval: [number, number];
  };
}

export function LinearRegressionTool({ workbook }: { workbook: WorkbookMetadata }) {
  const [sheetName, setSheetName] = useState(() => getDefaultSheet(workbook, "Bivariate", 0)?.name ?? "");
  const [xCol, setXCol] = useState("");
  const [yCol, setYCol] = useState("");
  const [catCol, setCatCol] = useState("");
  const [category, setCategory] = useState("");
  const [givenX, setGivenX] = useState(0);
  const [alpha, setAlpha] = useState(0.05);
  const [graphTab, setGraphTab] = useState<"Scatter Plot" | "Residual QQ-Plot">("Scatter Plot");

  const [resp, setResp] = useState<RegressionResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const def = getDefaultSheet(workbook, "Bivariate", 0);
    if (def) setSheetName(def.name);
  }, [workbook.workbook_id]);

  const sheetInfo = workbook.sheets.find((s) => s.name === sheetName) ?? workbook.sheets[0];

  useEffect(() => {
    if (!sheetInfo) return;
    const nums = sheetInfo.numeric_columns;
    setXCol((prev) => (nums.includes(prev) ? prev : nums[0] ?? ""));
    setYCol((prev) => (nums.includes(prev) ? prev : nums[1] ?? nums[0] ?? ""));
    setCatCol((prev) => (sheetInfo.categorical_columns.includes(prev) ? prev : ""));
  }, [sheetInfo?.name, workbook.workbook_id]);

  const categories = catCol && sheetInfo ? (sheetInfo.unique_values[catCol] ?? []).map(String) : [];

  useEffect(() => {
    if (!catCol) setCategory("");
    else if (categories.length > 0 && !categories.includes(category)) setCategory(categories[0]);
  }, [catCol, sheetInfo?.name]);

  useEffect(() => {
    if (!sheetName || !xCol || !yCol) return;
    let cancelled = false;
    setError(null);
    apiPost<RegressionResp>("/api/regression/analyze", {
      workbook_id: workbook.workbook_id,
      sheet_name: sheetName,
      x_col: xCol,
      y_col: yCol,
      cat_col: catCol || null,
      category: catCol && category ? category : null,
      given_x: givenX,
      alpha,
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
  }, [workbook.workbook_id, sheetName, xCol, yCol, catCol, category, givenX, alpha]);

  return (
    <div className="space-y-5">
      <SectionCard title="Regression Variables & Prediction">
        <div className="space-y-4">
          <SheetPicker workbook={workbook} sheetName={sheetName} onSheetChange={setSheetName} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <SelectInput label="X-Axis" value={xCol} options={sheetInfo?.numeric_columns ?? []} onChange={setXCol} />
            <SelectInput label="Y-Axis" value={yCol} options={sheetInfo?.numeric_columns ?? []} onChange={setYCol} />
            <SelectInput label="Category Filter" value={catCol} options={sheetInfo?.categorical_columns ?? []} onChange={setCatCol} allowNone />
            {catCol && <SelectInput label="Variable" value={category} options={categories} onChange={setCategory} />}
            <NumberInput label="Given X" value={givenX} onChange={setGivenX} step={1} />
            <NumberInput label="Alpha (α)" value={alpha} onChange={setAlpha} step={0.01} min={0.001} max={0.49} />
          </div>
        </div>
      </SectionCard>

      <ErrorBanner message={error} />

      {resp && (
        <>
          <MetricGrid metrics={resp.metrics} />

          <SectionCard
            title="Regression Diagnostics"
            right={
              <SegmentedTabs
                options={["Scatter Plot", "Residual QQ-Plot"] as const}
                value={graphTab}
                onChange={setGraphTab}
              />
            }
          >
            {graphTab === "Scatter Plot" ? (
              <PlotlyChart figure={resp.scatter_figure} />
            ) : (
              <div className="space-y-2.5">
                <PlotlyChart figure={resp.residual_qq_figure} />
                {resp.shapiro_p !== null && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2 text-xs text-blue-900">
                    <span className="font-semibold">Residual Shapiro-Wilk Test:</span> W ={" "}
                    <span className="font-mono">{formatNumber(resp.shapiro_stat, 4)}</span>, p-Value ={" "}
                    <span className="font-mono font-semibold">{formatNumber(resp.shapiro_p, 5)}</span>
                  </div>
                )}
              </div>
            )}
          </SectionCard>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <SectionCard
              title={`Prediction & ${resp.prediction.confidence_level_percent}% Intervals`}
              subtitle={`At Given X = ${resp.prediction.given_x}`}
            >
              <dl className="divide-y divide-slate-100 text-sm">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">Predicted ŷ</dt>
                  <dd className="font-mono font-semibold text-blue-700">
                    {formatNumber(resp.prediction.predicted_y, 4)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">
                    {resp.prediction.confidence_level_percent}% CI for Slope (β₁)
                  </dt>
                  <dd className="font-mono text-slate-800">
                    ({formatNumber(resp.prediction.slope_ci[0], 4)},{" "}
                    {formatNumber(resp.prediction.slope_ci[1], 4)})
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">
                    {resp.prediction.confidence_level_percent}% Prediction Interval (y)
                  </dt>
                  <dd className="font-mono text-slate-800">
                    ({formatNumber(resp.prediction.prediction_interval[0], 4)},{" "}
                    {formatNumber(resp.prediction.prediction_interval[1], 4)})
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">
                    {resp.prediction.confidence_level_percent}% CI for Mean y (μ_y)
                  </dt>
                  <dd className="font-mono text-slate-800">
                    ({formatNumber(resp.prediction.mean_confidence_interval[0], 4)},{" "}
                    {formatNumber(resp.prediction.mean_confidence_interval[1], 4)})
                  </dd>
                </div>
              </dl>
            </SectionCard>

            <DataTable table={resp.describe_table} title="Variable Summary (Count, Mean, Std)" />
          </div>
        </>
      )}
    </div>
  );
}
