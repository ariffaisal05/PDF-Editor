import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  GripVertical,
  Loader2,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
  ZoomIn,
} from "lucide-react";
import Dropzone from "../components/Dropzone";
import PdfPreviewModal from "../components/PdfPreviewModal";
import ProcessingOverlay from "../components/ProcessingOverlay";
import { inspectPdf, mergePdfs } from "../lib/api";
import {
  base64ToBlob,
  downloadBase64Pdf,
  formatFileSize,
} from "../lib/pdfDownload";

let nextUid = 1;

export default function MergePage({ ensureBackendReady, backendStatus }) {
  const addMoreRef = useRef(null);
  const [sourceFiles, setSourceFiles] = useState({});
  const [items, setItems] = useState([]);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [previewState, setPreviewState] = useState(null);

  async function addFiles(incoming) {
    setError("");
    setResult(null);
    setPreparing(true);

    try {
      if (ensureBackendReady && !(await ensureBackendReady())) {
        setError(
          "Looks like the kitchen is taking a quick break. Please try again in a moment."
        );
        return;
      }

      const addedSources = {};
      const newItems = incoming.map((file) => {
        const fileId = `src-${nextUid++}`;
        addedSources[fileId] = {
          id: fileId,
          file,
          pageCount: null,
          thumbnails: null,
        };
        return {
          id: `item-${nextUid++}`,
          fileId,
          filename: file.name,
          fileSize: file.size,
          page: null,
          pageCount: null,
          thumbnailUrl: null,
          loadingThumb: true,
          expanding: false,
          inspectError: "",
        };
      });

      setSourceFiles((prev) => ({ ...prev, ...addedSources }));
      setItems((prev) => [...prev, ...newItems]);

      await Promise.all(
        newItems.map(async (item) => {
          const file = addedSources[item.fileId].file;
          try {
            const info = await inspectPdf(file, 1);
            const thumbUrl = info.thumbnails?.[0]?.data_url || null;
            setSourceFiles((prev) => ({
              ...prev,
              [item.fileId]: {
                ...prev[item.fileId],
                pageCount: info.page_count,
              },
            }));
            setItems((prev) =>
              prev.map((entry) =>
                entry.id === item.id
                  ? {
                      ...entry,
                      pageCount: info.page_count,
                      thumbnailUrl: thumbUrl,
                      loadingThumb: false,
                    }
                  : entry
              )
            );
          } catch (err) {
            setItems((prev) =>
              prev.map((entry) =>
                entry.id === item.id
                  ? {
                      ...entry,
                      inspectError: err.message || "Unreadable PDF",
                      loadingThumb: false,
                    }
                  : entry
              )
            );
          }
        })
      );
    } finally {
      setPreparing(false);
    }
  }

  async function expandFileItem(targetItem) {
    const source = sourceFiles[targetItem.fileId];
    if (!source || targetItem.expanding || !targetItem.pageCount) return;

    setError("");
    setItems((prev) =>
      prev.map((entry) =>
        entry.id === targetItem.id ? { ...entry, expanding: true } : entry
      )
    );

    try {
      if (ensureBackendReady && !(await ensureBackendReady())) {
        throw new Error(
          "Looks like the kitchen is taking a quick break. Please try again in a moment."
        );
      }
      let thumbs = source.thumbnails;
      if (!thumbs) {
        const info = await inspectPdf(source.file, 60);
        thumbs = info.thumbnails || [];
        setSourceFiles((prev) => ({
          ...prev,
          [targetItem.fileId]: {
            ...prev[targetItem.fileId],
            thumbnails: thumbs,
            pageCount: info.page_count,
          },
        }));
      }

      const thumbMap = {};
      for (const t of thumbs) {
        thumbMap[t.page] = t.data_url;
      }

      const expandedPages = Array.from(
        { length: targetItem.pageCount },
        (_, idx) => {
          const pageNum = idx + 1;
          return {
            id: `item-${nextUid++}`,
            fileId: targetItem.fileId,
            filename: targetItem.filename,
            fileSize: targetItem.fileSize,
            page: pageNum,
            pageCount: targetItem.pageCount,
            thumbnailUrl: thumbMap[pageNum] || null,
            loadingThumb: false,
            expanding: false,
            inspectError: "",
          };
        }
      );

      setItems((prev) => {
        const index = prev.findIndex((entry) => entry.id === targetItem.id);
        if (index === -1) return prev;
        const next = [...prev];
        next.splice(index, 1, ...expandedPages);
        return next;
      });
      setResult(null);
    } catch (err) {
      setError(err.message || "Could not expand pages for this PDF.");
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === targetItem.id ? { ...entry, expanding: false } : entry
        )
      );
    }
  }

  function moveItem(fromIndex, toIndex) {
    if (
      fromIndex === toIndex ||
      toIndex < 0 ||
      toIndex >= items.length
    ) {
      return;
    }
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return copy;
    });
    setResult(null);
  }

  function removeItem(id) {
    setItems((prev) => prev.filter((entry) => entry.id !== id));
    setResult(null);
  }

  function resetAll() {
    setSourceFiles({});
    setItems([]);
    setResult(null);
    setError("");
    setPreviewState(null);
  }

  const hasExpandedPages = items.some((entry) => entry.page !== null);
  const canMerge = items.length >= 2 || (items.length >= 1 && hasExpandedPages);

  async function handleMerge() {
    if (!canMerge || merging) return;
    setMerging(true);
    setError("");

    try {
      if (ensureBackendReady && !(await ensureBackendReady())) {
        throw new Error(
          "Looks like the kitchen is taking a quick break. Please try again in a moment."
        );
      }
      const fileIndexById = new Map();
      const referencedFiles = [];
      const plan = [];

      for (const entry of items) {
        const source = sourceFiles[entry.fileId];
        if (!source) continue;
        if (!fileIndexById.has(entry.fileId)) {
          fileIndexById.set(entry.fileId, referencedFiles.length);
          referencedFiles.push(source.file);
        }
        plan.push({
          file_index: fileIndexById.get(entry.fileId),
          page: entry.page,
        });
      }

      const response = await mergePdfs(referencedFiles, plan);
      setResult(response);
    } catch (err) {
      setError(err.message || "Could not merge PDFs.");
    } finally {
      setMerging(false);
    }
  }

  const totalKnownPages = items.reduce(
    (sum, entry) => sum + (entry.page !== null ? 1 : entry.pageCount || 0),
    0
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Merge PDF
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Combine PDFs in any order. Click the scissors on a multi-page PDF to expand its pages
            and insert another PDF in the middle.
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Start over
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="space-y-4">
          <Dropzone
            multiple
            buttonLabel="Select PDF files"
            helperText="or drop PDFs here to merge"
            onFilesSelected={addFiles}
          />
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </div>
      ) : result ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-xl font-extrabold text-slate-900">
            PDFs merged successfully!
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Created <span className="font-semibold">{result.filename}</span> ({result.page_count} pages).
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => downloadBase64Pdf(result.pdf_base64, result.filename)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-bold text-white shadow-md shadow-brand/20 hover:bg-brand-dark"
            >
              <Download className="h-4 w-4" />
              Download merged PDF
            </button>
            <button
              type="button"
              onClick={() =>
                setPreviewState({
                  filename: result.filename,
                  blob: base64ToBlob(result.pdf_base64),
                  pageCount: result.page_count,
                  initialPage: 1,
                  base64: result.pdf_base64,
                })
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Eye className="h-4 w-4" />
              Preview PDF
            </button>
          </div>

          <button
            type="button"
            onClick={() => setResult(null)}
            className="mt-5 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            Back to file order
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <input
              ref={addMoreRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(event) => {
                const picked = Array.from(event.target.files || []).filter(
                  (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
                );
                if (picked.length) addFiles(picked);
                event.target.value = "";
              }}
            />

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {items.map((item, idx) => {
                const canExpand =
                  item.page === null &&
                  item.pageCount > 1 &&
                  item.pageCount <= 60;
                const isDropTarget =
                  dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;

                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(event) => {
                      setDragIndex(idx);
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (dragOverIndex !== idx) {
                        setDragOverIndex(idx);
                      }
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) {
                        setDragOverIndex(null);
                      }
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (dragIndex !== null) {
                        moveItem(dragIndex, idx);
                      }
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`group relative flex cursor-grab flex-col rounded-xl border bg-slate-50/70 p-3 transition-all active:cursor-grabbing ${
                      dragIndex === idx
                        ? "opacity-45 ring-2 ring-slate-400"
                        : "border-slate-200 hover:border-slate-300 hover:shadow-sm"
                    }`}
                  >
                    {isDropTarget && (
                      <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-brand bg-brand-soft/90 p-2 text-center">
                        <span className="text-xs font-bold text-brand">Drop here</span>
                      </div>
                    )}

                    <div className="mb-2 flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                        <GripVertical className="h-3 w-3 opacity-70" />
                        #{idx + 1}
                      </span>

                      <div className="flex items-center gap-1">
                        {item.page !== null ? (
                          <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand">
                            Page {item.page}
                          </span>
                        ) : (
                          item.pageCount > 1 && (
                            <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              {item.pageCount} pages
                            </span>
                          )
                        )}
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Remove ${item.filename}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {item.loadingThumb || item.expanding ? (
                        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                      ) : item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.filename}
                          draggable={false}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <FileText className="h-8 w-8 text-slate-300" />
                      )}

                      {sourceFiles[item.fileId]?.file && !item.inspectError && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setPreviewState({
                              filename:
                                item.page !== null
                                  ? `${item.filename} — Page ${item.page}`
                                  : item.filename,
                              blob: sourceFiles[item.fileId].file,
                              pageCount: item.pageCount || 1,
                              initialPage: item.page || 1,
                              base64: null,
                            });
                          }}
                          className="absolute bottom-1.5 right-1.5 rounded-full bg-slate-900/80 p-1.5 text-white opacity-0 shadow-sm transition-opacity hover:bg-brand group-hover:opacity-100"
                          aria-label={`Preview ${item.filename}`}
                          title="Preview"
                        >
                          <ZoomIn className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <p
                      className="mt-2.5 truncate text-xs font-semibold text-slate-900"
                      title={item.filename}
                    >
                      {item.filename}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {item.inspectError
                        ? item.inspectError
                        : item.page !== null
                          ? `Page ${item.page} of ${item.pageCount}`
                          : `${item.pageCount ?? "?"} page(s) · ${formatFileSize(item.fileSize)}`}
                    </p>

                    {canExpand && (
                      <button
                        type="button"
                        disabled={item.expanding}
                        onClick={() => expandFileItem(item)}
                        className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-brand/30 bg-brand-soft/60 px-2.5 py-1 text-[11px] font-bold text-brand transition-colors hover:bg-brand hover:text-white disabled:opacity-50"
                        title="Expand into individual pages so you can insert files in between"
                      >
                        <Scissors className="h-3 w-3" />
                        <span>Split into pages</span>
                      </button>
                    )}

                    <div className="mt-2 flex items-center justify-between gap-1 border-t border-slate-200/70 pt-2">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, idx - 1)}
                        className="inline-flex flex-1 items-center justify-center rounded-md bg-white py-1 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 disabled:opacity-35"
                        aria-label="Move earlier"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        onClick={() => moveItem(idx, idx + 1)}
                        className="inline-flex flex-1 items-center justify-center rounded-md bg-white py-1 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 disabled:opacity-35"
                        aria-label="Move later"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => addMoreRef.current?.click()}
                className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-4 text-slate-500 transition-colors hover:border-brand hover:bg-brand-soft/40 hover:text-brand"
              >
                <Plus className="h-7 w-7" />
                <span className="text-xs font-bold">Add PDFs</span>
              </button>
            </div>
          </div>

          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-20">
            <h2 className="text-sm font-bold text-slate-900">Merge summary</h2>
            <dl className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Items in queue</dt>
                <dd className="font-bold text-slate-900">{items.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Total output pages</dt>
                <dd className="font-bold text-slate-900">{totalKnownPages || "—"}</dd>
              </div>
            </dl>

            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Annotations, links, and form fields are copied where supported. A rewritten
              PDF may not keep cryptographic signatures valid.
            </p>

            {!canMerge && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-800">
                Add another PDF file, or split a multi-page PDF into pages to reorder them.
              </p>
            )}

            {error && (
              <p className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleMerge}
              disabled={!canMerge || merging}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-brand/20 transition-all hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {merging ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Merging PDFs…</span>
                </>
              ) : (
                <span>Merge PDFs</span>
              )}
            </button>
          </aside>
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
        visible={preparing || merging}
        phase={backendStatus === "ready" ? "working" : "waking"}
      />
    </div>
  );
}
