"""Plotly figure helpers and interactive statistical charts (including QQ-Plot with 95% CI)."""

from __future__ import annotations

import json
from typing import Any

import numpy as np
import plotly.graph_objects as go
from scipy import stats


PRIMARY_BLUE = "#2563eb"
ACCENT_CYAN = "#0891b2"
ACCENT_PINK = "#db2777"
ACCENT_FILL = "rgba(37, 99, 235, 0.28)"
CI_BAND_FILL = "rgba(37, 99, 235, 0.14)"
MUTED_SLATE = "#94a3b8"


def apply_standard_layout(fig: go.Figure, title: str | None = None, height: int = 420) -> go.Figure:
    """Apply consistent, crisp styling to all Plotly figures."""
    layout_kwargs: dict[str, Any] = {
        "template": "plotly_white",
        "height": height,
        "margin": dict(l=52, r=24, t=52 if title else 28, b=48),
        "font": dict(family="Inter, system-ui, -apple-system, sans-serif", size=12, color="#1e293b"),
        "paper_bgcolor": "rgba(0,0,0,0)",
        "plot_bgcolor": "#ffffff",
        "hovermode": "closest",
    }
    if title:
        layout_kwargs["title"] = dict(text=title, x=0.02, font=dict(size=15, color="#0f172a"))
    fig.update_layout(**layout_kwargs)
    fig.update_xaxes(showgrid=True, gridcolor="#f1f5f9", zerolinecolor="#cbd5e1")
    fig.update_yaxes(showgrid=True, gridcolor="#f1f5f9", zerolinecolor="#cbd5e1")
    return fig


def fig_to_dict(fig: go.Figure) -> dict[str, Any]:
    """Safely convert a Plotly Figure to a JSON-compatible dictionary."""
    return json.loads(fig.to_json())


def build_qq_plot(
    values: np.ndarray | list[float],
    title: str = "Normal Q-Q Plot with 95% Confidence Band",
    confidence: float = 0.95,
) -> tuple[dict[str, Any], float | None, float | None]:
    """Build an interactive Plotly normal QQ-plot with 95% CI bands + Shapiro-Wilk test.

    Returns (plotly_figure_dict, shapiro_stat, shapiro_p_value).
    """
    arr = np.asarray(values, dtype=float)
    arr = arr[np.isfinite(arr)]
    n = len(arr)

    if n < 3:
        fig = go.Figure()
        fig.add_annotation(
            text="At least 3 numeric observations are required for a Q-Q plot.",
            xref="paper",
            yref="paper",
            x=0.5,
            y=0.5,
            showarrow=False,
        )
        apply_standard_layout(fig, title=title)
        return fig_to_dict(fig), None, None

    sample_q = np.sort(arr)
    probs = (np.arange(1, n + 1) - 0.5) / n
    theoretical_q = stats.norm.ppf(probs)

    slope, intercept, _, _, _ = stats.linregress(theoretical_q, sample_q)
    fit_line = intercept + slope * theoretical_q

    # Order-statistic pointwise confidence envelope matching pingouin.qqplot
    z_crit = stats.norm.ppf(1.0 - (1.0 - confidence) / 2.0)
    pdf_vals = stats.norm.pdf(theoretical_q)
    se = (slope / pdf_vals) * np.sqrt(probs * (1.0 - probs) / n)
    upper = fit_line + z_crit * se
    lower = fit_line - z_crit * se

    fig = go.Figure()

    # Confidence band (upper then lower with tonexty)
    fig.add_trace(
        go.Scatter(
            x=theoretical_q,
            y=upper,
            mode="lines",
            line=dict(width=0),
            showlegend=False,
            hoverinfo="skip",
            name="Upper 95% CI",
        )
    )
    fig.add_trace(
        go.Scatter(
            x=theoretical_q,
            y=lower,
            mode="lines",
            line=dict(width=0),
            fill="tonexty",
            fillcolor=CI_BAND_FILL,
            name=f"{int(confidence * 100)}% Confidence Band",
            hoverinfo="skip",
        )
    )

    # Reference line
    fig.add_trace(
        go.Scatter(
            x=theoretical_q,
            y=fit_line,
            mode="lines",
            line=dict(color=ACCENT_PINK, width=2, dash="dash"),
            name="Reference Line",
            hoverinfo="skip",
        )
    )

    # Sample points
    fig.add_trace(
        go.Scatter(
            x=theoretical_q,
            y=sample_q,
            mode="markers",
            marker=dict(color=PRIMARY_BLUE, size=7, line=dict(color="#ffffff", width=1)),
            name="Sample Quantiles",
            hovertemplate="Theoretical: %{x:.3f}<br>Sample: %{y:.3f}<extra></extra>",
        )
    )

    apply_standard_layout(fig, title=title)
    fig.update_xaxes(title_text="Theoretical Quantiles")
    fig.update_yaxes(title_text="Sample Quantiles")

    shapiro_res = stats.shapiro(arr)
    return fig_to_dict(fig), float(shapiro_res.statistic), float(shapiro_res.pvalue)


def build_shaded_distribution_plot(
    x: np.ndarray,
    y: np.ndarray,
    shade_mask: np.ndarray,
    x_label: str,
    y_label: str = "Density",
    title: str | None = None,
    reference_y: np.ndarray | None = None,
    reference_name: str = "Standard Normal",
    curve_name: str = "Distribution",
    vlines: list[tuple[float, str, str]] | None = None,
) -> dict[str, Any]:
    """Build a crisp shaded probability density curve with optional reference curve & vertical markers."""
    fig = go.Figure()

    if reference_y is not None:
        fig.add_trace(
            go.Scatter(
                x=x,
                y=reference_y,
                mode="lines",
                name=reference_name,
                line=dict(color=MUTED_SLATE, width=1.8, dash="dash"),
            )
        )

    # Shaded regions (split into contiguous runs so disconnected two-tail shading doesn't bridge across center)
    mask = np.asarray(shade_mask, dtype=bool)
    padded = np.concatenate(([False], mask, [False]))
    starts = np.where(~padded[:-1] & padded[1:])[0]
    ends = np.where(padded[:-1] & ~padded[1:])[0]

    for idx, (s, e) in enumerate(zip(starts, ends)):
        xs = x[s:e]
        ys = y[s:e]
        if len(xs) == 0:
            continue
        fig.add_trace(
            go.Scatter(
                x=np.concatenate(([xs[0]], xs, [xs[-1]])),
                y=np.concatenate(([0.0], ys, [0.0])),
                mode="lines",
                line=dict(width=0),
                fill="toself",
                fillcolor=ACCENT_FILL,
                name="Shaded Area" if idx == 0 else None,
                showlegend=(idx == 0),
                hoverinfo="skip",
            )
        )

    # Main PDF curve on top
    fig.add_trace(
        go.Scatter(
            x=x,
            y=y,
            mode="lines",
            name=curve_name,
            line=dict(color=PRIMARY_BLUE, width=2.5),
            hovertemplate=f"{x_label}: %{{x:.3f}}<br>{y_label}: %{{y:.4f}}<extra></extra>",
        )
    )

    if vlines:
        y_max = float(np.nanmax(y)) if len(y) else 1.0
        for vx, label, color in vlines:
            if np.isfinite(vx) and float(x.min()) <= vx <= float(x.max()):
                fig.add_trace(
                    go.Scatter(
                        x=[vx, vx],
                        y=[0.0, y_max * 1.04],
                        mode="lines",
                        name=label,
                        line=dict(color=color, width=1.8, dash="dot"),
                    )
                )

    apply_standard_layout(fig, title=title)
    fig.update_xaxes(title_text=x_label)
    fig.update_yaxes(title_text=y_label)
    return fig_to_dict(fig)
