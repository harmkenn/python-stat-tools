"""Discrete Probabilities endpoints (Excel Discrete, Binomial, Geometric, Poisson)."""

from __future__ import annotations

from typing import Literal

import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from scipy.stats import binom, geom, poisson

from backend.services.plot_utils import PRIMARY_BLUE, ACCENT_PINK, apply_standard_layout, fig_to_dict
from backend.services.workbook_store import dataframe_to_table, workbook_store

router = APIRouter(prefix="/api/discrete", tags=["Discrete Probabilities"])


class DiscreteExcelRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str


class DiscreteDistRequest(BaseModel):
    kind: Literal["binomial", "geometric", "poisson"]
    prob: float = Field(default=0.2, gt=0.0, le=1.0)
    trials: int = Field(default=8, ge=1, le=500)
    hits: int = Field(default=0, ge=0)
    tries: int = Field(default=4, ge=1, le=500)
    lam: float = Field(default=2.0, gt=0.0, le=200.0)
    observed: int = Field(default=4, ge=0, le=500)


@router.post("/excel")
def discrete_from_excel(req: DiscreteExcelRequest):
    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name).copy()
    if not {"X", "Prob(X)"}.issubset(df.columns):
        raise HTTPException(
            status_code=400,
            detail=f"Sheet '{req.sheet_name}' must contain 'X' and 'Prob(X)' columns (and optionally 'Type').",
        )

    if "Type" not in df.columns:
        df["Type"] = "Distribution"

    calc = df[["X", "Prob(X)", "Type"]].dropna().copy()
    calc["MeanPart"] = calc["X"] * calc["Prob(X)"]
    mean_df = calc.groupby("Type", as_index=False)["MeanPart"].sum().rename(columns={"MeanPart": "Mean"})
    merged = pd.merge(calc, mean_df, on="Type")
    merged["VarPart"] = ((merged["X"] - merged["Mean"]) ** 2) * merged["Prob(X)"]
    var_df = merged.groupby("Type", as_index=False)["VarPart"].sum()
    var_df["Std Dev"] = np.sqrt(var_df["VarPart"])
    summary_df = pd.merge(mean_df, var_df[["Type", "Std Dev"]], on="Type")

    n_types = max(1, int(calc["Type"].nunique()))
    fig = px.bar(calc, x="X", y="Prob(X)", facet_row="Type", color="Type")
    apply_standard_layout(fig, title=f"Discrete Probability Distribution ({req.sheet_name})", height=max(400, 230 * n_types))

    return {
        "figure": fig_to_dict(fig),
        "summary_table": dataframe_to_table(summary_df),
        "data_table": dataframe_to_table(df),
    }


@router.post("/distribution")
def discrete_distribution(req: DiscreteDistRequest):
    if req.kind == "binomial":
        x_label = "Hits"
        x_vals = np.arange(0, req.trials + 1)
        pmf = binom.pmf(x_vals, req.trials, req.prob)
        cdf = binom.cdf(x_vals, req.trials, req.prob)
        mean, var = binom.stats(req.trials, req.prob)
        highlight_x = req.hits if 0 <= req.hits <= req.trials else None
        p_eq = float(binom.pmf(req.hits, req.trials, req.prob))
        p_le = float(binom.cdf(req.hits, req.trials, req.prob))
        p_ge = float(1.0 - binom.cdf(req.hits - 1, req.trials, req.prob)) if req.hits > 0 else 1.0
        title = f"Binomial Distribution (n = {req.trials}, p = {req.prob})"

    elif req.kind == "geometric":
        x_label = "Tries"
        max_x = min(300, max(req.tries + 1, int(req.tries + 6.0 / req.prob)))
        x_vals = np.arange(0, max_x)
        pmf = geom.pmf(x_vals, req.prob)
        cdf = geom.cdf(x_vals, req.prob)
        mean, var = geom.stats(req.prob)
        highlight_x = req.tries if 0 <= req.tries < max_x else None
        p_eq = float(geom.pmf(req.tries, req.prob))
        p_le = float(geom.cdf(req.tries, req.prob))
        p_ge = float(1.0 - geom.cdf(req.tries - 1, req.prob)) if req.tries > 0 else 1.0
        title = f"Geometric Distribution (p = {req.prob})"

    else:  # poisson
        x_label = "Hits"
        max_x = min(300, max(req.observed + 1, int(req.observed + 2.0 * req.lam) + 1))
        x_vals = np.arange(0, max_x)
        pmf = poisson.pmf(x_vals, req.lam)
        cdf = poisson.cdf(x_vals, req.lam)
        mean, var = poisson.stats(req.lam)
        highlight_x = req.observed if 0 <= req.observed < max_x else None
        p_eq = float(poisson.pmf(req.observed, req.lam))
        p_le = float(poisson.cdf(req.observed, req.lam))
        p_ge = float(1.0 - poisson.cdf(req.observed - 1, req.lam)) if req.observed > 0 else 1.0
        title = f"Poisson Distribution (λ = {req.lam})"

    colors = [ACCENT_PINK if (highlight_x is not None and int(x) == highlight_x) else PRIMARY_BLUE for x in x_vals]
    fig = go.Figure(
        data=[
            go.Bar(
                x=x_vals,
                y=pmf,
                marker_color=colors,
                hovertemplate=f"{x_label}: %{{x}}<br>PMF: %{{y:.6f}}<extra></extra>",
            )
        ]
    )
    apply_standard_layout(fig, title=title)
    fig.update_xaxes(title_text=x_label)
    fig.update_yaxes(title_text="Probability (PMF)")

    table_df = pd.DataFrame({x_label: x_vals, "PMF": pmf, "CDF": cdf})

    return {
        "figure": fig_to_dict(fig),
        "table": dataframe_to_table(table_df),
        "mean": float(mean),
        "std_dev": float(np.sqrt(var)),
        "highlight_k": highlight_x,
        "p_exact": p_eq,
        "p_at_most": p_le,
        "p_at_least": p_ge,
    }
