import { useEffect, useState } from "react";
import {
  apiPost,
  formatNumber,
  type PlotlyFigure,
  type TablePayload,
  type TailType,
  type WorkbookMetadata,
} from "../api/client";
import {
  DecisionBanner,
  ErrorBanner,
  FieldLabel,
  NumberInput,
  SectionCard,
  SegmentedTabs,
  SelectInput,
  TailSelector,
} from "../components/ControlCard";
import { DataTable } from "../components/DataTable";
import { MetricGrid } from "../components/MetricGrid";
import { PlotlyChart } from "../components/PlotlyChart";
import { getDefaultSheet, SheetPicker } from "../components/SheetPicker";

type TTestMode =
  | "One Sample Data"
  | "One Sample Stats"
  | "Paired Sample Data"
  | "Two Sample Data"
  | "Two Sample Stats";

interface TTestResp {
  label?: string;
  comparison?: string;
  data_table?: TablePayload;
  describe_table?: TablePayload;
  qq_figure?: PlotlyFigure;
  shapiro_stat?: number | null;
  shapiro_p?: number | null;
  group1_qq?: { figure: PlotlyFigure; shapiro_stat: number | null; shapiro_p: number | null; name: string };
  group2_qq?: { figure: PlotlyFigure; shapiro_stat: number | null; shapiro_p: number | null; name: string };
  metrics: Record<string, string | number>;
  ci_level_percent: number;
  ci_lower: number;
  ci_upper: number;
  p_value: number;
  reject_null: boolean;
  figure: PlotlyFigure;
}

export function AllTTestsTool({ workbook }: { workbook: WorkbookMetadata }) {
  const [mode, setMode] = useState<TTestMode>("One Sample Data");

  const [sheetName, setSheetName] = useState(() => getDefaultSheet(workbook, "Bivariate", 0)?.name ?? "");
  const [quantCol, setQuantCol] = useState("");
  const [beforeCol, setBeforeCol] = useState("");
  const [afterCol, setAfterCol] = useState("");
  const [catCol, setCatCol] = useState("");
  const [category, setCategory] = useState("");
  const [group1, setGroup1] = useState("");
  const [group2, setGroup2] = useState("");

  // Stats inputs
  const [n1, setN1] = useState(12);
  const [xBar1, setXBar1] = useState(3.7);
  const [s1, setS1] = useState(1.2);
  const [n2, setN2] = useState(13);
  const [xBar2, setXBar2] = useState(3.5);
  const [s2, setS2] = useState(1.0);

  // Inference inputs
  const [nullH, setNullH] = useState(67);
  const [alpha, setAlpha] = useState(0.05);
  const [tail, setTail] = useState<TailType>("Left Tail");
  const [equalVar, setEqualVar] = useState(false);

  const [resp, setResp] = useState<TTestResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Switch sensible default sheet & null hypothesis when mode changes
  useEffect(() => {
    if (mode === "Paired Sample Data") {
      const paired = getDefaultSheet(workbook, "Paired", 2);
      if (paired) setSheetName(paired.name);
      setNullH(-2);
    } else if (mode === "One Sample Data") {
      const biv = getDefaultSheet(workbook, "Bivariate", 0);
      if (biv) setSheetName(biv.name);
      setNullH(67);
    } else if (mode === "One Sample Stats") {
      setNullH(4);
    } else if (mode === "Two Sample Data") {
      const biv = getDefaultSheet(workbook, "Bivariate", 0);
      if (biv) setSheetName(biv.name);
      setNullH(0);
    } else if (mode === "Two Sample Stats") {
      setNullH(0);
    }
  }, [mode, workbook.workbook_id]);

  const sheetInfo = workbook.sheets.find((s) => s.name === sheetName) ?? workbook.sheets[0];

  useEffect(() => {
    if (!sheetInfo) return;
    const nums = sheetInfo.numeric_columns;
    const cats = sheetInfo.categorical_columns;
    setQuantCol((prev) => (nums.includes(prev) ? prev : nums[0] ?? ""));
    setBeforeCol((prev) => (nums.includes(prev) ? prev : nums[0] ?? ""));
    setAfterCol((prev) => (nums.includes(prev) ? prev : nums[1] ?? nums[0] ?? ""));
    if (mode === "Two Sample Data") {
      setCatCol((prev) => (cats.includes(prev) ? prev : cats[0] ?? ""));
    } else {
      setCatCol((prev) => (cats.includes(prev) ? prev : ""));
    }
  }, [sheetInfo?.name, mode, workbook.workbook_id]);

  const categories = catCol && sheetInfo ? (sheetInfo.unique_values[catCol] ?? []).map(String) : [];

  useEffect(() => {
    if (categories.length === 0) {
      setCategory("");
      setGroup1("");
      setGroup2("");
      return;
    }
    if (!categories.includes(category)) setCategory(categories[0]);
    if (!categories.includes(group1)) setGroup1(categories[0]);
    if (!categories.includes(group2) || group2 === group1) {
      setGroup2(categories[1] ?? categories[0]);
    }
  }, [catCol, sheetInfo?.name, mode]);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    let reqPromise: Promise<TTestResp> | null = null;

    if (mode === "One Sample Data") {
      if (!sheetName || !quantCol) return;
      reqPromise = apiPost<TTestResp>("/api/t/one-sample-data", {
        workbook_id: workbook.workbook_id,
        sheet_name: sheetName,
        quant_col: quantCol,
        cat_col: catCol || null,
        category: catCol && category ? category : null,
        null_hypothesis: nullH,
        alpha,
        tail,
      });
    } else if (mode === "One Sample Stats") {
      reqPromise = apiPost<TTestResp>("/api/t/one-sample-stats", {
        n: Math.round(n1),
        x_bar: xBar1,
        s: s1,
        null_hypothesis: nullH,
        alpha,
        tail,
      });
    } else if (mode === "Paired Sample Data") {
      if (!sheetName || !beforeCol || !afterCol) return;
      reqPromise = apiPost<TTestResp>("/api/t/paired-data", {
        workbook_id: workbook.workbook_id,
        sheet_name: sheetName,
        before_col: beforeCol,
        after_col: afterCol,
        cat_col: catCol || null,
        category: catCol && category ? category : null,
        null_hypothesis: nullH,
        alpha,
        tail,
      });
    } else if (mode === "Two Sample Data") {
      if (!sheetName || !quantCol || !catCol || !group1 || !group2) return;
      reqPromise = apiPost<TTestResp>("/api/t/two-sample-data", {
        workbook_id: workbook.workbook_id,
        sheet_name: sheetName,
        quant_col: quantCol,
        cat_col: catCol,
        group1,
        group2,
        null_hypothesis: nullH,
        alpha,
        tail,
        equal_variances: equalVar,
      });
    } else {
      reqPromise = apiPost<TTestResp>("/api/t/two-sample-stats", {
        n1: Math.round(n1),
        x_bar1: xBar1,
        s1,
        n2: Math.round(n2),
        x_bar2: xBar2,
        s2,
        null_hypothesis: nullH,
        alpha,
        tail,
        equal_variances: equalVar,
      });
    }

    reqPromise
      .then((res) => {
        if (!cancelled) setResp(res);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [
    workbook.workbook_id,
    mode,
    sheetName,
    quantCol,
    beforeCol,
    afterCol,
    catCol,
    category,
    group1,
    group2,
    n1,
    xBar1,
    s1,
    n2,
    xBar2,
    s2,
    nullH,
    alpha,
    tail,
    equalVar,
  ]);

  return (
    <div className="space-y-5">
      <SectionCard
        title="T-Test Configuration"
        right={
          <SegmentedTabs
            options={[
              "One Sample Data",
              "One Sample Stats",
              "Paired Sample Data",
              "Two Sample Data",
              "Two Sample Stats",
            ] as const}
            value={mode}
            onChange={setMode}
          />
        }
      >
        <div className="space-y-4">
          {(mode === "One Sample Data" || mode === "Paired Sample Data" || mode === "Two Sample Data") && (
            <SheetPicker workbook={workbook} sheetName={sheetName} onSheetChange={setSheetName} />
          )}

          {mode === "One Sample Data" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <SelectInput label="Quantitative Data" value={quantCol} options={sheetInfo?.numeric_columns ?? []} onChange={setQuantCol} />
              <SelectInput label="Categorical Filter" value={catCol} options={sheetInfo?.categorical_columns ?? []} onChange={setCatCol} allowNone />
              {catCol && <SelectInput label="Category" value={category} options={categories} onChange={setCategory} />}
            </div>
          )}

          {mode === "Paired Sample Data" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SelectInput label="Before Data" value={beforeCol} options={sheetInfo?.numeric_columns ?? []} onChange={setBeforeCol} />
              <SelectInput label="After Data" value={afterCol} options={sheetInfo?.numeric_columns ?? []} onChange={setAfterCol} />
              <SelectInput label="Categorical Filter" value={catCol} options={sheetInfo?.categorical_columns ?? []} onChange={setCatCol} allowNone />
              {catCol && <SelectInput label="Category" value={category} options={categories} onChange={setCategory} />}
            </div>
          )}

          {mode === "Two Sample Data" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SelectInput label="Common Variable" value={quantCol} options={sheetInfo?.numeric_columns ?? []} onChange={setQuantCol} />
              <SelectInput label="Category Column" value={catCol} options={sheetInfo?.categorical_columns ?? []} onChange={setCatCol} />
              <SelectInput label="Group 1" value={group1} options={categories} onChange={setGroup1} />
              <SelectInput label="Group 2" value={group2} options={categories} onChange={setGroup2} />
            </div>
          )}

          {mode === "One Sample Stats" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <NumberInput label="Sample Size (n)" value={n1} onChange={setN1} step={1} min={2} />
              <NumberInput label="Sample Mean (x̄)" value={xBar1} onChange={setXBar1} step={0.1} />
              <NumberInput label="Sample Std Dev (s)" value={s1} onChange={setS1} step={0.1} min={0.0001} />
            </div>
          )}

          {mode === "Two Sample Stats" && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <NumberInput label="Sample 1 Size (n₁)" value={n1} onChange={setN1} step={1} min={2} />
              <NumberInput label="Sample 1 Mean (x̄₁)" value={xBar1} onChange={setXBar1} step={0.1} />
              <NumberInput label="Sample 1 SD (s₁)" value={s1} onChange={setS1} step={0.1} min={0.0001} />
              <NumberInput label="Sample 2 Size (n₂)" value={n2} onChange={setN2} step={1} min={2} />
              <NumberInput label="Sample 2 Mean (x̄₂)" value={xBar2} onChange={setXBar2} step={0.1} />
              <NumberInput label="Sample 2 SD (s₂)" value={s2} onChange={setS2} step={0.1} min={0.0001} />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <NumberInput label="Null Hypothesis (H₀)" value={nullH} onChange={setNullH} step={0.5} />
            <NumberInput label="Alpha (α)" value={alpha} onChange={setAlpha} step={0.01} min={0.001} max={0.49} />
            <TailSelector value={tail} onChange={setTail} />
            {(mode === "Two Sample Data" || mode === "Two Sample Stats") && (
              <FieldLabel label="Variance Assumption">
                <label className="mt-1.5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={equalVar}
                    onChange={(e) => setEqualVar(e.target.checked)}
                    className="accent-blue-600"
                  />
                  Equal Variances (Pooled)
                </label>
              </FieldLabel>
            )}
          </div>
        </div>
      </SectionCard>

      <ErrorBanner message={error} />

      {resp && (
        <>
          <DecisionBanner
            ciLevelPercent={resp.ci_level_percent}
            ciLower={resp.ci_lower}
            ciUpper={resp.ci_upper}
            pValue={resp.p_value}
            alpha={alpha}
            rejectNull={resp.reject_null}
          />

          <MetricGrid metrics={resp.metrics} />

          <PlotlyChart figure={resp.figure} />

          {/* Normality Checks & Descriptive Tables */}
          {resp.qq_figure && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="lg:col-span-2 space-y-2">
                <PlotlyChart figure={resp.qq_figure} />
                {resp.shapiro_p !== null && resp.shapiro_p !== undefined && (
                  <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700">
                    <span className="font-semibold">Shapiro-Wilk Normality Test:</span> W ={" "}
                    <span className="font-mono">{formatNumber(resp.shapiro_stat, 4)}</span>, p-Value ={" "}
                    <span className="font-mono font-semibold text-blue-700">
                      {formatNumber(resp.shapiro_p, 5)}
                    </span>
                  </div>
                )}
              </div>
              <DataTable table={resp.describe_table} title="Sample Summary" maxHeightClass="max-h-96" />
            </div>
          )}

          {resp.group1_qq && resp.group2_qq && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {[resp.group1_qq, resp.group2_qq].map((g) => (
                  <div key={g.name} className="space-y-2">
                    <PlotlyChart figure={g.figure} />
                    <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700">
                      <span className="font-semibold">{g.name} Shapiro-Wilk:</span> W ={" "}
                      <span className="font-mono">{formatNumber(g.shapiro_stat, 4)}</span>, p-Value ={" "}
                      <span className="font-mono font-semibold text-blue-700">
                        {formatNumber(g.shapiro_p, 5)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <DataTable table={resp.describe_table} title="Group Descriptive Statistics" />
            </div>
          )}

          {resp.data_table && (
            <DataTable table={resp.data_table} title="Paired Data with After - Before Differences" />
          )}
        </>
      )}
    </div>
  );
}
