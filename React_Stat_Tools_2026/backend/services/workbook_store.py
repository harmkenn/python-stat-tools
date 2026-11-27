"""In-memory workbook store for Default.xlsx and user-uploaded Excel files."""

from __future__ import annotations

from collections import OrderedDict
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from typing import Any
import uuid

import numpy as np
import pandas as pd
from fastapi import HTTPException

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
DEFAULT_XLSX_PATH = DATA_DIR / "Default.xlsx"
DOWNLOAD_XLSX_PATH = DATA_DIR / "PythonStatsData.xlsx"

MAX_STORED_WORKBOOKS = 20


@dataclass
class WorkbookEntry:
    workbook_id: str
    filename: str
    raw_bytes: bytes | None = None
    file_path: Path | None = None


class WorkbookStore:
    def __init__(self) -> None:
        self._store: OrderedDict[str, WorkbookEntry] = OrderedDict()
        self._store["default"] = WorkbookEntry(
            workbook_id="default",
            filename="Default.xlsx",
            file_path=DEFAULT_XLSX_PATH,
        )

    def add_workbook(self, filename: str, raw_bytes: bytes) -> dict[str, Any]:
        # Validate that pandas/openpyxl can read it
        try:
            with pd.ExcelFile(BytesIO(raw_bytes)) as xl:
                sheet_names = list(xl.sheet_names)
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Could not read Excel file '{filename}': {exc}",
            ) from exc

        if not sheet_names:
            raise HTTPException(status_code=400, detail="Uploaded workbook has no sheets.")

        wb_id = uuid.uuid4().hex[:12]
        self._store[wb_id] = WorkbookEntry(
            workbook_id=wb_id,
            filename=filename,
            raw_bytes=raw_bytes,
        )
        # Evict oldest non-default entries if over capacity
        while len(self._store) > MAX_STORED_WORKBOOKS + 1:
            for key in list(self._store.keys()):
                if key != "default":
                    self._store.pop(key, None)
                    break

        return self.get_workbook_metadata(wb_id)

    def _get_entry(self, workbook_id: str) -> WorkbookEntry:
        entry = self._store.get(workbook_id)
        if entry is None:
            raise HTTPException(
                status_code=404,
                detail=f"Workbook '{workbook_id}' not found. Re-upload or switch to the default workbook.",
            )
        return entry

    def get_sheet_names(self, workbook_id: str = "default") -> list[str]:
        entry = self._get_entry(workbook_id)
        source = entry.file_path if entry.file_path is not None else BytesIO(entry.raw_bytes or b"")
        with pd.ExcelFile(source) as xl:
            return list(xl.sheet_names)

    def read_sheet(self, workbook_id: str, sheet_name: str) -> pd.DataFrame:
        entry = self._get_entry(workbook_id)
        source = entry.file_path if entry.file_path is not None else BytesIO(entry.raw_bytes or b"")
        try:
            df = pd.read_excel(source, sheet_name=sheet_name)
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Could not read sheet '{sheet_name}': {exc}",
            ) from exc
        return df

    def get_workbook_metadata(self, workbook_id: str = "default") -> dict[str, Any]:
        entry = self._get_entry(workbook_id)
        sheets_info: list[dict[str, Any]] = []
        for sheet_name in self.get_sheet_names(workbook_id):
            df = self.read_sheet(workbook_id, sheet_name)
            numeric_cols = [str(c) for c in df.select_dtypes(include=["number"]).columns]
            categorical_cols = [str(c) for c in df.select_dtypes(exclude=["number"]).columns]
            unique_values: dict[str, list[Any]] = {}
            for col in df.columns:
                vals = df[col].dropna().unique().tolist()
                if len(vals) <= 100:
                    unique_values[str(col)] = [_to_json_scalar(v) for v in vals]
            sheets_info.append(
                {
                    "name": sheet_name,
                    "rows": int(len(df)),
                    "columns": [str(c) for c in df.columns],
                    "numeric_columns": numeric_cols,
                    "categorical_columns": categorical_cols,
                    "unique_values": unique_values,
                }
            )
        return {
            "workbook_id": entry.workbook_id,
            "filename": entry.filename,
            "sheets": sheets_info,
        }


def _to_json_scalar(val: Any) -> Any:
    if val is None:
        return None
    if isinstance(val, (float, np.floating)):
        if np.isnan(val) or np.isinf(val):
            return None
        return float(val)
    if isinstance(val, (int, np.integer)):
        return int(val)
    if isinstance(val, (bool, np.bool_)):
        return bool(val)
    if pd.isna(val):
        return None
    return str(val)


def dataframe_to_table(df: pd.DataFrame, include_index: bool = False, index_label: str = "Index", max_rows: int = 500) -> dict[str, Any]:
    """Serialize a pandas DataFrame into a clean JSON table structure."""
    truncated = len(df) > max_rows
    view = df.head(max_rows).copy()

    if include_index:
        view.insert(0, index_label, view.index.tolist())

    columns = [str(c) for c in view.columns]
    rows: list[dict[str, Any]] = []
    for _, row in view.iterrows():
        rows.append({col: _to_json_scalar(row.iloc[idx]) for idx, col in enumerate(columns)})

    return {
        "columns": columns,
        "rows": rows,
        "total_rows": int(len(df)),
        "truncated": truncated,
    }


def safe_float(val: Any) -> float | None:
    if val is None:
        return None
    try:
        f = float(val)
        if np.isnan(f) or np.isinf(f):
            return None
        return f
    except (TypeError, ValueError):
        return None


workbook_store = WorkbookStore()
