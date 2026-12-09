import {
  ArrowRight,
  CalendarDays,
  Layers,
  ScanText,
  Scissors,
  ShieldCheck,
} from "lucide-react";

const TOOLS = [
  {
    id: "date-filler",
    title: "PDF Date Filler",
    description:
      "Detect Indonesian ('Hari ini', 'tanggal') or English ('Today') date labels, insert updated dates, and clean interactive elements while keeping signatures visible.",
    icon: CalendarDays,
    iconBg: "bg-red-50 text-brand",
    badge: "Text & OCR",
  },
  {
    id: "merge",
    title: "Merge PDF",
    description:
      "Combine multiple PDF files into a single document. Drag and drop file cards to set their exact page order before merging.",
    icon: Layers,
    iconBg: "bg-emerald-50 text-emerald-600",
    badge: "Drag & Reorder",
  },
  {
    id: "split",
    title: "Split PDF",
    description:
      "Separate every page into its own PDF or select custom page ranges visually from page thumbnails.",
    icon: Scissors,
    iconBg: "bg-orange-50 text-orange-600",
    badge: "Visual Pages",
  },
];

export default function HomePage({ onNavigate }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
          Fast, simple PDF workspace
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Every PDF tool you need in one place
        </h1>
        <p className="mt-3 text-base text-slate-600">
          Fill document dates automatically—including scanned PDFs—or merge and split
          your files in seconds.
        </p>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onNavigate(tool.id)}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition-all duration-150 hover:-translate-y-1 hover:border-brand/40 hover:shadow-lg"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-xl ${tool.iconBg}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                    {tool.badge}
                  </span>
                </div>

                <h2 className="mt-5 text-lg font-bold text-slate-900 group-hover:text-brand">
                  {tool.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {tool.description}
                </p>
              </div>

              <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
                <span>Open tool</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-10 grid gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 sm:grid-cols-2">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <ScanText className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Text &amp; Scanned OCR Support
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
              Automatically falls back to English + Indonesian OCR when a PDF is a scan,
              while clearing old dates cleanly.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Signature-Safe Cleanup
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
              Date Filler flattens visible signatures and QR stamps before removing
              interactive form fields, annotations, and links.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
