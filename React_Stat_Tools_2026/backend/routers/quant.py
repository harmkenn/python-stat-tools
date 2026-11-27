"""Quantitative Stat Data endpoints (Histogram, Boxplot & Dotplot, QQ-Plot, Scatterplot)."""

from __future__ import annotations

from typing import Literal

import plotly.express as px
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.services.plot_utils import apply_standard_layout, build_qq_plot, fig_to_dict
from backend.services.workbook_store import dataframe_to_table, workbook_store

router = APIRouter(prefix="/api/quant", tags=["Quantitative Stats"])


class QuantRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str
    chart_type: Literal["Histogram", "Boxplot & Dotplot", "QQplot", "Scatterplot"] = "Histogram"
    x_col: str | None = None
    y_col: str | None = None
    color_col: str | None = None
    category: str | None = None
    bins: int = Field(default=7, ge=1, le=50)


@router.post("/analyze")
def analyze_quantitative(req: QuantRequest):
    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name)
    numeric_cols = [str(c) for c in df.select_dtypes(include=["number"]).columns]

    if not numeric_cols:
        raise HTTPException(status_code=400, detail=f"Sheet '{req.sheet_name}' has no numeric columns.")

    x_col = req.x_col if req.x_col in df.columns else numeric_cols[0]
    y_col = req.y_col if req.y_col in df.columns else (numeric_cols[1] if len(numeric_cols) > 1 else numeric_cols[0])
    color_col = req.color_col if (req.color_col and req.color_col in df.columns) else None

    shapiro_stat: float | None = None
    shapiro_p: float | None = None

    if req.chart_type == "Histogram":
        if color_col:
            fig = px.histogram(
                df,
                x=x_col,
                color=color_col,
                marginal="rug",
                nbins=req.bins,
                facet_row=color_col,
            )
            height = max(420, 220 * int(df[color_col].nunique(dropna=True)))
            apply_standard_layout(fig, title=f"Histogram of {x_col} by {color_col}", height=height)
        else:
            fig = px.histogram(df, x=x_col, marginal="rug", nbins=req.bins)
            apply_standard_layout(fig, title=f"Histogram of {x_col}")
        figure = fig_to_dict(fig)

    elif req.chart_type == "Boxplot & Dotplot":
        if color_col:
            fig = px.box(df, x=x_col, y=color_col, points="all", color=color_col)
            apply_standard_layout(fig, title=f"Boxplot & Dotplot of {x_col} by {color_col}")
        else:
            fig = px.box(df, x=x_col, points="all")
            apply_standard_layout(fig, title=f"Boxplot & Dotplot of {x_col}")
        figure = fig_to_dict(fig)

    elif req.chart_type == "QQplot":
        target_col = req.y_col if req.y_col in numeric_cols else x_col
        if color_col:
            unique_vals = [str(v) for v in df[color_col].dropna().unique().tolist()]
            selected_cat = req.category if req.category in unique_vals else (unique_vals[0] if unique_vals else None)
            subset = df[df[color_col].astype(str) == str(selected_cat)][target_col] if selected_cat is not None else df[target_col]
            title = f"Q-Q Plot: {target_col} ({color_col} = {selected_cat})"
        else:
            subset = df[target_col]
            title = f"Q-Q Plot: {target_col}"
        figure, shapiro_stat, shapiro_p = build_qq_plot(subset.dropna().to_numpy(), title=title)

    else:  # Scatterplot
        clean_cols = [x_col, y_col] + ([color_col] if color_col else [])
        plot_df = df[clean_cols].dropna()
        trendline = "ols" if len(plot_df) >= 2 and x_col != y_col else None
        fig = px.scatter(plot_df, x=x_col, y=y_col, color=color_col, trendline=trendline)
        apply_standard_layout(fig, title=f"Scatterplot: {y_col} vs {x_col}")
        figure = fig_to_dict(fig)

    summary_df = df.select_dtypes(include=["number"]).describe().T
    summary_table = dataframe_to_table(summary_df, include_index=True, index_label="Variable")

    grouped_table = None
    if color_col:
        grouped = df.groupby(color_col)[numeric_cols].describe()
        grouped.columns = [f"{col}_{stat}" for col, stat in grouped.columns]
        grouped_table = dataframe_to_table(grouped, include_index=True, index_label=color_col)

    return {
        "figure": figure,
        "shapiro_stat": shapiro_stat,
        "shapiro_p": shapiro_p,
        "summary_table": summary_table,
        "grouped_summary_table": grouped_table,
        "data_table": dataframe_to_table(df),
    }
