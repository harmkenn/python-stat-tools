"""Student t Probability calculator and All T-Tests (One Sample, Paired, Two Sample)."""

from __future__ import annotations

import math
from typing import Literal

import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from scipy import stats

from backend.services.plot_utils import (
    ACCENT_CYAN,
    ACCENT_PINK,
    build_qq_plot,
    build_shaded_distribution_plot,
)
from backend.services.workbook_store import dataframe_to_table, workbook_store

router = APIRouter(prefix="/api/t", tags=["Student t & T-Tests"])

TailType = Literal["Left Tail", "Two Tails", "Right Tail"]


class TToProbRequest(BaseModel):
    left_t: float = -1.0
    right_t: float = 1.0
    df: float = Field(default=2.0, gt=0.0)
    shade_left: bool = False
    shade_center: bool = True
    shade_right: bool = False


class ProbToTRequest(BaseModel):
    probability: float = Field(default=40.0, gt=0.0, lt=100.0)
    df: float = Field(default=2.0, gt=0.0)
    shade: Literal["Left", "Center", "Right"] = "Left"


class OneSampleDataRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str
    quant_col: str
    cat_col: str | None = None
    category: str | None = None
    null_hypothesis: float = 67.0
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)
    tail: TailType = "Left Tail"


class OneSampleStatsRequest(BaseModel):
    n: int = Field(default=12, ge=2)
    x_bar: float = 3.7
    s: float = Field(default=1.2, gt=0.0)
    null_hypothesis: float = 4.0
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)
    tail: TailType = "Left Tail"


class PairedDataRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str
    before_col: str
    after_col: str
    cat_col: str | None = None
    category: str | None = None
    null_hypothesis: float = -2.0
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)
    tail: TailType = "Left Tail"


class TwoSampleDataRequest(BaseModel):
    workbook_id: str = "default"
    sheet_name: str
    quant_col: str
    cat_col: str
    group1: str
    group2: str
    null_hypothesis: float = 0.0
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)
    tail: TailType = "Left Tail"
    equal_variances: bool = False


class TwoSampleStatsRequest(BaseModel):
    n1: int = Field(default=12, ge=2)
    x_bar1: float = 3.7
    s1: float = Field(default=1.2, gt=0.0)
    n2: int = Field(default=13, ge=2)
    x_bar2: float = 3.5
    s2: float = Field(default=1.0, gt=0.0)
    null_hypothesis: float = 0.0
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)
    tail: TailType = "Left Tail"
    equal_variances: bool = False


def _run_t_tail_inference(
    estimate: float,
    sem: float,
    df: float,
    null_hypothesis: float,
    alpha: float,
    tail: TailType,
    title_prefix: str,
):
    if sem <= 0.0 or not math.isfinite(sem):
        raise HTTPException(status_code=400, detail="Standard error must be positive.")

    ts = (estimate - null_hypothesis) / sem
    bound = max(5.0, abs(ts) + 1.5)
    t_grid = np.linspace(-bound, bound, 800)
    ty = stats.t.pdf(t_grid, df)

    if tail == "Left Tail":
        p_value = float(stats.t.cdf(ts, df))
        cv = float(stats.t.ppf(alpha, df))
        c_level = 1.0 - 2.0 * alpha
        mask = t_grid <= ts
    elif tail == "Two Tails":
        p_value = float(2.0 * stats.t.cdf(-abs(ts), df))
        cv = float(abs(stats.t.ppf(alpha / 2.0, df)))
        c_level = 1.0 - alpha
        mask = (t_grid <= -abs(ts)) | (t_grid >= abs(ts))
    else:
        p_value = float(1.0 - stats.t.cdf(ts, df))
        cv = float(stats.t.ppf(1.0 - alpha, df))
        c_level = 1.0 - 2.0 * alpha
        mask = t_grid >= ts

    me = abs(cv) * sem
    ci_lower = estimate - me
    ci_upper = estimate + me

    figure = build_shaded_distribution_plot(
        x=t_grid,
        y=ty,
        shade_mask=mask,
        x_label="t-Score",
        y_label="Density",
        title=f"{title_prefix} ({tail}, df = {df:.2f}) — t = {ts:.4f}, p = {p_value:.4f}",
        curve_name=f"t(df={df:.2f})",
        vlines=[(ts, f"t = {ts:.4f}", ACCENT_PINK)],
    )

    return {
        "df": float(df),
        "sem": float(sem),
        "cv": float(cv),
        "me": float(me),
        "t_score": float(ts),
        "p_value": p_value,
        "c_level": float(c_level),
        "ci_level_percent": round(100.0 * c_level, 4),
        "ci_lower": float(ci_lower),
        "ci_upper": float(ci_upper),
        "reject_null": p_value < alpha,
        "figure": figure,
    }


@router.post("/t-to-prob")
def t_to_probability(req: TToProbRequest):
    lo = min(req.left_t, req.right_t)
    hi = max(req.left_t, req.right_t)
    bound = max(5.0, abs(lo) + 1.0, abs(hi) + 1.0)
    t_grid = np.linspace(-bound, bound, 800)
    ny = stats.norm.pdf(t_grid)
    ty = stats.t.pdf(t_grid, req.df)

    mask = np.zeros_like(t_grid, dtype=bool)
    total_prob = 0.0
    if req.shade_left:
        mask |= t_grid <= lo
        total_prob += float(stats.t.cdf(lo, req.df))
    if req.shade_center:
        mask |= (t_grid >= lo) & (t_grid <= hi)
        total_prob += float(stats.t.cdf(hi, req.df) - stats.t.cdf(lo, req.df))
    if req.shade_right:
        mask |= t_grid >= hi
        total_prob += float(1.0 - stats.t.cdf(hi, req.df))

    vlines = [(lo, f"Left t = {lo:.3f}", ACCENT_CYAN)]
    if hi != lo:
        vlines.append((hi, f"Right t = {hi:.3f}", ACCENT_PINK))

    figure = build_shaded_distribution_plot(
        x=t_grid,
        y=ty,
        shade_mask=mask,
        x_label="t-Score",
        y_label="Density",
        title=f"Student's t Distribution (df = {req.df:g}) — t → Probability",
        reference_y=ny,
        reference_name="Standard Normal (dashed)",
        curve_name=f"Student's t (df={req.df:g})",
        vlines=vlines,
    )

    return {
        "total_probability": total_prob,
        "left_t": lo,
        "right_t": hi,
        "df": req.df,
        "figure": figure,
    }


@router.post("/prob-to-t")
def probability_to_t(req: ProbToTRequest):
    p = req.probability / 100.0
    if req.shade == "Left":
        t_left = float(stats.t.ppf(p, req.df))
        t_right = None
        bound = max(5.0, abs(t_left) + 1.0)
        t_grid = np.linspace(-bound, bound, 800)
        mask = t_grid <= t_left
        vlines = [(t_left, f"t = {t_left:.4f}", ACCENT_PINK)]
    elif req.shade == "Center":
        t_left = float(stats.t.ppf((1.0 - p) / 2.0, req.df))
        t_right = -t_left
        bound = max(5.0, abs(t_right) + 1.0)
        t_grid = np.linspace(-bound, bound, 800)
        mask = (t_grid >= t_left) & (t_grid <= t_right)
        vlines = [
            (t_left, f"Left t = {t_left:.4f}", ACCENT_CYAN),
            (t_right, f"Right t = {t_right:.4f}", ACCENT_PINK),
        ]
    else:
        t_left = float(stats.t.ppf(1.0 - p, req.df))
        t_right = None
        bound = max(5.0, abs(t_left) + 1.0)
        t_grid = np.linspace(-bound, bound, 800)
        mask = t_grid >= t_left
        vlines = [(t_left, f"t = {t_left:.4f}", ACCENT_PINK)]

    figure = build_shaded_distribution_plot(
        x=t_grid,
        y=stats.t.pdf(t_grid, req.df),
        shade_mask=mask,
        x_label="t-Score",
        y_label="Density",
        title=f"Student's t Distribution (df = {req.df:g}, {req.probability:.2f}% → t)",
        reference_y=stats.norm.pdf(t_grid),
        reference_name="Standard Normal (dashed)",
        curve_name=f"Student's t (df={req.df:g})",
        vlines=vlines,
    )

    return {
        "t_score": t_left,
        "t_left": t_left,
        "t_right": t_right,
        "df": req.df,
        "shade": req.shade,
        "figure": figure,
    }


@router.post("/one-sample-data")
def one_sample_data(req: OneSampleDataRequest):
    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name)
    if req.quant_col not in df.columns:
        raise HTTPException(status_code=400, detail=f"Column '{req.quant_col}' not found.")

    if req.cat_col and req.cat_col in df.columns and req.category is not None:
        subset_df = df[df[req.cat_col].astype(str) == str(req.category)]
        label = f"{req.quant_col} ({req.cat_col} = {req.category})"
    else:
        subset_df = df
        label = req.quant_col

    series = pd.to_numeric(subset_df[req.quant_col], errors="coerce").dropna()
    n = int(len(series))
    if n < 2:
        raise HTTPException(status_code=400, detail="At least 2 numeric observations are required.")

    x_bar = float(series.mean())
    s = float(series.std(ddof=1))
    sem = s / math.sqrt(n)
    res = _run_t_tail_inference(x_bar, sem, n - 1, req.null_hypothesis, req.alpha, req.tail, "One-Sample T-Test")
    qq_fig, shapiro_stat, shapiro_p = build_qq_plot(series.to_numpy(), title=f"Q-Q Plot: {label}")

    desc_df = series.describe().to_frame(name=req.quant_col)

    return {
        "label": label,
        "describe_table": dataframe_to_table(desc_df, include_index=True, index_label="Statistic"),
        "qq_figure": qq_fig,
        "shapiro_stat": shapiro_stat,
        "shapiro_p": shapiro_p,
        "metrics": {
            "n": n,
            "df": res["df"],
            "x-bar": x_bar,
            "s": s,
            "SEM": res["sem"],
            "CV t*": res["cv"],
            "ME": res["me"],
            "t-Score": res["t_score"],
            "p-Value": res["p_value"],
        },
        **res,
    }


@router.post("/one-sample-stats")
def one_sample_stats(req: OneSampleStatsRequest):
    sem = req.s / math.sqrt(req.n)
    res = _run_t_tail_inference(req.x_bar, sem, req.n - 1, req.null_hypothesis, req.alpha, req.tail, "One-Sample T-Test")
    return {
        "metrics": {
            "n": req.n,
            "df": res["df"],
            "x-bar": req.x_bar,
            "s": req.s,
            "SEM": res["sem"],
            "CV t*": res["cv"],
            "ME": res["me"],
            "t-Score": res["t_score"],
            "p-Value": res["p_value"],
        },
        **res,
    }


@router.post("/paired-data")
def paired_sample_data(req: PairedDataRequest):
    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name).copy()
    if req.before_col not in df.columns or req.after_col not in df.columns:
        raise HTTPException(status_code=400, detail="Selected Before/After columns were not found.")

    df["After-Before"] = pd.to_numeric(df[req.after_col], errors="coerce") - pd.to_numeric(df[req.before_col], errors="coerce")

    if req.cat_col and req.cat_col in df.columns and req.category is not None:
        subset_df = df[df[req.cat_col].astype(str) == str(req.category)]
        label = f"{req.after_col} - {req.before_col} ({req.cat_col} = {req.category})"
    else:
        subset_df = df
        label = f"{req.after_col} - {req.before_col}"

    series = subset_df["After-Before"].dropna()
    n = int(len(series))
    if n < 2:
        raise HTTPException(status_code=400, detail="At least 2 paired differences are required.")

    x_bar = float(series.mean())
    s = float(series.std(ddof=1))
    sem = s / math.sqrt(n)
    res = _run_t_tail_inference(x_bar, sem, n - 1, req.null_hypothesis, req.alpha, req.tail, "Paired T-Test")
    qq_fig, shapiro_stat, shapiro_p = build_qq_plot(series.to_numpy(), title=f"Q-Q Plot: {label}")
    desc_df = series.describe().to_frame(name="After-Before")

    return {
        "label": label,
        "data_table": dataframe_to_table(df),
        "describe_table": dataframe_to_table(desc_df, include_index=True, index_label="Statistic"),
        "qq_figure": qq_fig,
        "shapiro_stat": shapiro_stat,
        "shapiro_p": shapiro_p,
        "metrics": {
            "n": n,
            "df": res["df"],
            "x-bar (diff)": x_bar,
            "s (diff)": s,
            "SEM": res["sem"],
            "CV t*": res["cv"],
            "ME": res["me"],
            "t-Score": res["t_score"],
            "p-Value": res["p_value"],
        },
        **res,
    }


def _two_sample_core(
    n1: int,
    x_bar1: float,
    s1: float,
    n2: int,
    x_bar2: float,
    s2: float,
    null_hypothesis: float,
    alpha: float,
    tail: TailType,
    equal_variances: bool,
    comparison_label: str,
):
    if n1 < 2 or n2 < 2:
        raise HTTPException(status_code=400, detail="Each group needs at least 2 observations.")
    if s1 <= 0 or s2 <= 0:
        raise HTTPException(status_code=400, detail="Standard deviations must be greater than zero.")

    xbard = x_bar1 - x_bar2
    if equal_variances:
        df = float(n1 + n2 - 2)
        sp_sq = ((n1 - 1) * (s1**2) + (n2 - 1) * (s2**2)) / df
        sem = math.sqrt(sp_sq * (1.0 / n1 + 1.0 / n2))
    else:
        se1_sq = (s1**2) / n1
        se2_sq = (s2**2) / n2
        sem = math.sqrt(se1_sq + se2_sq)
        df = float((se1_sq + se2_sq) ** 2 / ((se1_sq**2) / (n1 - 1) + (se2_sq**2) / (n2 - 1)))

    res = _run_t_tail_inference(xbard, sem, df, null_hypothesis, alpha, tail, f"Two-Sample T-Test ({comparison_label})")
    return {
        "comparison": comparison_label,
        "metrics": {
            "df": res["df"],
            "x-bar diff": xbard,
            "SEM": res["sem"],
            "CV t*": res["cv"],
            "ME": res["me"],
            "t-Score": res["t_score"],
            "p-Value": res["p_value"],
        },
        **res,
    }


@router.post("/two-sample-data")
def two_sample_data(req: TwoSampleDataRequest):
    if req.group1 == req.group2:
        raise HTTPException(status_code=400, detail="Please select two different groups.")

    df = workbook_store.read_sheet(req.workbook_id, req.sheet_name)
    if req.quant_col not in df.columns or req.cat_col not in df.columns:
        raise HTTPException(status_code=400, detail="Selected variable or category column not found.")

    gp1 = pd.to_numeric(df[df[req.cat_col].astype(str) == str(req.group1)][req.quant_col], errors="coerce").dropna()
    gp2 = pd.to_numeric(df[df[req.cat_col].astype(str) == str(req.group2)][req.quant_col], errors="coerce").dropna()

    n1, n2 = int(len(gp1)), int(len(gp2))
    if n1 < 2 or n2 < 2:
        raise HTTPException(status_code=400, detail="Both groups must have at least 2 numeric observations.")

    desc_df = pd.DataFrame({str(req.group1): gp1.describe(), str(req.group2): gp2.describe()})
    qq1, shap1_stat, shap1_p = build_qq_plot(gp1.to_numpy(), title=f"Q-Q Plot: {req.group1} ({req.quant_col})")
    qq2, shap2_stat, shap2_p = build_qq_plot(gp2.to_numpy(), title=f"Q-Q Plot: {req.group2} ({req.quant_col})")

    core = _two_sample_core(
        n1=n1,
        x_bar1=float(gp1.mean()),
        s1=float(gp1.std(ddof=1)),
        n2=n2,
        x_bar2=float(gp2.mean()),
        s2=float(gp2.std(ddof=1)),
        null_hypothesis=req.null_hypothesis,
        alpha=req.alpha,
        tail=req.tail,
        equal_variances=req.equal_variances,
        comparison_label=f"{req.group1} - {req.group2}",
    )

    return {
        "describe_table": dataframe_to_table(desc_df, include_index=True, index_label="Statistic"),
        "group1_qq": {"figure": qq1, "shapiro_stat": shap1_stat, "shapiro_p": shap1_p, "name": req.group1},
        "group2_qq": {"figure": qq2, "shapiro_stat": shap2_stat, "shapiro_p": shap2_p, "name": req.group2},
        **core,
    }


@router.post("/two-sample-stats")
def two_sample_stats(req: TwoSampleStatsRequest):
    return _two_sample_core(
        n1=req.n1,
        x_bar1=req.x_bar1,
        s1=req.s1,
        n2=req.n2,
        x_bar2=req.x_bar2,
        s2=req.s2,
        null_hypothesis=req.null_hypothesis,
        alpha=req.alpha,
        tail=req.tail,
        equal_variances=req.equal_variances,
        comparison_label="Sample 1 - Sample 2",
    )
