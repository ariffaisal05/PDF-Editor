import { useRef, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import Dropzone from "../components/Dropzone";
import PdfPreviewModal from "../components/PdfPreviewModal";
import ProcessingOverlay from "../components/ProcessingOverlay";
import { processDateFill } from "../lib/api";
import {
  base64ToBlob,
  downloadAllBase64,
  downloadBase64Pdf,
  formatDatePreviews,
  formatFileSize,
} from "../lib/pdfDownload";

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function DateFillerPage({ ensureBackendReady, backendStatus }) {
  const addMoreRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [batchResult, setBatchResult] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);

  const previews = formatDatePreviews(selectedDate);

  function addFiles(incoming) {
    setFiles((prev) => [...prev, ...incoming]);
    setBatchResult(null);
    setError("");
  }

  function removeFile(index) {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
    setBatchResult(null);
  }

  function resetAll() {
    setFiles([]);
    setBatchResult(null);
    setError("");
    setPreviewItem(null);
  }

  async function handleProcess() {
    if (files.length === 0 || processing) return;
    setProcessing(true);
    setError("");
    try {
      if (ensureBackendReady && !(await ensureBackendReady())) {
        throw new Error(
          "Looks like the kitchen is taking a quick break. Please try again in a moment."
        );
      }
      const response = await processDateFill(files, selectedDate);
      setBatchResult(response);
    } catch (err) {
      setError(err.message || "Failed to process PDFs.");
    } finally {
      setProcessing(false);
    }
  }

  const successfulFiles =
    batchResult?.files.filter((item) => item.result?.success && item.pdf_base64) || [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            BAR Date Filler
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Unggah berkas PDF, pilih tanggal, dan sistem akan mengisi label tanggal yang
            terdeteksi serta menghapus konten PDF interaktif.
          </p>
        </div>
        {files.length > 0 && (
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

      {files.length === 0 ? (
        <Dropzone
          multiple
          buttonLabel="Select PDF files"
          helperText="or drop one or more PDFs here"
          onFilesSelected={addFiles}
        />
      ) : !batchResult ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900">
                Selected files ({files.length})
              </h2>
              <div>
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
                <button
                  type="button"
                  onClick={() => addMoreRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add more PDFs
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {files.map((file, idx) => (
                <div
                  key={`${file.name}-${file.size}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {file.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatFileSize(file.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFile(idx)}
                    disabled={processing}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    aria-label={`Remove ${file.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-20">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CalendarDays className="h-4 w-4 text-brand" />
              <span>Date to insert</span>
            </div>

            <input
              type="date"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              className="mt-3 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />

            <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3.5 text-xs">
              <div>
                <span className="font-semibold text-slate-500">Indonesian format:</span>
                <p className="mt-0.5 font-semibold text-slate-800">{previews.indonesian}</p>
              </div>
              <div className="border-t border-slate-200/80 pt-2">
                <span className="font-semibold text-slate-500">English (&ldquo;Today&rdquo;):</span>
                <p className="mt-0.5 font-semibold text-slate-800">{previews.english}</p>
              </div>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleProcess}
              disabled={processing}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-brand/20 transition-all hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-65"
            >
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Processing {files.length} PDF(s)…</span>
                </>
              ) : (
                <span>Process PDFs</span>
              )}
            </button>

            {processing && (
              <p className="mt-2.5 text-center text-xs text-slate-500">
                Scanned PDFs run 300-DPI OCR and may take a few extra seconds.
              </p>
            )}
          </aside>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Processing complete — {batchResult.success_count} of {batchResult.total} PDF(s) ready
                </h2>
                <p className="text-xs text-slate-600">
                  Completed in {batchResult.duration_seconds}s. Review each result before downloading.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {successfulFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadAllBase64(successfulFiles)}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-brand/20 hover:bg-brand-dark"
                >
                  <Download className="h-4 w-4" />
                  Download all ({successfulFiles.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setBatchResult(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Edit batch / date
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {batchResult.files.map((item, idx) => {
              const res = item.result || {};
              const ok = Boolean(res.success && item.pdf_base64);
              return (
                <div
                  key={`${item.source}-${idx}`}
                  className={`rounded-2xl border bg-white p-5 shadow-sm ${
                    ok ? "border-slate-200" : "border-red-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {item.source}
                      </p>
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          ok
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {ok ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Ready · {res.detection_method || "Text"}
                          </>
                        ) : (
                          <>
                            <AlertCircle className="h-3 w-3" />
                            Needs attention
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  {!ok ? (
                    <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700">
                      {res.message || "Could not process this file."}
                    </p>
                  ) : (
                    <>
                      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-slate-50 p-3 text-xs">
                        <div>
                          <dt className="text-slate-500">Page</dt>
                          <dd className="font-semibold text-slate-900">{res.page}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Labels found</dt>
                          <dd className="font-semibold text-slate-900">{res.detected_text}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Date inserted</dt>
                          <dd className="font-semibold text-slate-900">{res.inserted_date}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Cleaned items</dt>
                          <dd className="font-semibold text-slate-900">
                            {res.removed_widgets}w · {res.removed_annotations}a · {res.removed_links}l
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewItem({
                              filename: item.filename,
                              blob: base64ToBlob(item.pdf_base64),
                              page: res.page || 1,
                              base64: item.pdf_base64,
                            })
                          }
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadBase64Pdf(item.pdf_base64, item.filename)
                          }
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-dark"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <PdfPreviewModal
        isOpen={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        fileBlob={previewItem?.blob}
        title={previewItem?.filename}
        initialPage={previewItem?.page || 1}
        onDownload={
          previewItem
            ? () => downloadBase64Pdf(previewItem.base64, previewItem.filename)
            : undefined
        }
      />

      <ProcessingOverlay
        visible={processing}
        phase={backendStatus === "ready" ? "working" : "waking"}
      />
    </div>
  );
}
