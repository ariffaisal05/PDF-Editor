import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  GripVertical,
  Loader2,
  RotateCcw,
  Scissors,
  ZoomIn,
} from "lucide-react";
import Dropzone from "../components/Dropzone";
import PdfPreviewModal from "../components/PdfPreviewModal";
import ProcessingOverlay from "../components/ProcessingOverlay";
import { inspectPdf, splitPdf } from "../lib/api";
import {
  base64ToBlob,
  downloadAllBase64,
  downloadBase64Pdf,
  formatFileSize,
} from "../lib/pdfDownload";

function computeParts(pageOrder, splitAfterPages) {
  if (!pageOrder.length) return [];
  const cuts = pageOrder
    .slice(0, -1)
    .map((page, idx) => (splitAfterPages.includes(page) ? idx : -1))
    .filter((idx) => idx >= 0);

  if (!cuts.length) {
    return pageOrder.map((page) => [page]);
  }
  const parts = [];
  let start = 0;
  for (const cutIdx of cuts) {
    parts.push(pageOrder.slice(start, cutIdx + 1));
    start = cutIdx + 1;
  }
  parts.push(pageOrder.slice(start));
  return parts;
}

function formatPartLabel(pages) {
  if (pages.length === 1) return `Page ${pages[0]}`;
  const isContiguous = pages.every((p, idx) => idx === 0 || p === pages[idx - 1] + 1);
  if (isContiguous) return `Pages ${pages[0]}-${pages[pages.length - 1]}`;
  return `Pages ${pages.join(", ")}`;
}

export default function SplitPage({ ensureBackendReady, backendStatus }) {
  const [file, setFile] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [thumbnails, setThumbnails] = useState([]);
  const [inspecting, setInspecting] = useState(false);

  const [mode, setMode] = useState("visual");
  const [pageOrder, setPageOrder] = useState([]);
  const [splitAfterPages, setSplitAfterPages] = useState([]);
  const [dragIdx, setDragIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);
  const [rangesText, setRangesText] = useState("");

  const [splitting, setSplitting] = useState(false);
  const [error, setError] = useState("");
  const [outputs, setOutputs] = useState(null);
  const [previewState, setPreviewState] = useState(null);

  const thumbnailMap = useMemo(() => {
    const map = {};
    for (const item of thumbnails) {
      map[item.page] = item.data_url;
    }
    return map;
  }, [thumbnails]);

  const parts = useMemo(
    () => computeParts(pageOrder, splitAfterPages),
    [pageOrder, splitAfterPages]
  );

  const slotPartInfo = useMemo(() => {
    const info = [];
    parts.forEach((group, groupIdx) => {
      group.forEach((_, itemIdx) => {
        info.push({
          partNumber: groupIdx + 1,
          isPartStart: itemIdx === 0,
        });
      });
    });
    return info;
  }, [parts]);

  async function handleFileSelected([picked]) {
    setFile(picked);
    setInspecting(true);
    setError("");
    setOutputs(null);
    setRangesText("");
    setThumbnails([]);
    setPageCount(0);
    setPageOrder([]);
    setSplitAfterPages([]);

    try {
      if (ensureBackendReady && !(await ensureBackendReady())) {
        throw new Error(
          "Looks like the kitchen is taking a quick break. Please try again in a moment."
        );
      }
      const info = await inspectPdf(picked, 60);
      setPageCount(info.page_count);
      setThumbnails(info.thumbnails || []);
      setPageOrder(Array.from({ length: info.page_count }, (_, i) => i + 1));
      setMode(info.page_count > 60 ? "ranges" : "visual");
    } catch (err) {
      setError(err.message || "Could not inspect this PDF.");
      setFile(null);
    } finally {
      setInspecting(false);
    }
  }

  function resetAll() {
    setFile(null);
    setPageCount(0);
    setThumbnails([]);
    setPageOrder([]);
    setSplitAfterPages([]);
    setRangesText("");
    setOutputs(null);
    setError("");
    setPreviewState(null);
  }

  function resetVisualOrderAndSplits() {
    setPageOrder(Array.from({ length: pageCount }, (_, i) => i + 1));
    setSplitAfterPages([]);
    setError("");
  }

  function moveSlot(fromIdx, toIdx) {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= pageOrder.length ||
      toIdx >= pageOrder.length
    ) {
      return;
    }
    const nextOrder = [...pageOrder];
    const [moved] = nextOrder.splice(fromIdx, 1);
    nextOrder.splice(toIdx, 0, moved);
    setPageOrder(nextOrder);

    // A page moved to the final slot has no following page to split before.
    const lastPage = nextOrder[nextOrder.length - 1];
    setSplitAfterPages((prev) => prev.filter((page) => page !== lastPage));
  }

  function toggleSplitAfter(origPage) {
    setSplitAfterPages((prev) =>
      prev.includes(origPage)
        ? prev.filter((page) => page !== origPage)
        : [...prev, origPage]
    );
  }

  async function handleSplit() {
    if (!file || splitting) return;
    setSplitting(true);
    setError("");
    try {
      if (ensureBackendReady && !(await ensureBackendReady())) {
        throw new Error(
          "Looks like the kitchen is taking a quick break. Please try again in a moment."
        );
      }
      const response =
        mode === "visual"
          ? await splitPdf(file, "groups", "", parts)
          : await splitPdf(file, "ranges", rangesText);
      setOutputs(response.outputs || []);
    } catch (err) {
      setError(err.message || "Could not split this PDF.");
    } finally {
      setSplitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Split PDF
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Drag pages to reorder them and click the scissors between pages to choose where to split.
          </p>
        </div>
        {file && (
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Use another file
          </button>
        )}
      </div>

      {!file || inspecting ? (
        <div className="space-y-4">
          <Dropzone
            multiple={false}
            buttonLabel="Select PDF file"
            helperText="or drop one PDF here to split"
            onFilesSelected={handleFileSelected}
          />
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </div>
      ) : outputs ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Created {outputs.length} PDF file(s)
                </h2>
                <p className="text-xs text-slate-600">
                  Your browser may ask to allow multiple downloads when downloading all files at once.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {outputs.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadAllBase64(outputs)}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-brand/20 hover:bg-brand-dark"
                >
                  <Download className="h-4 w-4" />
                  Download all ({outputs.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setOutputs(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Adjust split
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {outputs.map((item, idx) => (
              <div
                key={`${item.filename}-${idx}`}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900" title={item.filename}>
                      {item.filename}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.range_label} · {item.page_count} page(s)
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewState({
                        filename: item.filename,
                        blob: base64ToBlob(item.pdf_base64),
                        pageCount: item.page_count,
                        initialPage: 1,
                        base64: item.pdf_base64,
                      })
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBase64Pdf(item.pdf_base64, item.filename)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-bold text-white hover:bg-brand-dark"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Sub-header control bar matching PDF2Go flow */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{file.name}</p>
                <p className="text-xs text-slate-500">
                  {formatFileSize(file.size)} ·{" "}
                  {mode === "visual" ? (
                    <span className="font-semibold text-brand">
                      {pageCount} pages → {parts.length} parts
                    </span>
                  ) : (
                    <span>{pageCount} pages</span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  disabled={pageCount > 60}
                  onClick={() => setMode("visual")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-40 ${
                    mode === "visual"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                  title={
                    pageCount > 60
                      ? "Visual split supports up to 60 pages; use Custom Ranges for larger PDFs."
                      : undefined
                  }
                >
                  Visual Split
                </button>
                <button
                  type="button"
                  onClick={() => setMode("ranges")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    mode === "ranges"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Custom Ranges
                </button>
              </div>

              {mode === "visual" && (
                <button
                  type="button"
                  onClick={resetVisualOrderAndSplits}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}

              <button
                type="button"
                onClick={handleSplit}
                disabled={splitting}
                className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-brand/20 transition-all hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-55"
              >
                {splitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Splitting…</span>
                  </>
                ) : (
                  <>
                    <Scissors className="h-4 w-4" />
                    <span>Split PDF</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {mode === "visual" ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-100/80 p-5 sm:p-6">
                <p className="mb-4 text-xs font-medium text-slate-600">
                  Drag any page to reorder. Click a{" "}
                  <span className="font-semibold text-slate-900">scissors icon</span> between
                  pages to toggle a split point—with no manual splits selected, every page becomes
                  its own file.
                </p>

                <div className="flex flex-wrap items-stretch gap-y-6">
                  {pageOrder.map((origPage, slotIdx) => {
                    const partInfo = slotPartInfo[slotIdx] || {
                      partNumber: 1,
                      isPartStart: true,
                    };
                    const isSplitActive = splitAfterPages.includes(origPage);
                    const isDropTarget =
                      dragOverIdx === slotIdx && dragIdx !== null && dragIdx !== slotIdx;
                    const thumbUrl = thumbnailMap[origPage];

                    return (
                      <div key={`slot-${slotIdx}-${origPage}`} className="flex items-stretch">
                        {/* Page Card Column */}
                        <div className="flex w-40 flex-col items-center sm:w-44">
                          <div className="mb-1.5 flex h-6 w-full items-center justify-center">
                            {partInfo.isPartStart && (
                              <span className="rounded-md bg-brand px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs">
                                Part {partInfo.partNumber}
                              </span>
                            )}
                          </div>

                          <div
                            draggable
                            onDragStart={(event) => {
                              setDragIdx(slotIdx);
                              event.dataTransfer.effectAllowed = "move";
                            }}
                            onDragOver={(event) => {
                              event.preventDefault();
                              if (dragOverIdx !== slotIdx) {
                                setDragOverIdx(slotIdx);
                              }
                            }}
                            onDragLeave={(event) => {
                              if (!event.currentTarget.contains(event.relatedTarget)) {
                                setDragOverIdx(null);
                              }
                            }}
                            onDrop={(event) => {
                              event.preventDefault();
                              if (dragIdx !== null) {
                                moveSlot(dragIdx, slotIdx);
                              }
                              setDragIdx(null);
                              setDragOverIdx(null);
                            }}
                            onDragEnd={() => {
                              setDragIdx(null);
                              setDragOverIdx(null);
                            }}
                            className={`group relative w-full cursor-grab rounded-xl border bg-white p-2 shadow-xs transition-all active:cursor-grabbing ${
                              dragIdx === slotIdx
                                ? "opacity-45 ring-2 ring-slate-400"
                                : "border-slate-200 hover:border-slate-400 hover:shadow-md"
                            }`}
                          >
                            {isDropTarget && (
                              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-brand bg-brand-soft/90 p-2 text-center">
                                <span className="text-xs font-bold text-brand">Drop here</span>
                              </div>
                            )}

                            <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                              {thumbUrl ? (
                                <img
                                  src={thumbUrl}
                                  alt={`Page ${origPage}`}
                                  draggable={false}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-xs text-slate-400">
                                  Page {origPage}
                                </div>
                              )}

                              <span
                                className="absolute left-1.5 top-1.5 rounded-md bg-slate-900/70 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
                                title="Drag to reorder"
                              >
                                <GripVertical className="h-3.5 w-3.5" />
                              </span>

                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setPreviewState({
                                    filename: `${file.name} — Original page ${origPage}`,
                                    blob: file,
                                    pageCount,
                                    initialPage: origPage,
                                    base64: null,
                                  });
                                }}
                                className="absolute bottom-1.5 right-1.5 rounded-full bg-slate-900/80 p-1.5 text-white opacity-0 shadow-sm transition-opacity hover:bg-brand group-hover:opacity-100"
                                aria-label={`Zoom page ${origPage}`}
                                title="Preview page"
                              >
                                <ZoomIn className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-1">
                              <button
                                type="button"
                                disabled={slotIdx === 0}
                                onClick={() => moveSlot(slotIdx, slotIdx - 1)}
                                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                                aria-label="Move page left"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" />
                              </button>

                              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                                  {slotIdx + 1}
                                </span>
                                <span>Page {origPage}</span>
                              </div>

                              <button
                                type="button"
                                disabled={slotIdx === pageOrder.length - 1}
                                onClick={() => moveSlot(slotIdx, slotIdx + 1)}
                                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                                aria-label="Move page right"
                              >
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Scissors Split Divider between adjacent pages */}
                        {slotIdx < pageOrder.length - 1 && (
                          <div className="relative flex w-9 shrink-0 flex-col items-center justify-center pt-7">
                            <div
                              className={`pointer-events-none absolute bottom-2 top-8 ${
                                isSplitActive
                                  ? "w-1 rounded-full bg-brand"
                                  : "w-px border-l border-dashed border-slate-300"
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => toggleSplitAfter(origPage)}
                              title={
                                isSplitActive
                                  ? "Remove this split"
                                  : `Split after page ${origPage}`
                              }
                              aria-label={
                                isSplitActive
                                  ? `Remove split after slot ${slotIdx + 1}`
                                  : `Split after slot ${slotIdx + 1}`
                              }
                              className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full transition-all ${
                                isSplitActive
                                  ? "bg-brand text-white shadow-md ring-4 ring-brand/20"
                                  : "bg-slate-800 text-white shadow-xs hover:scale-110 hover:bg-brand"
                              }`}
                            >
                              <Scissors className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-xs">
                <p className="font-bold text-slate-900">
                  Output preview ({parts.length} PDF file{parts.length === 1 ? "" : "s"}):
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {parts.map((group, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700"
                    >
                      <span className="font-bold text-brand">Part {idx + 1}:</span>
                      <span>{formatPartLabel(group)}</span>
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-slate-500">
                  Annotations, links, and form fields are copied where supported. Links to pages
                  outside a split part may not work, and rewritten PDFs may not keep cryptographic
                  signatures valid.
                </p>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <label
                htmlFor="split-ranges-input"
                className="block text-sm font-bold text-slate-900"
              >
                Custom page ranges (one output file per line)
              </label>
              <p className="mt-1 text-xs text-slate-500">
                Enter a single page or inclusive range per line (for example, <code className="rounded bg-slate-100 px-1">1-3</code>, <code className="rounded bg-slate-100 px-1">4</code>, <code className="rounded bg-slate-100 px-1">5-7</code>). Ranges cannot overlap.
              </p>
              <textarea
                id="split-ranges-input"
                rows={6}
                value={rangesText}
                onChange={(event) => setRangesText(event.target.value)}
                placeholder={"1-3\n4\n5-7"}
                className="mt-3 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          )}
        </div>
      )}

      <PdfPreviewModal
        isOpen={Boolean(previewState)}
        onClose={() => setPreviewState(null)}
        fileBlob={previewState?.blob}
        title={previewState?.filename}
        pageCount={previewState?.pageCount}
        initialPage={previewState?.initialPage || 1}
        onDownload={
          previewState?.base64
            ? () => downloadBase64Pdf(previewState.base64, previewState.filename)
            : undefined
        }
      />

      <ProcessingOverlay
        visible={inspecting || splitting}
        phase={backendStatus === "ready" ? "working" : "waking"}
      />
    </div>
  );
}
