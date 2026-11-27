"""One-Way ANOVA endpoints (from raw Data or summary Statistics)."""

from __future__ import annotations

import numpy as np
import pandas as pd
import plotly.express as px
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from scipy import stats

from backend.services.plot_utils import (
    ACCENT_CYAN,
    ACCENT_PINK,
    apply_standard_layout,
    build_shaded_distribution_plot,
    fig_to_dict,
)
from backend.services.workbook_store import dataframe_to_table, workbook_store

router = APIRouter(prefix="/api/anova", tags=["ANOVA Tests"])


class AnovaDataRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str
    quant_col: str
    cat_col: str
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)


class AnovaStatsRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)


def _compute_anova_from_summary(sdfs: pd.DataFrame, alpha: float):
    if len(sdfs) < 2:
        raise HTTPException(status_code=400, detail="ANOVA requires at least 2 groups.")

    total_n = float(sdfs["count"].sum())
    if total_n <= len(sdfs):
        raise HTTPException(status_code=400, detail="Not enough total observations for within-group degrees of freedom.")

    all_mean = float((sdfs["count"] * sdfs["mean"]).sum() / total_n)
    mean_of_means = float(sdfs["mean"].mean())

    sdfs = sdfs.copy()
    sdfs["DMB"] = sdfs["count"] * ((sdfs["mean"] - all_mean) ** 2)
    sdfs["VW"] = (sdfs["count"] - 1.0) * (sdfs["std"] ** 2)

    bss = float(sdfs["DMB"].sum())
    bdf = int(len(sdfs) - 1)
    bms = bss / bdf

    wss = float(sdfs["VW"].sum())
    wdf = int(total_n - len(sdfs))
    wms = wss / wdf

    if wms <= 0:
        raise HTTPException(status_code=400, detail="Within-group mean square is zero; F-statistic is undefined.")

    f_stat = bms / wms
    p_val = float(1.0 - stats.f.cdf(f_stat, bdf, wdf))
    f_crit = float(stats.f.ppf(1.0 - alpha, bdf, wdf))

    anova_df = pd.DataFrame(
        [
            {"Source": "Between (TR)", "Sum of Squares": bss, "df": bdf, "Mean Square": bms, "F": f_stat, "P-Value": p_val},
            {"Source": "Within (E)", "Sum of Squares": wss, "df": wdf, "Mean Square": wms, "F": None, "P-Value": None},
            {"Source": "Total", "Sum of Squares": bss + wss, "df": bdf + wdf, "Mean Square": None, "F": None, "P-Value": None},
        ]
    )

    max_f = max(f_stat, f_crit, 4.0)
    f_grid = np.linspace(0.005, max_f * 1.2, 800)
    fy = stats.f.pdf(f_grid, bdf, wdf)
    fy = np.where(np.isfinite(fy), fy, 0.0)
    mask = f_grid >= f_stat

    f_fig = build_shaded_distribution_plot(
        x=f_grid,
        y=fy,
        shade_mask=mask,
        x_label="F-Statistic",
        y_label="Density",
        title=f"F Distribution (df₁ = {bdf}, df₂ = {wdf}) — F = {f_stat:.4f}, p = {p_val:.4f}",
        curve_name=f"F({bdf}, {wdf})",
        vlines=[
            (f_crit, f"Critical F = {f_crit:.4f}", ACCENT_CYAN),
            (f_stat, f"F = {f_stat:.4f}", ACCENT_PINK),
        ],
    )

    return {
        "all_mean": all_mean,
        "mean_of_means": mean_of_means,
        "group_summary_table": dataframe_to_table(sdfs),
        "anova_table": dataframe_to_table(anova_df),
        "f_stat": f_stat,
        "f_critical": f_crit,
        "p_value": p_val,
        "bdf": bdf,
        "wdf": wdf,
        "reject_null": p_val < alpha,
        "f_figure": f_fig,
    }


@router.post("/data")
def anova_from_data(req: AnovaDataRequest):
    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name)
    if req.quant_col not in df.columns or req.cat_col not in df.columns:
        raise HTTPException(status_code=400, detail="Selected Quantitative or Categorical column not found.")

    clean = df[[req.quant_col, req.cat_col]].dropna().copy()
    clean[req.quant_col] = pd.to_numeric(clean[req.quant_col], errors="coerce")
    clean = clean.dropna()

    grouped = clean.groupby(req.cat_col)[req.quant_col].agg(["count", "mean", "std"]).reset_index()
    grouped = grouped.rename(columns={req.cat_col: "Group"})

    box_fig = px.box(clean, x=req.quant_col, y=req.cat_col, points="all", color=req.cat_col)
    apply_standard_layout(box_fig, title=f"{req.quant_col} by {req.cat_col}")

    result = _compute_anova_from_summary(grouped, req.alpha)
    result["box_figure"] = fig_to_dict(box_fig)
    return result


@router.post("/stats")
def anova_from_stats(req: AnovaStatsRequest):
    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name).copy()
    required = {"Group", "count", "mean", "std"}
    if not required.issubset(df.columns):
        raise HTTPException(
            status_code=400,
            detail=f"Sheet '{req.sheet_name}' must contain columns: Group, count, mean, std.",
        )

    sdfs = df[["Group", "count", "mean", "std"]].dropna().copy()
    for col in ("count", "mean", "std"):
        sdfs[col] = pd.to_numeric(sdfs[col], errors="coerce")
    sdfs = sdfs.dropna()

    result = _compute_anova_from_summary(sdfs, req.alpha)
    result["box_figure"] = None
    return result
