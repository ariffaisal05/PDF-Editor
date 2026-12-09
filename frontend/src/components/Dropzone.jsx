import { useRef, useState } from "react";
import { FileUp } from "lucide-react";

function isPdfFile(file) {
  return (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  );
}

export default function Dropzone({
  multiple = false,
  buttonLabel = "Select PDF files",
  helperText = "or drop PDFs here",
  onFilesSelected,
  compact = false,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  function handleIncoming(fileList) {
    const incoming = Array.from(fileList || []);
    const pdfs = incoming.filter(isPdfFile);
    if (pdfs.length === 0) {
      setError("Please select valid PDF (.pdf) files.");
      return;
    }
    if (pdfs.length < incoming.length) {
      setError("Some non-PDF files were skipped.");
    } else {
      setError("");
    }
    onFilesSelected(multiple ? pdfs : [pdfs[0]]);
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        handleIncoming(event.dataTransfer.files);
      }}
      className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed transition-all ${
        compact ? "px-6 py-8" : "px-6 py-16 sm:py-20"
      } ${
        dragging
          ? "border-brand bg-brand-soft/70 scale-[1.01]"
          : "border-slate-300 bg-white hover:border-brand/60 hover:bg-slate-50/70"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple={multiple}
        className="hidden"
        onChange={(event) => {
          handleIncoming(event.target.files);
          event.target.value = "";
        }}
      />

      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        <FileUp className="h-7 w-7" />
      </div>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="rounded-xl bg-brand px-7 py-3.5 text-base font-bold text-white shadow-md shadow-brand/20 transition-all hover:bg-brand-dark active:scale-[0.99]"
      >
        {buttonLabel}
      </button>

      <p className="mt-3 text-sm font-medium text-slate-500">{helperText}</p>
      {error && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
          {error}
        </p>
      )}
    </div>
  );
}
