import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { inspectPdf, renderPdfPageUrl } from "../lib/api";

const ZOOM_STEPS = [0.75, 1, 1.25, 1.5, 2];

export default function PdfPreviewModal({
  isOpen,
  onClose,
  fileBlob,
  title = "PDF Preview",
  pageCount: initialPageCount = null,
  initialPage = 1,
  onDownload,
}) {
  const [page, setPage] = useState(initialPage);
  const [pageCount, setPageCount] = useState(initialPageCount || 1);
  const [zoomMode, setZoomMode] = useState("fit");
  const [imageUrl, setImageUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setPage(initialPage);
    setPageCount(initialPageCount || 1);
    setZoomMode("fit");
  }, [fileBlob, initialPage, initialPageCount, isOpen]);

  useEffect(() => {
    if (!isOpen || !fileBlob || initialPageCount != null) return undefined;
    let cancelled = false;
    inspectPdf(fileBlob, 0)
      .then((info) => {
        if (!cancelled && info?.page_count) {
          setPageCount(info.page_count);
        }
      })
      .catch(() => {
        // Non-fatal: modal still renders the requested page.
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, fileBlob, initialPageCount]);

  useEffect(() => {
    if (!isOpen || !fileBlob) return undefined;

    const controller = new AbortController();
    let createdUrl = "";
    setLoading(true);
    setError("");

    renderPdfPageUrl(fileBlob, page, 1.5, controller.signal)
      .then((url) => {
        createdUrl = url;
        setImageUrl(url);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setError(err.message || "Could not render this page.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isOpen, fileBlob, page]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleZoomIn() {
    if (zoomMode === "fit") {
      setZoomMode(1);
      return;
    }
    const next = ZOOM_STEPS.find((step) => step > zoomMode);
    if (next) setZoomMode(next);
  }

  function handleZoomOut() {
    if (zoomMode === "fit") {
      setZoomMode(0.75);
      return;
    }
    const prev = [...ZOOM_STEPS].reverse().find((step) => step < zoomMode);
    if (prev) {
      setZoomMode(prev);
    } else {
      setZoomMode("fit");
    }
  }

  const isFit = zoomMode === "fit";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500">
              Page {page} of {pageCount}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomMode === ZOOM_STEPS[0]}
                className="rounded-md p-1 text-slate-700 hover:bg-white disabled:opacity-40"
                aria-label="Zoom out"
                title="Zoom out"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomMode("fit")}
                className={`rounded-md px-2 py-0.5 text-xs font-semibold transition-colors ${
                  isFit
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:bg-white"
                }`}
                title="Fit whole page"
              >
                {isFit ? "Fit" : `${Math.round(zoomMode * 100)}%`}
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomMode === ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                className="rounded-md p-1 text-slate-700 hover:bg-white disabled:opacity-40"
                aria-label="Zoom in"
                title="Zoom in"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>

            {pageCount > 1 && (
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-md p-1 text-slate-700 hover:bg-white disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <select
                  value={page}
                  onChange={(event) => setPage(Number(event.target.value))}
                  className="bg-transparent px-1.5 text-xs font-semibold text-slate-700 focus:outline-none"
                  aria-label="Select page"
                >
                  {Array.from({ length: pageCount }, (_, i) => i + 1).map((num) => (
                    <option key={num} value={num}>
                      Page {num}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={page >= pageCount}
                  onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                  className="rounded-md p-1 text-slate-700 hover:bg-white disabled:opacity-40"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {onDownload && (
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div
          className={
            isFit
              ? "flex flex-1 items-center justify-center overflow-hidden bg-slate-100 p-4 sm:p-6"
              : "flex-1 overflow-auto bg-slate-100 p-4 sm:p-6"
          }
        >
          {loading && (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-brand" />
              <span className="text-sm font-medium">Rendering page preview…</span>
            </div>
          )}
          {!loading && error && (
            <div className="mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
          {!loading && !error && imageUrl && (
            <img
              src={imageUrl}
              alt={`${title} — Page ${page}`}
              style={
                isFit
                  ? undefined
                  : { width: `${Math.round(zoomMode * 100)}%`, maxWidth: "none" }
              }
              className={
                isFit
                  ? "max-h-full w-auto max-w-full rounded-lg border border-slate-200 bg-white object-contain shadow-md"
                  : "mx-auto block rounded-lg border border-slate-200 bg-white shadow-md"
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
