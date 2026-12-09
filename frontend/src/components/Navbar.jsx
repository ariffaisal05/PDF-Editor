import {
  BarChart3,
  CalendarDays,
  ExternalLink,
  FileText,
  Layers,
  Power,
  Scissors,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "date-filler", label: "BAR Date Filler", icon: CalendarDays },
  { id: "merge", label: "Merge PDF", icon: Layers },
  { id: "split", label: "Split PDF", icon: Scissors },
];

export default function Navbar({
  activeView,
  onNavigate,
  backendStatus,
  wakeSeconds = 0,
  backendHealthUrl,
  onToggleEngine,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => onNavigate("home")}
            className="group flex items-center gap-2.5 text-left focus:outline-none"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white shadow-sm transition-transform group-hover:scale-105">
              <FileText className="h-5 w-5" />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-slate-900">
              OpsBM <span className="text-brand">PDF</span>
            </span>
          </button>

          <nav className="hidden items-center gap-1 md:flex" aria-label="PDF tools">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-brand-soft text-brand"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {backendStatus === "ready" && (
            <button
              type="button"
              onClick={onToggleEngine}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
              title="Engine is ON — click to turn OFF"
            >
              <Power className="h-3 w-3" />
              <span className="hidden sm:inline">Engine ON</span>
              <span className="sm:hidden">ON</span>
            </button>
          )}
          {backendStatus === "waking" && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700"
              title="Waking up the free-tier backend server (usually 60–90s)"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
              <span>
                <span className="hidden sm:inline">Waking engine…</span>
                <span className="sm:hidden">Waking…</span>
                {wakeSeconds > 0 ? ` ${wakeSeconds}s` : ""}
              </span>
            </span>
          )}
          {backendStatus === "stopping" && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"
              title="Stopping backend container"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400" />
              <span>Stopping…</span>
            </span>
          )}
          {(backendStatus === "stopped" || backendStatus === "offline") && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleEngine}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-100"
                title="Engine is OFF — click to turn ON"
              >
                <Power className="h-3 w-3" />
                <span className="hidden sm:inline">Engine OFF</span>
                <span className="sm:hidden">OFF</span>
              </button>
              {backendStatus === "offline" && backendHealthUrl && (
                <a
                  href={backendHealthUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                  title="Open backend wake page directly"
                  aria-label="Open backend wake page directly"
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigate("admin")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors ${
              activeView === "admin"
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Admin</span>
          </button>
        </div>
      </div>

      <nav
        className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 md:hidden"
        aria-label="PDF tools mobile"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? "bg-brand-soft text-brand"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
