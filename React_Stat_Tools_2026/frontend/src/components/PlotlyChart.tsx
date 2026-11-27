import { useEffect, useRef } from "react";
import Plotly from "plotly.js-dist-min";
import type { PlotlyFigure } from "../api/client";

interface PlotlyChartProps {
  figure: PlotlyFigure | null | undefined;
  className?: string;
}

export function PlotlyChart({ figure, className = "" }: PlotlyChartProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const lastWidthRef = useRef<number>(0);

  const chartHeight =
    typeof figure?.layout?.height === "number" && figure.layout.height > 0
      ? figure.layout.height
      : 420;

  useEffect(() => {
    const plotEl = plotRef.current;
    const wrapperEl = wrapperRef.current;
    if (!plotEl || !wrapperEl || !figure) return;

    const dataCopy = figure.data.map((trace) => ({ ...trace }));
    const layoutCopy: Record<string, unknown> = {
      ...(figure.layout || {}),
      autosize: true,
      height: chartHeight,
    };

    void Plotly.react(
      plotEl,
      dataCopy as Plotly.Data[],
      layoutCopy as Partial<Plotly.Layout>,
      {
        responsive: false,
        displaylogo: false,
        modeBarButtonsToRemove: ["lasso2d", "select2d"],
      }
    );

    lastWidthRef.current = Math.round(wrapperEl.getBoundingClientRect().width);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !plotRef.current) return;
      const nextWidth = Math.round(entry.contentRect.width);
      if (nextWidth > 0 && nextWidth !== lastWidthRef.current) {
        lastWidthRef.current = nextWidth;
        Plotly.Plots.resize(plotRef.current);
      }
    });
    observer.observe(wrapperEl);

    return () => {
      observer.disconnect();
    };
  }, [figure, chartHeight]);

  useEffect(() => {
    return () => {
      if (plotRef.current) {
        Plotly.purge(plotRef.current);
      }
    };
  }, []);

  if (!figure) {
    return (
      <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-400">
        No chart generated yet
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className={`w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xs ${className}`}
    >
      <div ref={plotRef} className="w-full" style={{ height: `${chartHeight}px` }} />
    </div>
  );
}
