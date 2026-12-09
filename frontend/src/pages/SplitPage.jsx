import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
} from "lucide-react";
import Dropzone from "../components/Dropzone";
import PdfPreviewModal from "../components/PdfPreviewModal";
import { inspectPdf, splitPdf } from "../lib/api";
import {
  base64ToBlob,
  downloadAllBase64,
  downloadBase64Pdf,
  formatFileSize,
} from "../lib/pdfDownload";

function compactPagesExpression(pages) {
  if (!pages.length) return "";
  const sorted = [...pages].sort((a, b) => a - b);
  const parts = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      parts.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  parts.push(start === prev ? `${start}` : `${start}-${prev}`);
  return parts;
}

function assignedPagesFromText(text, pageCount) {
  const assigned = new Set();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) continue;
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start >= 1 && end >= start && end <= pageCount) {
      for (let p = start; p <= end; p += 1) {
        assigned.add(p);
      }
    }
  }
  return assigned;
}

export default function SplitPage() {
  const [file, setFile] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [thumbnails, setThumbnails] = useState([]);
  const [inspecting, setInspecting] = useState(false);
  const [mode, setMode] = useState("all");
  const [rangesText, setRangesText] = useState("");
  const [selectedPages, setSelectedPages] = useState([]);
  const [splitting, setSplitting] = useState(false);
  const [error, setError] = useState("");
  const [outputs, setOutputs] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);

  const assignedPages = useMemo(
    () => assignedPagesFromText(rangesText, pageCount),
    [rangesText, pageCount]
  );

  async function handleFileSelected([picked]) {
    setFile(picked);
    setInspecting(true);
    setError("");
    setOutputs(null);
    setSelectedPages([]);
    setRangesText("");
    setThumbnails([]);
    setPageCount(0);

    try {
      const info = await inspectPdf(picked, 60);
      setPageCount(info.page_count);
      setThumbnails(info.thumbnails || []);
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
    setRangesText("");
    setSelectedPages([]);
    setOutputs(null);
    setError("");
    setPreviewItem(null);
  }

  function togglePageSelection(pageNum) {
    if (mode !== "ranges") return;
    setSelectedPages((prev) =>
      prev.includes(pageNum)
        ? prev.filter((p) => p !== pageNum)
        : [...prev, pageNum].sort((a, b) => a - b)
    );
  }

  function addSelectedAsRanges() {
    if (!selectedPages.length) return;
    const lines = compactPagesExpression(selectedPages);
    setRangesText((prev) => {
      const trimmed = prev.trim();
      return trimmed ? `${trimmed}\n${lines.join("\n")}` : lines.join("\n");
    });
    setSelectedPages([]);
  }

  async function handleSplit() {
    if (!file || splitting) return;
    setSplitting(true);
    setError("");
    try {
      const response = await splitPdf(file, mode, rangesText);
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
            Extract every page separately or create custom page ranges from visual page thumbnails.
          </p>
        </div>
        {file && (
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Choose another PDF
          </button>
        )}
      </div>

      {!file ? (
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
      ) : inspecting ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-brand" />
          <p className="mt-3 text-sm font-medium">Loading PDF pages…</p>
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
                Adjust split ranges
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
                      setPreviewItem({
                        filename: item.filename,
                        blob: base64ToBlob(item.pdf_base64),
                        pageCount: item.page_count,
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
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {file.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {pageCount} page(s) · {formatFileSize(file.size)}
                  {mode === "ranges" && " · Click pages below to build a range"}
                </p>
              </div>
              {mode === "ranges" && selectedPages.length > 0 && (
                <button
                  type="button"
                  onClick={addSelectedAsRanges}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-brand-dark"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add selected ({compactPagesExpression(selectedPages).join(", ")})
                </button>
              )}
            </div>

            {pageCount > thumbnails.length && (
              <p className="mb-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Showing thumbnails for the first {thumbnails.length} pages; all {pageCount} pages can be split.
              </p>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {thumbnails.map((thumb) => {
                const isSelected = selectedPages.includes(thumb.page);
                const isAssigned = mode === "ranges" && assignedPages.has(thumb.page);
                return (
                  <button
                    key={thumb.page}
                    type="button"
                    onClick={() => togglePageSelection(thumb.page)}
                    className={`relative flex flex-col items-center rounded-xl border p-2 text-center transition-all ${
                      mode === "ranges" ? "cursor-pointer" : "cursor-default"
                    } ${
                      isSelected
                        ? "border-brand bg-brand-soft/60 ring-2 ring-brand/25"
                        : isAssigned
                          ? "border-emerald-400 bg-emerald-50/40"
                          : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
                      <img
                        src={thumb.data_url}
                        alt={`Page ${thumb.page}`}
                        className="h-full w-full object-contain"
                      />
                      {isSelected && (
                        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      {!isSelected && isAssigned && (
                        <span className="absolute right-1.5 top-1.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          In range
                        </span>
                      )}
                    </div>
                    <span className="mt-1.5 text-xs font-semibold text-slate-700">
                      Page {thumb.page}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-20">
            <h2 className="text-sm font-bold text-slate-900">Split method</h2>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode("all")}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                  mode === "all"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Every page
              </button>
              <button
                type="button"
                onClick={() => setMode("ranges")}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                  mode === "ranges"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Custom ranges
              </button>
            </div>

            {mode === "all" ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
                Creates <span className="font-bold text-slate-900">{pageCount}</span> separate
                PDF files, one for each page.
              </p>
            ) : (
              <div className="mt-4">
                <label
                  htmlFor="split-ranges-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  One output per line (page or inclusive range)
                </label>
                <textarea
                  id="split-ranges-input"
                  rows={5}
                  value={rangesText}
                  onChange={(event) => setRangesText(event.target.value)}
                  placeholder={"1-3\n4\n5-7"}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Tip: Click page thumbnails on the left, then click &ldquo;Add selected&rdquo;
                  to insert ranges automatically. Ranges cannot overlap.
                </p>
              </div>
            )}

            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Annotations, links, and form fields are copied where supported. Links to pages
              outside a split group may not work.
            </p>

            {error && (
              <p className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleSplit}
              disabled={splitting}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-brand/20 transition-all hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-55"
            >
              {splitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Splitting PDF…</span>
                </>
              ) : (
                <span>Split PDF</span>
              )}
            </button>
          </aside>
        </div>
      )}

      <PdfPreviewModal
        isOpen={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        fileBlob={previewItem?.blob}
        title={previewItem?.filename}
        pageCount={previewItem?.pageCount}
        onDownload={
          previewItem
            ? () => downloadBase64Pdf(previewItem.base64, previewItem.filename)
            : undefined
        }
      />
    </div>
  );
}
