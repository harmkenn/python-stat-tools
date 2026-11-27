"""Simple Linear Regression, Residual QQ-Plot, and Prediction/Confidence Intervals."""

from __future__ import annotations

import numpy as np
import pandas as pd
import plotly.express as px
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from scipy import stats

from backend.services.plot_utils import apply_standard_layout, build_qq_plot, fig_to_dict
from backend.services.workbook_store import dataframe_to_table, workbook_store

router = APIRouter(prefix="/api/regression", tags=["Linear Regression"])


class RegressionRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str
    x_col: str
    y_col: str
    cat_col: str | None = None
    category: str | None = None
    given_x: float = 0.0
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)


@router.post("/analyze")
def linear_regression(req: RegressionRequest):
    if req.x_col == req.y_col:
        raise HTTPException(status_code=400, detail="Select different columns for X-Axis and Y-Axis.")

    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name)
    if req.x_col not in df.columns or req.y_col not in df.columns:
        raise HTTPException(status_code=400, detail="Selected X or Y column not found.")

    if req.cat_col and req.cat_col in df.columns and req.category is not None:
        subset = df[df[req.cat_col].astype(str) == str(req.category)][[req.x_col, req.y_col]].copy()
        label = f"{req.y_col} vs {req.x_col} ({req.cat_col} = {req.category})"
    else:
        subset = df[[req.x_col, req.y_col]].copy()
        label = f"{req.y_col} vs {req.x_col}"

    subset[req.x_col] = pd.to_numeric(subset[req.x_col], errors="coerce")
    subset[req.y_col] = pd.to_numeric(subset[req.y_col], errors="coerce")
    subset = subset.dropna()

    n = len(subset)
    if n < 3:
        raise HTTPException(status_code=400, detail="At least 3 numeric (X, Y) pairs are required.")

    x = subset[req.x_col].to_numpy(dtype=float)
    y = subset[req.y_col].to_numpy(dtype=float)
    if np.std(x) == 0:
        raise HTTPException(status_code=400, detail="X-Axis values have zero variance.")

    reg = stats.linregress(x, y)
    slope = float(reg.slope)
    intercept = float(reg.intercept)
    r = float(reg.rvalue)
    p = float(reg.pvalue)
    ses = float(reg.stderr)

    pred_y_arr = intercept + slope * x
    resid = y - pred_y_arr
    sr = float(np.sqrt(np.sum(resid**2) / (n - 2)))
    t_slope = slope / ses if ses > 0 else 0.0

    # Scatter plot with OLS trendline
    scatter_fig = px.scatter(subset, x=req.x_col, y=req.y_col, trendline="ols")
    apply_standard_layout(scatter_fig, title=f"Linear Regression: {label}")

    # Residual QQ-Plot + Shapiro
    qq_fig, shapiro_stat, shapiro_p = build_qq_plot(resid, title="Residual Normal Q-Q Plot (95% CI)")

    # Prediction & Confidence Intervals
    cl = 1.0 - req.alpha
    dof = n - 2
    t_crit = float(abs(stats.t.ppf(req.alpha / 2.0, dof)))

    slope_lower = slope - t_crit * ses
    slope_upper = slope + t_crit * ses

    py = intercept + slope * req.given_x
    mean_x = float(np.mean(x))
    ss_x = float(np.sum((x - mean_x) ** 2))

    se_yhat = sr * np.sqrt(1.0 + 1.0 / n + ((req.given_x - mean_x) ** 2) / ss_x)
    pi_me = t_crit * float(se_yhat)
    pi_lower = py - pi_me
    pi_upper = py + pi_me

    se_muhat = sr * np.sqrt(1.0 / n + ((req.given_x - mean_x) ** 2) / ss_x)
    ci_me = t_crit * float(se_muhat)
    ci_lower = py - ci_me
    ci_upper = py + ci_me

    desc_df = subset.describe().iloc[0:3, :]

    return {
        "label": label,
        "describe_table": dataframe_to_table(desc_df, include_index=True, index_label="Statistic"),
        "metrics": {
            "r": r,
            "R-Squared": r**2,
            "SE (resid)": sr,
            "Intercept": intercept,
            "Slope": slope,
            "SE (slope)": ses,
            "t (slope)": t_slope,
            "p (slope)": p,
        },
        "scatter_figure": fig_to_dict(scatter_fig),
        "residual_qq_figure": qq_fig,
        "shapiro_stat": shapiro_stat,
        "shapiro_p": shapiro_p,
        "prediction": {
            "given_x": req.given_x,
            "predicted_y": float(py),
            "confidence_level_percent": round(100.0 * cl, 4),
            "slope_ci": [float(slope_lower), float(slope_upper)],
            "prediction_interval": [float(pi_lower), float(pi_upper)],
            "mean_confidence_interval": [float(ci_lower), float(ci_upper)],
        },
    }
