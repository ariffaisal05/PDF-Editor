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
  Trash2,
} from "lucide-react";
import Dropzone from "../components/Dropzone";
import PdfPreviewModal from "../components/PdfPreviewModal";
import { inspectPdf, mergePdfs } from "../lib/api";
import {
  base64ToBlob,
  downloadBase64Pdf,
  formatFileSize,
} from "../lib/pdfDownload";

let nextEntryId = 1;

export default function MergePage() {
  const addMoreRef = useRef(null);
  const [entries, setEntries] = useState([]);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  async function addFiles(incoming) {
    setError("");
    setResult(null);

    const newEntries = incoming.map((file) => ({
      id: `merge-${nextEntryId++}`,
      file,
      pageCount: null,
      thumbnailUrl: null,
      inspectError: "",
      loadingThumb: true,
    }));

    setEntries((prev) => [...prev, ...newEntries]);

    await Promise.all(
      newEntries.map(async (entry) => {
        try {
          const info = await inspectPdf(entry.file, 1);
          setEntries((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    pageCount: info.page_count,
                    thumbnailUrl: info.thumbnails?.[0]?.data_url || null,
                    loadingThumb: false,
                  }
                : item
            )
          );
        } catch (err) {
          setEntries((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    inspectError: err.message || "Unreadable PDF",
                    loadingThumb: false,
                  }
                : item
            )
          );
        }
      })
    );
  }

  function moveEntry(fromIndex, toIndex) {
    if (
      fromIndex === toIndex ||
      toIndex < 0 ||
      toIndex >= entries.length
    ) {
      return;
    }
    setEntries((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return copy;
    });
    setResult(null);
  }

  function removeEntry(id) {
    setEntries((prev) => prev.filter((item) => item.id !== id));
    setResult(null);
  }

  function resetAll() {
    setEntries([]);
    setResult(null);
    setError("");
    setPreviewOpen(false);
  }

  async function handleMerge() {
    if (entries.length < 2 || merging) return;
    setMerging(true);
    setError("");
    try {
      const response = await mergePdfs(entries.map((entry) => entry.file));
      setResult(response);
    } catch (err) {
      setError(err.message || "Could not merge PDFs.");
    } finally {
      setMerging(false);
    }
  }

  const totalKnownPages = entries.reduce(
    (sum, entry) => sum + (entry.pageCount || 0),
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
            Combine multiple PDFs in any order. Drag cards to rearrange them before merging.
          </p>
        </div>
        {entries.length > 0 && (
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

      {entries.length === 0 ? (
        <Dropzone
          multiple
          buttonLabel="Select PDF files"
          helperText="or drop at least two PDFs here to merge"
          onFilesSelected={addFiles}
        />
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
              onClick={() => setPreviewOpen(true)}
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
              {entries.map((entry, idx) => (
                <div
                  key={entry.id}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragOverIndex(idx);
                  }}
                  onDragLeave={() => setDragOverIndex(null)}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragIndex !== null) {
                      moveEntry(dragIndex, idx);
                    }
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`group relative flex cursor-grab flex-col rounded-xl border bg-slate-50/70 p-3 transition-all active:cursor-grabbing ${
                    dragOverIndex === idx && dragIndex !== idx
                      ? "border-brand ring-2 ring-brand/25"
                      : "border-slate-200 hover:border-slate-300 hover:shadow-sm"
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                      <GripVertical className="h-3 w-3 opacity-70" />
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeEntry(entry.id)}
                      className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Remove ${entry.file.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {entry.loadingThumb ? (
                      <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                    ) : entry.thumbnailUrl ? (
                      <img
                        src={entry.thumbnailUrl}
                        alt={entry.file.name}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <FileText className="h-8 w-8 text-slate-300" />
                    )}
                  </div>

                  <p
                    className="mt-2.5 truncate text-xs font-semibold text-slate-900"
                    title={entry.file.name}
                  >
                    {entry.file.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {entry.inspectError
                      ? entry.inspectError
                      : `${entry.pageCount ?? "?"} page(s) · ${formatFileSize(entry.file.size)}`}
                  </p>

                  <div className="mt-2 flex items-center justify-between gap-1 border-t border-slate-200/70 pt-2">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveEntry(idx, idx - 1)}
                      className="inline-flex flex-1 items-center justify-center rounded-md bg-white py-1 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 disabled:opacity-35"
                      aria-label="Move earlier"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === entries.length - 1}
                      onClick={() => moveEntry(idx, idx + 1)}
                      className="inline-flex flex-1 items-center justify-center rounded-md bg-white py-1 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 disabled:opacity-35"
                      aria-label="Move later"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}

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
                <dt className="text-slate-500">Files queued</dt>
                <dd className="font-bold text-slate-900">{entries.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Total pages</dt>
                <dd className="font-bold text-slate-900">{totalKnownPages || "—"}</dd>
              </div>
            </dl>

            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Annotations, links, and form fields are copied where supported. A rewritten
              PDF may not keep cryptographic signatures valid.
            </p>

            {entries.length < 2 && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-800">
                Add at least {2 - entries.length} more PDF file to merge.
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
              disabled={entries.length < 2 || merging}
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
        isOpen={previewOpen && Boolean(result)}
        onClose={() => setPreviewOpen(false)}
        fileBlob={result ? base64ToBlob(result.pdf_base64) : null}
        title={result?.filename}
        pageCount={result?.page_count}
        onDownload={
          result ? () => downloadBase64Pdf(result.pdf_base64, result.filename) : undefined
        }
      />
    </div>
  );
}
