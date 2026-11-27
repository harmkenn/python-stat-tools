"""Entry point to run React Stat Tools 2026 (FastAPI backend + built React frontend)."""

import os
import uvicorn


if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "8000"))
    reload_enabled = os.environ.get("RELOAD", "0") == "1"
    uvicorn.run("backend.main:app", host=host, port=port, reload=reload_enabled)
