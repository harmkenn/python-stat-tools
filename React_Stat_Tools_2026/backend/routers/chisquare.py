"""Chi-Square Independence/Homogeneity and Goodness-of-Fit endpoints."""

from __future__ import annotations

import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from scipy import stats

from backend.services.plot_utils import ACCENT_CYAN, ACCENT_PINK, build_shaded_distribution_plot
from backend.services.workbook_store import dataframe_to_table, workbook_store

router = APIRouter(prefix="/api/chisquare", tags=["Chi-Square Tests"])


class ChiSquareRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)


class GofRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str
    observed_col: str = "Observed"
    ratio_col: str = "Ratio"
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)


def _chi2_plot(tcs: float, cv: float, dof: int, p_val: float, title: str):
    max_chi = max(cv, tcs, float(dof) * 2.0, 5.0)
    x = np.linspace(0.01, max_chi * 1.4, 800)
    y = stats.chi2.pdf(x, dof)
    y = np.where(np.isfinite(y), y, 0.0)
    mask = x >= tcs
    return build_shaded_distribution_plot(
        x=x,
        y=y,
        shade_mask=mask,
        x_label="χ² Value",
        y_label="Density",
        title=f"{title} (df = {dof}) — χ² = {tcs:.4f}, p = {p_val:.4f}",
        curve_name=f"χ²(df={dof})",
        vlines=[
            (cv, f"Critical = {cv:.4f}", ACCENT_CYAN),
            (tcs, f"χ² = {tcs:.4f}", ACCENT_PINK),
        ],
    )


@router.post("/independence")
def chi_square_independence(req: ChiSquareRequest):
    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name).copy()
    if df.shape[1] < 2:
        raise HTTPException(status_code=400, detail="Contingency table needs at least 2 columns.")

    if "Chi" in df.columns:
        index_col = "Chi"
    else:
        non_num = list(df.select_dtypes(exclude=["number"]).columns)
        index_col = non_num[0] if non_num else df.columns[0]

    df = df.set_index(index_col)
    num_df = df.apply(pd.to_numeric, errors="coerce")
    if num_df.isna().any().any():
        raise HTTPException(
            status_code=400,
            detail=f"Sheet '{req.sheet_name}' contains non-numeric contingency counts.",
        )

    obc = num_df.to_numpy(dtype=float)
    if (obc < 0).any() or obc.sum() == 0:
        raise HTTPException(status_code=400, detail="Observed counts must be non-negative with a positive sum.")

    tcs, p, dof, exc = stats.chi2_contingency(obc)
    csp = ((obc - exc) ** 2) / exc

    obs_with_totals = num_df.copy()
    obs_with_totals["Total"] = obs_with_totals.sum(axis=1)
    obs_with_totals.loc["Total"] = obs_with_totals.sum(axis=0)

    exp_df = pd.DataFrame(exc, index=num_df.index, columns=num_df.columns)
    parts_df = pd.DataFrame(csp, index=num_df.index, columns=num_df.columns)

    cv = float(stats.chi2.ppf(1.0 - req.alpha, dof))
    figure = _chi2_plot(float(tcs), cv, int(dof), float(p), "Chi-Square Test")

    return {
        "observed_table": dataframe_to_table(obs_with_totals, include_index=True, index_label=str(index_col)),
        "expected_table": dataframe_to_table(exp_df, include_index=True, index_label=str(index_col)),
        "parts_table": dataframe_to_table(parts_df, include_index=True, index_label=str(index_col)),
        "metrics": {
            "Chi-Square Test Statistic": float(tcs),
            "Critical Value": cv,
            "Degrees of Freedom": int(dof),
            "p-Value": float(p),
        },
        "p_value": float(p),
        "reject_null": float(p) < req.alpha,
        "figure": figure,
    }


@router.post("/gof")
def chi_square_gof(req: GofRequest):
    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name).copy()
    if req.observed_col not in df.columns or req.ratio_col not in df.columns:
        raise HTTPException(
            status_code=400,
            detail=f"Sheet '{req.sheet_name}' must contain '{req.observed_col}' and '{req.ratio_col}' columns.",
        )

    obs = pd.to_numeric(df[req.observed_col], errors="coerce").to_numpy(dtype=float)
    rat = pd.to_numeric(df[req.ratio_col], errors="coerce").to_numpy(dtype=float)

    if np.isnan(obs).any() or np.isnan(rat).any():
        raise HTTPException(status_code=400, detail="Observed and Ratio columns must be numeric.")
    if (rat <= 0).any() or obs.sum() <= 0:
        raise HTTPException(status_code=400, detail="Ratios must be positive and total observed count must be > 0.")

    exp = (rat / rat.sum()) * obs.sum()
    csp = ((obs - exp) ** 2) / exp
    tcs = float(csp.sum())
    dof = len(df) - 1
    if dof < 1:
        raise HTTPException(status_code=400, detail="Goodness-of-Fit requires at least 2 categories.")

    p = float(1.0 - stats.chi2.cdf(tcs, dof))
    cv = float(stats.chi2.ppf(1.0 - req.alpha, dof))

    df["Expected"] = exp
    df["Chi-Square"] = csp
    figure = _chi2_plot(tcs, cv, dof, p, "Chi-Square Goodness of Fit")

    return {
        "table": dataframe_to_table(df),
        "metrics": {
            "Chi-Square Test Statistic": tcs,
            "Critical Value": cv,
            "Degrees of Freedom": dof,
            "p-Value": p,
        },
        "p_value": p,
        "reject_null": p < req.alpha,
        "figure": figure,
    }
