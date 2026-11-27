"""One-Proportion and Two-Proportion z-test & confidence interval endpoints."""

from __future__ import annotations

import math
from typing import Literal

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from scipy.stats import norm

from backend.services.plot_utils import ACCENT_PINK, build_shaded_distribution_plot

router = APIRouter(prefix="/api/proportions", tags=["Proportion Tests"])

TailType = Literal["Left Tail", "Two Tails", "Right Tail"]


class OnePropRequest(BaseModel):
    x: int = Field(default=20, ge=0)
    n: int = Field(default=25, gt=0)
    null_p: float = Field(default=0.7, gt=0.0, lt=1.0)
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)
    tail: TailType = "Left Tail"


class TwoPropRequest(BaseModel):
    x1: int = Field(default=20, ge=0)
    n1: int = Field(default=25, gt=0)
    x2: int = Field(default=30, ge=0)
    n2: int = Field(default=50, gt=0)
    alpha: float = Field(default=0.05, gt=0.0, lt=0.5)
    tail: TailType = "Left Tail"


def _compute_z_tail(zscore: float, alpha: float, tail: TailType):
    bound = max(4.0, abs(zscore) + 1.0)
    z = np.linspace(-bound, bound, 800)
    y = norm.pdf(z)

    if tail == "Left Tail":
        p_value = float(norm.cdf(zscore))
        cz = float(norm.ppf(alpha))
        cv_display = f"{cz:.4f}"
        c_level = 1.0 - 2.0 * alpha
        mask = z <= zscore
    elif tail == "Two Tails":
        p_value = float(2.0 * (1.0 - norm.cdf(abs(zscore))))
        cz = float(abs(norm.ppf(alpha / 2.0)))
        cv_display = f"±{cz:.4f}"
        c_level = 1.0 - alpha
        mask = (z <= -abs(zscore)) | (z >= abs(zscore))
    else:
        p_value = float(1.0 - norm.cdf(zscore))
        cz = float(-norm.ppf(alpha))
        cv_display = f"{cz:.4f}"
        c_level = 1.0 - 2.0 * alpha
        mask = z >= zscore

    figure = build_shaded_distribution_plot(
        x=z,
        y=y,
        shade_mask=mask,
        x_label="z-Score",
        y_label="Density",
        title=f"Proportion Test ({tail}) — z = {zscore:.4f}, p = {p_value:.4f}",
        curve_name="Standard Normal N(0, 1)",
        vlines=[(zscore, f"z = {zscore:.4f}", ACCENT_PINK)],
    )
    return p_value, cz, cv_display, c_level, figure


@router.post("/one")
def one_proportion(req: OnePropRequest):
    if req.x > req.n:
        raise HTTPException(status_code=400, detail="Hits (x) cannot exceed Tries (n).")

    p_hat = req.x / req.n
    tsd = math.sqrt(req.null_p * (1.0 - req.null_p) / req.n)
    cise = math.sqrt(p_hat * (1.0 - p_hat) / req.n)
    zscore = (p_hat - req.null_p) / tsd

    p_value, cz, cv_display, c_level, figure = _compute_z_tail(zscore, req.alpha, req.tail)
    me = abs(cz) * cise
    ci_lower = p_hat - me
    ci_upper = p_hat + me

    return {
        "metrics": {
            "p-Hat": p_hat,
            "z-Score": zscore,
            "p-Value": p_value,
            "CV z*": cv_display,
            "Test SD": tsd,
            "C-Level": c_level,
            "CI SE": cise,
            "ME": f"±{me:.6f}",
        },
        "ci_level_percent": round(100.0 * c_level, 4),
        "ci_lower": ci_lower,
        "ci_upper": ci_upper,
        "p_value": p_value,
        "reject_null": p_value < req.alpha,
        "figure": figure,
    }


@router.post("/two")
def two_proportions(req: TwoPropRequest):
    if req.x1 > req.n1 or req.x2 > req.n2:
        raise HTTPException(status_code=400, detail="Hits cannot exceed Tries for either sample.")

    p_hat1 = req.x1 / req.n1
    p_hat2 = req.x2 / req.n2
    pp_hat = (req.x1 + req.x2) / (req.n1 + req.n2)
    dp_hat = p_hat1 - p_hat2

    if pp_hat <= 0.0 or pp_hat >= 1.0:
        raise HTTPException(status_code=400, detail="Pooled proportion is 0 or 1; test standard deviation is 0.")

    tsd = math.sqrt(pp_hat * (1.0 - pp_hat) * (1.0 / req.n1 + 1.0 / req.n2))
    cise = math.sqrt(p_hat1 * (1.0 - p_hat1) / req.n1 + p_hat2 * (1.0 - p_hat2) / req.n2)
    zscore = dp_hat / tsd

    p_value, cz, cv_display, c_level, figure = _compute_z_tail(zscore, req.alpha, req.tail)
    me = abs(cz) * cise
    ci_lower = dp_hat - me
    ci_upper = dp_hat + me

    return {
        "metrics": {
            "p-Hat 1": p_hat1,
            "p-Hat 2": p_hat2,
            "Pooled p-Hat": pp_hat,
            "Diff p-Hat": dp_hat,
            "z-Score": zscore,
            "p-Value": p_value,
            "CV z*": cv_display,
            "Test SD": tsd,
            "C-Level": c_level,
            "CI SE": cise,
            "ME": f"±{me:.6f}",
        },
        "ci_level_percent": round(100.0 * c_level, 4),
        "ci_lower": ci_lower,
        "ci_upper": ci_upper,
        "p_value": p_value,
        "reject_null": p_value < req.alpha,
        "figure": figure,
    }
