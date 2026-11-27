import { useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  Bell,
  Calculator,
  Download,
  FileSpreadsheet,
  GitCompare,
  Grid2x2,
  Layers,
  Menu,
  Percent,
  RotateCcw,
  Sigma,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import { apiGet, uploadExcelFile, type WorkbookMetadata } from "./api/client";
import { QuantitativeTool } from "./tools/QuantitativeTool";
import { DiscreteTool } from "./tools/DiscreteTool";
import { CompareNormalTool } from "./tools/CompareNormalTool";
import { NormalProbTool } from "./tools/NormalProbTool";
import { ProportionsTool } from "./tools/ProportionsTool";
import { TProbTool } from "./tools/TProbTool";
import { AllTTestsTool } from "./tools/AllTTestsTool";
import { ChiSquareTool } from "./tools/ChiSquareTool";
import { LinearRegressionTool } from "./tools/LinearRegressionTool";
import { AnovaTool } from "./tools/AnovaTool";
import { DataAnalysisTool } from "./tools/DataAnalysisTool";

type ToolId =
  | "quant"
  | "discrete"
  | "compare_normal"
  | "normal_prob"
  | "proportions"
  | "t_prob"
  | "all_t_tests"
  | "chisquare"
  | "regression"
  | "anova"
  | "data_analysis";

const TOOLS: { id: ToolId; label: string; category: string; icon: typeof BarChart3 }[] = [
  { id: "quant", label: "Quantitative Stat Data", category: "Explore", icon: BarChart3 },
  { id: "data_analysis", label: "Data Analysis", category: "Explore", icon: Layers },
  { id: "discrete", label: "Discrete Probabilities", category: "Distributions", icon: Calculator },
  { id: "compare_normal", label: "Compare Normals", category: "Distributions", icon: GitCompare },
  { id: "normal_prob", label: "Normal Probabilities", category: "Distributions", icon: Bell },
  { id: "t_prob", label: "T Probability", category: "Distributions", icon: Activity },
  { id: "proportions", label: "Proportion Tests", category: "Inference", icon: Percent },
  { id: "all_t_tests", label: "All T Tests", category: "Inference", icon: Sigma },
  { id: "chisquare", label: "Chi-Square Tests", category: "Inference", icon: Grid2x2 },
  { id: "regression", label: "Linear Regression", category: "Modeling", icon: TrendingUp },
  { id: "anova", label: "ANOVA Tests", category: "Modeling", icon: BarChart3 },
];

export default function App() {
  const [activeTool, setActiveTool] = useState<ToolId>("quant");
  const [workbook, setWorkbook] = useState<WorkbookMetadata | null>(null);
  const [wbError, setWbError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDefaultWorkbook = () => {
    setWbError(null);
    apiGet<WorkbookMetadata>("/api/workbooks/default")
      .then((meta) => setWorkbook(meta))
      .catch((err: Error) => setWbError(err.message));
  };

  useEffect(() => {
    loadDefaultWorkbook();
  }, []);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setWbError(null);
    try {
      const meta = await uploadExcelFile(file);
      setWorkbook(meta);
    } catch (err) {
      setWbError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const activeMeta = TOOLS.find((t) => t.id === activeTool)!;

  const renderTool = () => {
    if (!workbook) {
      return (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          {wbError ? `Unable to connect to Python API: ${wbError}` : "Loading workbook metadata from Python backend..."}
        </div>
      );
    }

    switch (activeTool) {
      case "quant":
        return <QuantitativeTool workbook={workbook} />;
      case "discrete":
        return <DiscreteTool workbook={workbook} />;
      case "compare_normal":
        return <CompareNormalTool />;
      case "normal_prob":
        return <NormalProbTool />;
      case "proportions":
        return <ProportionsTool />;
      case "t_prob":
        return <TProbTool />;
      case "all_t_tests":
        return <AllTTestsTool workbook={workbook} />;
      case "chisquare":
        return <ChiSquareTool workbook={workbook} />;
      case "regression":
        return <LinearRegressionTool workbook={workbook} />;
      case "anova":
        return <AnovaTool workbook={workbook} />;
      case "data_analysis":
        return <DataAnalysisTool workbook={workbook} onUploadFile={handleFileChange} />;
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <Sigma className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-slate-900">
              Python Stat Tools
            </h1>
            <p className="text-[11px] text-slate-500">v2026.1 · by Ken Harmon</p>
          </div>
        </div>
      </div>

      {/* Workbook Uploader Panel */}
      <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3.5">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <span>Active Workbook</span>
          {workbook && workbook.workbook_id !== "default" && (
            <button
              type="button"
              onClick={loadDefaultWorkbook}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium normal-case text-blue-600 hover:underline"
              title="Reset to Default.xlsx"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          )}
        </div>

        <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700">
          <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600" />
          <span className="truncate font-medium" title={workbook?.filename}>
            {workbook ? workbook.filename : "Loading..."}
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
        />

        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {uploading ? "Uploading..." : "Upload .xlsx"}
          </button>
          <a
            href="/api/workbooks/download-default"
            download="PythonStatsData.xlsx"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Download Default Excel File"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        </div>

        {wbError && <p className="mt-2 text-xs text-rose-600">{wbError}</p>}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = tool.id === activeTool;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => {
                setActiveTool(tool.id);
                setMobileNavOpen(false);
              }}
              className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                active
                  ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200/70"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? "text-blue-600" : "text-slate-400"}`} />
              <span className="truncate">{tool.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-4 py-2.5 text-[11px] text-slate-400">
        React + FastAPI · Python SciPy Engine
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 flex-col bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-3 right-3 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
                {activeMeta.category}
              </div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                {activeMeta.label}
              </h2>
            </div>
          </div>
          {workbook && (
            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600 sm:flex">
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              <span>{workbook.filename}</span>
              <span className="text-slate-400">·</span>
              <span>{workbook.sheets.length} sheets</span>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{renderTool()}</main>
      </div>
    </div>
  );
}
