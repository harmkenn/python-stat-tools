"""Data Analysis / Excel Data Visualizer endpoint with automatic chart selection."""

from __future__ import annotations

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from backend.services.plot_utils import apply_standard_layout, fig_to_dict
from backend.services.workbook_store import dataframe_to_table, workbook_store

router = APIRouter(prefix="/api/data-analysis", tags=["Data Analysis"])


class DataAnalysisRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str
    x_col: str | None = None
    y_col: str | None = None
    color_col: str | None = None
    filter_col: str | None = None
    filter_values: list[str] | None = None


@router.post("/plot")
def generate_plot(req: DataAnalysisRequest):
    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name).copy()
    if df.empty or df.shape[1] == 0:
        raise HTTPException(status_code=400, detail="Selected sheet has no data.")

    quantitative = [str(c) for c in df.select_dtypes(include=["number"]).columns]
    categorical = [str(c) for c in df.select_dtypes(exclude=["number"]).columns]
    all_cols = [str(c) for c in df.columns]

    x_col = req.x_col if req.x_col in all_cols else all_cols[0]
    y_col = req.y_col if req.y_col in all_cols else (all_cols[1] if len(all_cols) > 1 else all_cols[0])
    color_col = req.color_col if (req.color_col and req.color_col in all_cols) else None

    if req.filter_col and req.filter_col in all_cols and req.filter_values is not None:
        allowed = {str(v) for v in req.filter_values}
        df = df[df[req.filter_col].astype(str).isin(allowed)]

    if df.empty:
        raise HTTPException(status_code=400, detail="No rows remain after applying the selected filter.")

    if x_col in quantitative and y_col in quantitative:
        chart_type = "Scatter Plot"
        fig = px.scatter(df, x=x_col, y=y_col, color=color_col)
        apply_standard_layout(fig, title=f"Scatter Plot: {y_col} vs {x_col}")
    elif x_col in categorical and y_col in quantitative:
        chart_type = "Box Plot"
        fig = px.box(df, x=x_col, y=y_col, color=color_col)
        apply_standard_layout(fig, title=f"Box Plot: {y_col} by {x_col}")
    elif x_col in quantitative and y_col in categorical:
        chart_type = "Horizontal Box Plot"
        fig = px.box(df, x=x_col, y=y_col, color=color_col, orientation="h")
        apply_standard_layout(fig, title=f"Horizontal Box Plot: {x_col} by {y_col}")
    elif x_col in categorical and y_col in categorical:
        chart_type = "Contingency Heatmap"
        cross_tab = pd.crosstab(df[x_col], df[y_col])
        fig = go.Figure(
            data=[
                go.Heatmap(
                    z=cross_tab.values,
                    x=[str(c) for c in cross_tab.columns],
                    y=[str(i) for i in cross_tab.index],
                    colorscale="Blues",
                    text=cross_tab.values,
                    texttemplate="%{text}",
                )
            ]
        )
        apply_standard_layout(fig, title=f"Contingency Heatmap: {x_col} vs {y_col}")
        fig.update_xaxes(title_text=y_col)
        fig.update_yaxes(title_text=x_col)
    else:
        chart_type = "Histogram"
        fig = px.histogram(df, x=x_col, color=color_col)
        apply_standard_layout(fig, title=f"Histogram: {x_col}")

    return {
        "chart_type_used": chart_type,
        "quantitative_columns": quantitative,
        "categorical_columns": categorical,
        "filtered_row_count": int(len(df)),
        "figure": fig_to_dict(fig),
        "preview_table": dataframe_to_table(df, max_rows=100),
    }
