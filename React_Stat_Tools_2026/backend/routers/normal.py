"""Normal Distribution Comparator and Normal Probability (z <-> Probability) endpoints."""

from __future__ import annotations

from typing import Literal

import numpy as np
import plotly.graph_objects as go
from fastapi import APIRouter
from pydantic import BaseModel, Field
from scipy.stats import norm

from backend.services.plot_utils import (
    ACCENT_CYAN,
    ACCENT_PINK,
    apply_standard_layout,
    build_shaded_distribution_plot,
    fig_to_dict,
)

router = APIRouter(prefix="/api/normal", tags=["Normal Distribution"])


class CompareNormalRequest(BaseModel):
    mean_a: float = 0.0
    std_a: float = Field(default=1.0, gt=0.0)
    mean_b: float = 1.0
    std_b: float = Field(default=1.0, gt=0.0)


class ZToProbRequest(BaseModel):
    left_z: float = -1.0
    right_z: float = 1.0
    shade_left: bool = False
    shade_center: bool = True
    shade_right: bool = False


class ProbToZRequest(BaseModel):
    probability: float = Field(default=40.0, gt=0.0, lt=100.0)
    shade: Literal["Left", "Center", "Right"] = "Left"


@router.post("/compare")
def compare_normals(req: CompareNormalRequest):
    x_min = min(req.mean_a - 4 * req.std_a, req.mean_b - 4 * req.std_b)
    x_max = max(req.mean_a + 4 * req.std_a, req.mean_b + 4 * req.std_b)
    x = np.linspace(x_min, x_max, 500)

    pdf_a = norm.pdf(x, req.mean_a, req.std_a)
    pdf_b = norm.pdf(x, req.mean_b, req.std_b)
    max_y = float(max(pdf_a.max(), pdf_b.max()))

    q_a = [float(norm.ppf(q, req.mean_a, req.std_a)) for q in (0.25, 0.50, 0.75)]
    q_b = [float(norm.ppf(q, req.mean_b, req.std_b)) for q in (0.25, 0.50, 0.75)]

    fig = go.Figure()
    fig.add_trace(
        go.Scatter(
            x=x,
            y=pdf_a,
            mode="lines",
            name=f"A: μ={req.mean_a}, σ={req.std_a}",
            line=dict(color=ACCENT_CYAN, width=3),
            fill="tozeroy",
            fillcolor="rgba(8, 145, 178, 0.10)",
        )
    )
    fig.add_trace(
        go.Scatter(
            x=x,
            y=pdf_b,
            mode="lines",
            name=f"B: μ={req.mean_b}, σ={req.std_b}",
            line=dict(color=ACCENT_PINK, width=3),
            fill="tozeroy",
            fillcolor="rgba(219, 39, 119, 0.10)",
        )
    )

    quartile_specs = [
        (q_a[0], ACCENT_CYAN, "A Q1", "dot"),
        (q_a[1], ACCENT_CYAN, "A Median", "dash"),
        (q_a[2], ACCENT_CYAN, "A Q3", "dot"),
        (q_b[0], ACCENT_PINK, "B Q1", "dot"),
        (q_b[1], ACCENT_PINK, "B Median", "dash"),
        (q_b[2], ACCENT_PINK, "B Q3", "dot"),
    ]
    for qx, color, label, dash in quartile_specs:
        fig.add_trace(
            go.Scatter(
                x=[qx, qx],
                y=[0.0, max_y],
                mode="lines",
                line=dict(color=color, width=1.4, dash=dash),
                name=label,
            )
        )

    apply_standard_layout(fig, title="Normal Distribution Comparison with Quartiles", height=460)
    fig.update_xaxes(title_text="X")
    fig.update_yaxes(title_text="Probability Density")

    return {
        "figure": fig_to_dict(fig),
        "summary": [
            {
                "Distribution": "Distribution A",
                "Mean (μ)": req.mean_a,
                "Std Dev (σ)": req.std_a,
                "Q1 (25%)": q_a[0],
                "Median (50%)": q_a[1],
                "Q3 (75%)": q_a[2],
                "IQR": q_a[2] - q_a[0],
            },
            {
                "Distribution": "Distribution B",
                "Mean (μ)": req.mean_b,
                "Std Dev (σ)": req.std_b,
                "Q1 (25%)": q_b[0],
                "Median (50%)": q_b[1],
                "Q3 (75%)": q_b[2],
                "IQR": q_b[2] - q_b[0],
            },
        ],
    }


@router.post("/z-to-prob")
def z_to_probability(req: ZToProbRequest):
    lo = min(req.left_z, req.right_z)
    hi = max(req.left_z, req.right_z)
    bound = max(4.0, abs(lo) + 1.0, abs(hi) + 1.0)
    z = np.linspace(-bound, bound, 800)
    y = norm.pdf(z)

    mask = np.zeros_like(z, dtype=bool)
    total_prob = 0.0
    if req.shade_left:
        mask |= z <= lo
        total_prob += float(norm.cdf(lo))
    if req.shade_center:
        mask |= (z >= lo) & (z <= hi)
        total_prob += float(norm.cdf(hi) - norm.cdf(lo))
    if req.shade_right:
        mask |= z >= hi
        total_prob += float(1.0 - norm.cdf(hi))

    vlines = [(lo, f"Left z = {lo:.3f}", ACCENT_CYAN)]
    if hi != lo:
        vlines.append((hi, f"Right z = {hi:.3f}", ACCENT_PINK))

    figure = build_shaded_distribution_plot(
        x=z,
        y=y,
        shade_mask=mask,
        x_label="z-Score",
        y_label="Density",
        title="Standard Normal Distribution (z → Probability)",
        curve_name="Standard Normal N(0, 1)",
        vlines=vlines,
    )

    return {
        "total_probability": total_prob,
        "left_z": lo,
        "right_z": hi,
        "figure": figure,
    }


@router.post("/prob-to-z")
def probability_to_z(req: ProbToZRequest):
    p = req.probability / 100.0
    if req.shade == "Left":
        z_left = float(norm.ppf(p))
        z_right = None
        bound = max(4.0, abs(z_left) + 1.0)
        z = np.linspace(-bound, bound, 800)
        mask = z <= z_left
        vlines = [(z_left, f"z = {z_left:.4f}", ACCENT_PINK)]
    elif req.shade == "Center":
        z_left = float(norm.ppf((1.0 - p) / 2.0))
        z_right = -z_left
        bound = max(4.0, abs(z_right) + 1.0)
        z = np.linspace(-bound, bound, 800)
        mask = (z >= z_left) & (z <= z_right)
        vlines = [
            (z_left, f"Left z = {z_left:.4f}", ACCENT_CYAN),
            (z_right, f"Right z = {z_right:.4f}", ACCENT_PINK),
        ]
    else:  # Right
        z_left = float(norm.ppf(1.0 - p))
        z_right = None
        bound = max(4.0, abs(z_left) + 1.0)
        z = np.linspace(-bound, bound, 800)
        mask = z >= z_left
        vlines = [(z_left, f"z = {z_left:.4f}", ACCENT_PINK)]

    figure = build_shaded_distribution_plot(
        x=z,
        y=norm.pdf(z),
        shade_mask=mask,
        x_label="z-Score",
        y_label="Density",
        title=f"Standard Normal Distribution (Probability {req.probability:.2f}% → z)",
        curve_name="Standard Normal N(0, 1)",
        vlines=vlines,
    )

    return {
        "z_score": z_left,
        "z_left": z_left,
        "z_right": z_right,
        "shade": req.shade,
        "probability": req.probability,
        "figure": figure,
    }
