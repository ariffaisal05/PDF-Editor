"""FastAPI backend for PDF Editor, wrapping the existing PyMuPDF/Tesseract engine."""

import base64
import json
import os
import tempfile
import time
import uuid
from datetime import date
from typing import List, Optional

# Ensure writer.py's relative CALIBRI_FONT_PATH = "calibri.ttf" always resolves
# regardless of the working directory used to start uvicorn.
os.chdir(os.path.dirname(os.path.abspath(__file__)))

import pymupdf
from fastapi import FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import analytics_client
from pdf_operations import merge_pdfs, parse_page_ranges, split_pdf
from processor import process_pdf


def _allowed_origins():
    raw = os.environ.get("ALLOWED_ORIGINS", "").strip()
    if not raw:
        return ["*"]
    origins = [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]
    return origins or ["*"]


app = FastAPI(title="PDF Editor API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SessionPayload(BaseModel):
    session_id: str


class AnalyticsRequest(BaseModel):
    password: str
    days: Optional[int] = 7


def _is_valid_uuid(value):
    if not value:
        return False
    try:
        uuid.UUID(value)
        return True
    except (ValueError, TypeError):
        return False


def _open_pdf_checked(raw_bytes):
    try:
        doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
    except Exception as error:
        raise HTTPException(status_code=400, detail=f"Could not read this PDF: {error}")
    if doc.needs_pass:
        doc.close()
        raise HTTPException(
            status_code=400,
            detail="This PDF is password-protected. Remove its password and try again.",
        )
    return doc


@app.get("/")
@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "pdf-editor-api",
        "analytics_ready": analytics_client.ready(),
    }


@app.post("/api/session")
def record_session(payload: SessionPayload):
    if analytics_client.ready() and _is_valid_uuid(payload.session_id):
        analytics_client.log_session(payload.session_id)
    return {"ok": True}


@app.post("/api/pdf/inspect")
async def inspect_pdf(
    file: UploadFile = File(...),
    max_thumbnails: int = Form(60),
):
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")

    doc = _open_pdf_checked(raw_bytes)
    try:
        page_count = len(doc)
        if page_count == 0:
            raise HTTPException(status_code=400, detail="This PDF has no pages.")

        limit = max(0, min(max_thumbnails, page_count))
        thumbnails = []
        for page_index in range(limit):
            page = doc[page_index]
            scale = min(0.45, 240.0 / max(page.rect.width, 1.0))
            pixmap = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
            encoded = base64.b64encode(pixmap.tobytes("png")).decode("ascii")
            thumbnails.append({
                "page": page_index + 1,
                "data_url": f"data:image/png;base64,{encoded}",
            })

        return {
            "page_count": page_count,
            "thumbnails": thumbnails,
        }
    finally:
        doc.close()


@app.post("/api/pdf/render-page")
async def render_page(
    file: UploadFile = File(...),
    page: int = Form(1),
    scale: float = Form(1.5),
):
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")

    doc = _open_pdf_checked(raw_bytes)
    try:
        page_count = len(doc)
        if page < 1 or page > page_count:
            raise HTTPException(
                status_code=400,
                detail=f"Page must be between 1 and {page_count}.",
            )
        clamped_scale = max(0.5, min(2.5, float(scale)))
        pixmap = doc[page - 1].get_pixmap(
            matrix=pymupdf.Matrix(clamped_scale, clamped_scale),
            alpha=False,
        )
        return Response(content=pixmap.tobytes("png"), media_type="image/png")
    finally:
        doc.close()


@app.post("/api/date-fill")
async def date_fill(
    files: List[UploadFile] = File(...),
    selected_date: str = Form(...),
    session_id: str = Form(""),
):
    if not files:
        raise HTTPException(status_code=400, detail="Upload at least one PDF file.")

    try:
        parsed_date = date.fromisoformat(selected_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Expected YYYY-MM-DD.")

    started_at = time.perf_counter()
    processed_files = []

    with tempfile.TemporaryDirectory() as temp_dir:
        for index, uploaded in enumerate(files):
            raw_bytes = await uploaded.read()
            source_name = uploaded.filename or f"document_{index + 1}.pdf"
            stem = os.path.splitext(os.path.basename(source_name))[0] or f"document_{index + 1}"
            output_filename = f"{stem}.pdf"
            input_path = os.path.join(temp_dir, f"input_{index}.pdf")
            output_path = os.path.join(temp_dir, f"output_{index}.pdf")

            try:
                with open(input_path, "wb") as handle:
                    handle.write(raw_bytes)

                result = process_pdf(input_path, output_path, parsed_date)
                encoded_pdf = None
                if result.get("success"):
                    with open(output_path, "rb") as handle:
                        encoded_pdf = base64.b64encode(handle.read()).decode("ascii")

                processed_files.append({
                    "source": source_name,
                    "filename": output_filename,
                    "result": result,
                    "pdf_base64": encoded_pdf,
                })
            except Exception as error:
                processed_files.append({
                    "source": source_name,
                    "filename": output_filename,
                    "result": {
                        "success": False,
                        "message": str(error),
                        "detection_method": "unknown",
                    },
                    "pdf_base64": None,
                })

    elapsed = time.perf_counter() - started_at
    if analytics_client.ready() and _is_valid_uuid(session_id):
        analytics_client.log_job(session_id, processed_files, elapsed)

    success_count = sum(1 for item in processed_files if item["result"].get("success"))
    return {
        "total": len(processed_files),
        "success_count": success_count,
        "duration_seconds": round(elapsed, 3),
        "files": processed_files,
    }


def _merge_pdf_by_plan(pdf_blobs, plan):
    """Merge whole PDFs or individual 1-based pages according to an explicit plan."""
    if not isinstance(plan, list) or not plan:
        raise ValueError("Merge plan must contain at least one item.")

    sources = [None] * len(pdf_blobs)
    merged = pymupdf.open()
    try:
        for entry in plan:
            if not isinstance(entry, dict):
                raise ValueError("Invalid merge plan entry.")
            file_idx = entry.get("file_index")
            page_num = entry.get("page")

            if isinstance(file_idx, bool) or not isinstance(file_idx, int):
                raise ValueError("Invalid file index in merge plan.")
            if file_idx < 0 or file_idx >= len(pdf_blobs):
                raise ValueError("File index out of range in merge plan.")

            if sources[file_idx] is None:
                sources[file_idx] = _open_pdf_checked(pdf_blobs[file_idx])
            source = sources[file_idx]

            if page_num is None:
                merged.insert_pdf(source, links=True, annots=True, widgets=True)
            else:
                if isinstance(page_num, bool) or not isinstance(page_num, int):
                    raise ValueError("Page number in merge plan must be an integer.")
                if page_num < 1 or page_num > len(source):
                    raise ValueError(f"Page must be between 1 and {len(source)}.")
                merged.insert_pdf(
                    source,
                    from_page=page_num - 1,
                    to_page=page_num - 1,
                    links=True,
                    annots=True,
                    widgets=True,
                )

        if not merged.page_count:
            raise ValueError("Merged PDF has no pages.")
        return merged.tobytes(deflate=True, garbage=3)
    finally:
        merged.close()
        for source in sources:
            if source is not None:
                source.close()


@app.post("/api/merge")
async def merge(
    files: List[UploadFile] = File(...),
    plan_json: str = Form(""),
    session_id: str = Form(""),
):
    if not plan_json.strip() and len(files) < 2:
        raise HTTPException(status_code=400, detail="Upload at least two PDF files to merge.")
    if not files:
        raise HTTPException(status_code=400, detail="Upload at least one PDF file to merge.")

    started_at = time.perf_counter()
    pdf_blobs = [await item.read() for item in files]
    try:
        if plan_json.strip():
            try:
                plan = json.loads(plan_json)
            except ValueError:
                raise ValueError("Invalid merge plan payload.")
            merged_bytes = _merge_pdf_by_plan(pdf_blobs, plan)
        else:
            merged_bytes = merge_pdfs(pdf_blobs)

        with pymupdf.open(stream=merged_bytes, filetype="pdf") as merged_doc:
            page_count = len(merged_doc)

        if analytics_client.ready() and _is_valid_uuid(session_id):
            analytics_client.log_operation(
                session_id,
                "merge",
                len(files),
                time.perf_counter() - started_at,
                True,
            )

        return {
            "filename": "merged.pdf",
            "page_count": page_count,
            "pdf_base64": base64.b64encode(merged_bytes).decode("ascii"),
        }
    except Exception as error:
        if analytics_client.ready() and _is_valid_uuid(session_id):
            analytics_client.log_operation(
                session_id,
                "merge",
                len(files),
                time.perf_counter() - started_at,
                False,
            )
        raise HTTPException(status_code=400, detail=f"Could not merge these PDFs: {error}")


def _split_pdf_by_groups(raw_bytes, page_groups):
    """Build one output PDF per explicit 1-based page list (preserving order)."""
    source = _open_pdf_checked(raw_bytes)
    outputs = []
    try:
        for group in page_groups:
            output = pymupdf.open()
            try:
                for page_num in group:
                    output.insert_pdf(
                        source,
                        from_page=page_num - 1,
                        to_page=page_num - 1,
                        links=True,
                        annots=True,
                        widgets=True,
                    )
                outputs.append(output.tobytes(deflate=True, garbage=3))
            finally:
                output.close()
        return outputs
    finally:
        source.close()


@app.post("/api/split")
async def split(
    file: UploadFile = File(...),
    mode: str = Form("all"),
    ranges_text: str = Form(""),
    groups_json: str = Form(""),
    session_id: str = Form(""),
):
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")

    doc = _open_pdf_checked(raw_bytes)
    try:
        page_count = len(doc)
    finally:
        doc.close()

    if page_count == 0:
        raise HTTPException(status_code=400, detail="This PDF has no pages.")

    started_at = time.perf_counter()
    try:
        source_name = file.filename or "document.pdf"
        stem = os.path.splitext(os.path.basename(source_name))[0] or "document"
        outputs = []

        if mode == "groups":
            try:
                page_groups = json.loads(groups_json)
            except ValueError:
                raise ValueError("Invalid split groups payload.")
            if not isinstance(page_groups, list) or not page_groups:
                raise ValueError("Specify at least one split part.")

            validated_groups = []
            for group in page_groups:
                if not isinstance(group, list) or not group:
                    raise ValueError("Each split part must contain at least one page.")
                clean_group = []
                for page_num in group:
                    if isinstance(page_num, bool) or not isinstance(page_num, int):
                        raise ValueError("Page numbers must be integers.")
                    if page_num < 1 or page_num > page_count:
                        raise ValueError(f"Pages must be between 1 and {page_count}.")
                    clean_group.append(page_num)
                validated_groups.append(clean_group)

            output_blobs = _split_pdf_by_groups(raw_bytes, validated_groups)
            for idx, (group, blob) in enumerate(zip(validated_groups, output_blobs), start=1):
                if len(group) == 1:
                    range_label = f"Page {group[0]}"
                elif group == list(range(group[0], group[-1] + 1)):
                    range_label = f"Pages {group[0]}-{group[-1]}"
                else:
                    range_label = "Pages " + ", ".join(str(p) for p in group)

                outputs.append({
                    "filename": f"{stem}_part_{idx}.pdf",
                    "range_label": range_label,
                    "page_count": len(group),
                    "pdf_base64": base64.b64encode(blob).decode("ascii"),
                })
        else:
            if mode == "all":
                page_ranges = [(page, page) for page in range(1, page_count + 1)]
            elif mode == "ranges":
                page_ranges = parse_page_ranges(ranges_text, page_count)
            else:
                raise ValueError("Split mode must be 'all', 'ranges', or 'groups'.")

            output_blobs = split_pdf(raw_bytes, page_ranges)
            for (start, end), blob in zip(page_ranges, output_blobs):
                label = f"page_{start}" if start == end else f"pages_{start}-{end}"
                outputs.append({
                    "filename": f"{stem}_{label}.pdf",
                    "range_label": f"Page {start}" if start == end else f"Pages {start}-{end}",
                    "page_count": end - start + 1,
                    "pdf_base64": base64.b64encode(blob).decode("ascii"),
                })

        if analytics_client.ready() and _is_valid_uuid(session_id):
            analytics_client.log_operation(
                session_id,
                "split",
                1,
                time.perf_counter() - started_at,
                True,
            )

        return {"outputs": outputs}
    except Exception as error:
        if analytics_client.ready() and _is_valid_uuid(session_id):
            analytics_client.log_operation(
                session_id,
                "split",
                1,
                time.perf_counter() - started_at,
                False,
            )
        raise HTTPException(status_code=400, detail=f"Could not split this PDF: {error}")


@app.post("/api/analytics/summary")
def analytics_summary(body: AnalyticsRequest):
    if not analytics_client.password_configured():
        raise HTTPException(
            status_code=503,
            detail="ANALYTICS_PASSWORD is not configured on the backend.",
        )
    if not analytics_client.verify_password(body.password):
        raise HTTPException(status_code=401, detail="Incorrect password.")
    if not analytics_client.ready():
        raise HTTPException(
            status_code=503,
            detail="Supabase URL or secret key is not configured on the backend.",
        )

    summary = analytics_client.get_dashboard_summary(body.days)
    if summary is None:
        raise HTTPException(
            status_code=502,
            detail="Could not load analytics from Supabase. Check your Supabase secrets and schema.",
        )
    return summary
