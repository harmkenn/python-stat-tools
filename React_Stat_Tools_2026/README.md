# React Stat Tools 2026

Modern **React + TypeScript + Vite** frontend backed by a **Python + FastAPI** statistical engine (`pandas`, `numpy`, `scipy`, `statsmodels`, `openpyxl`, `plotly`).

All 11 modules from `Python_Stat_Tools_2025` are included:
1. Quantitative Stat Data (Histogram, Boxplot & Dotplot, Interactive QQ-Plot with 95% CI, Scatterplot + OLS)
2. Discrete Probabilities (Excel Discrete, Binomial, Geometric, Poisson)
3. Compare Normals (Overlaid PDFs + Quartile lines)
4. Normal Probabilities (`z → Probability` and `Probability → z`)
5. Proportion Tests (One Proportion & Two Proportions)
6. T Probability (`t → Probability` and `Probability → t` with Standard Normal comparison)
7. All T Tests (One Sample Data/Stats, Paired Sample Data, Two Sample Data/Stats)
8. Chi-Square Tests (Independence/Homogeneity & Goodness of Fit)
9. Linear Regression (OLS, Residual QQ-Plot, Shapiro-Wilk, Slope CI, Prediction & Mean CIs)
10. ANOVA Tests (Raw Data & Summary Statistics)
11. Data Analysis (Excel Data Visualizer with auto chart selection & filtering)

## Quick Start (Single-Server Production Mode)

```powershell
# 1. Install Python dependencies
cd React_Stat_Tools_2026
pip install -r requirements.txt

# 2. Build the React frontend (only needed after frontend changes)
cd frontend
npm.cmd install
npm.cmd run build
cd ..

# 3. Run the unified FastAPI server (serves both /api/* and the React UI)
python run.py
```

Open **http://127.0.0.1:8000** in your browser (interactive API docs at **http://127.0.0.1:8000/docs**).

## Development Mode (Hot Reload)

Run two terminals:
- **Backend:** `cd React_Stat_Tools_2026 && python -m uvicorn backend.main:app --reload --port 8000`
- **Frontend:** `cd React_Stat_Tools_2026/frontend && npm.cmd run dev` (opens on **http://localhost:5173** and proxies `/api` to port 8000)
