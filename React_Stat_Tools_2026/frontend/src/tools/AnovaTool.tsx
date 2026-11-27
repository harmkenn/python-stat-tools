import { useEffect, useState } from "react";
import {
  apiPost,
  type PlotlyFigure,
  type TablePayload,
  type WorkbookMetadata,
} from "../api/client";
import {
  DecisionBanner,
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

type AnovaMode = "Data" | "Statistics";

interface AnovaResp {
  all_mean: number;
  mean_of_means: number;
  group_summary_table: TablePayload;
  anova_table: TablePayload;
  f_stat: number;
  f_critical: number;
  p_value: number;
  bdf: number;
  wdf: number;
  reject_null: boolean;
  box_figure: PlotlyFigure | null;
  f_figure: PlotlyFigure;
}

export function AnovaTool({ workbook }: { workbook: WorkbookMetadata }) {
  const [mode, setMode] = useState<AnovaMode>("Data");
  const [sheetName, setSheetName] = useState(() => getDefaultSheet(workbook, "Bivariate", 0)?.name ?? "");
  const [quantCol, setQuantCol] = useState("");
  const [catCol, setCatCol] = useState("");
  const [alpha, setAlpha] = useState(0.05);

  const [resp, setResp] = useState<AnovaResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const def =
      mode === "Data"
        ? getDefaultSheet(workbook, "Bivariate", 0)
        : getDefaultSheet(workbook, "ANOVA", 5);
    if (def) setSheetName(def.name);
  }, [mode, workbook.workbook_id]);

  const sheetInfo = workbook.sheets.find((s) => s.name === sheetName) ?? workbook.sheets[0];

  useEffect(() => {
    if (!sheetInfo || mode !== "Data") return;
    setQuantCol((prev) => (sheetInfo.numeric_columns.includes(prev) ? prev : sheetInfo.numeric_columns[0] ?? ""));
    setCatCol((prev) => (sheetInfo.categorical_columns.includes(prev) ? prev : sheetInfo.categorical_columns[0] ?? ""));
  }, [sheetInfo?.name, mode, workbook.workbook_id]);

  useEffect(() => {
    if (!sheetName) return;
    let cancelled = false;
    setError(null);

    if (mode === "Data") {
      if (!quantCol || !catCol) return;
      apiPost<AnovaResp>("/api/anova/data", {
        workbook_id: workbook.workbook_id,
        sheet_name: sheetName,
        quant_col: quantCol,
        cat_col: catCol,
        alpha,
      })
        .then((res) => {
          if (!cancelled) setResp(res);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        });
    } else {
      apiPost<AnovaResp>("/api/anova/stats", {
        workbook_id: workbook.workbook_id,
        sheet_name: sheetName,
        alpha,
      })
        .then((res) => {
          if (!cancelled) setResp(res);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [workbook.workbook_id, mode, sheetName, quantCol, catCol, alpha]);

  return (
    <div className="space-y-5">
      <SectionCard
        title="One-Way ANOVA Controls"
        right={
          <SegmentedTabs options={["Data", "Statistics"] as const} value={mode} onChange={setMode} />
        }
      >
        <div className="space-y-4">
          <SheetPicker workbook={workbook} sheetName={sheetName} onSheetChange={setSheetName} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {mode === "Data" && (
              <>
                <SelectInput label="Quantitative Data" value={quantCol} options={sheetInfo?.numeric_columns ?? []} onChange={setQuantCol} />
                <SelectInput label="Categorical Group" value={catCol} options={sheetInfo?.categorical_columns ?? []} onChange={setCatCol} />
              </>
            )}
            <NumberInput label="Alpha (α)" value={alpha} onChange={setAlpha} step={0.01} min={0.001} max={0.49} />
          </div>
        </div>
      </SectionCard>

      <ErrorBanner message={error} />

      {resp && (
        <>
          <DecisionBanner pValue={resp.p_value} alpha={alpha} rejectNull={resp.reject_null} />
          <MetricGrid
            metrics={{
              "F-Statistic": resp.f_stat,
              "F Critical Value": resp.f_critical,
              "P-Value": resp.p_value,
              "Grand Mean": resp.all_mean,
              "Average of Means": resp.mean_of_means,
              "df (Between, Within)": `${resp.bdf}, ${resp.wdf}`,
            }}
            highlightKeys={["P-Value", "F-Statistic"]}
          />

          <DataTable table={resp.anova_table} title="ANOVA Table" />
          <DataTable table={resp.group_summary_table} title="Group Summary (DMB & VW)" />

          <div className={`grid grid-cols-1 gap-5 ${resp.box_figure ? "lg:grid-cols-2" : ""}`}>
            {resp.box_figure && <PlotlyChart figure={resp.box_figure} />}
            <PlotlyChart figure={resp.f_figure} />
          </div>
        </>
      )}
    </div>
  );
}
