"""Workbook upload, sheet inspection, preview, and default Excel download endpoints."""

from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

from backend.services.workbook_store import (
    DOWNLOAD_XLSX_PATH,
    dataframe_to_table,
    workbook_store,
)

router = APIRouter(prefix="/api/workbooks", tags=["Workbooks"])


@router.get("/default")
def get_default_workbook():
    return workbook_store.get_workbook_metadata("default")


@router.get("/download-default")
def download_default_excel():
    if not DOWNLOAD_XLSX_PATH.exists():
        raise HTTPException(status_code=404, detail="Default Excel file not found.")
    return FileResponse(
        path=DOWNLOAD_XLSX_PATH,
        filename="PythonStatsData.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


@router.post("/upload")
async def upload_workbook(file: UploadFile = File(...)):
    filename = file.filename or "uploaded.xlsx"
    if not filename.lower().endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="Please upload a valid .xlsx Excel file.")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    return workbook_store.add_workbook(filename, raw)


@router.get("/{workbook_id}/metadata")
def get_workbook_metadata(workbook_id: str):
    return workbook_store.get_workbook_metadata(workbook_id)


@router.get("/{workbook_id}/sheets/{sheet_name}")
def get_sheet_preview(workbook_id: str, sheet_name: str):
    df = workbook_store.read_sheet(workbook_id, sheet_name)
    return {
        "sheet_name": sheet_name,
        "numeric_columns": [str(c) for c in df.select_dtypes(include=["number"]).columns],
        "categorical_columns": [str(c) for c in df.select_dtypes(exclude=["number"]).columns],
        "table": dataframe_to_table(df),
    }
