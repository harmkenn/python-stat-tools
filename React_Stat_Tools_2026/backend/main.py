"""Main FastAPI application for React Stat Tools 2026."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.routers import (
    anova,
    chisquare,
    data_analysis,
    discrete,
    normal,
    proportions,
    quant,
    regression,
    t_tools,
    workbooks,
)

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"

app = FastAPI(
    title="REACT Stat Tools 2026 API",
    description="FastAPI statistical backend powering the React Stat Tools 2026 frontend.",
    version="2026.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(workbooks.router)
app.include_router(quant.router)
app.include_router(discrete.router)
app.include_router(normal.router)
app.include_router(proportions.router)
app.include_router(t_tools.router)
app.include_router(chisquare.router)
app.include_router(regression.router)
app.include_router(anova.router)
app.include_router(data_analysis.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "app": "React Stat Tools 2026"}


# Serve built React frontend in production if frontend/dist exists
if (FRONTEND_DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str):
    if FRONTEND_DIST.exists():
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        index_html = FRONTEND_DIST / "index.html"
        if index_html.exists():
            return FileResponse(index_html)
    return {
        "message": "Backend API is running. Build the React frontend (`npm run build` in frontend/) or open the Vite dev server on http://localhost:5173.",
        "docs": "/docs",
    }
