import { useState } from "react";
import {
  Activity,
  Database,
  ExternalLink,
  Loader2,
  Lock,
  LogOut,
  Power,
  RefreshCw,
} from "lucide-react";
import { fetchAnalytics } from "../lib/api";

const RANGE_OPTIONS = [
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "All time", days: null },
];

const TOOL_COLORS = {
  date_filler: "#60A5FA",
  merge: "#34D399",
  split: "#F97316",
};

function ToolBarChart({ rows }) {
  const maxJobs = Math.max(1, ...rows.map((r) => r.jobs));
  const chartHeight = 180;
  const chartWidth = 460;
  const padTop = 24;
  const padBottom = 34;
  const plotHeight = chartHeight - padTop - padBottom;
  const slotWidth = chartWidth / Math.max(1, rows.length);

  return (
    <svg
      viewBox={`0 0 ${chartWidth} ${chartHeight}`}
      className="h-56 w-full"
      role="img"
      aria-label="Job type comparison bar chart"
    >
      {[0, 0.5, 1].map((fraction) => {
        const y = padTop + plotHeight * (1 - fraction);
        return (
          <line
            key={fraction}
            x1={24}
            x2={chartWidth - 16}
            y1={y}
            y2={y}
            stroke="#E2E8F0"
            strokeDasharray="3 3"
          />
        );
      })}

      {rows.map((row, idx) => {
        const barWidth = 54;
        const x = idx * slotWidth + (slotWidth - barWidth) / 2;
        const barHeight = (row.jobs / maxJobs) * plotHeight;
        const y = padTop + (plotHeight - barHeight);
        const color = TOOL_COLORS[row.key] || "#60A5FA";
        return (
          <g key={row.key}>
            <rect
              x={x}
              y={y}
              width={barWidth}
              height={Math.max(barHeight, 2)}
              rx={6}
              fill={color}
            />
            <text
              x={x + barWidth / 2}
              y={y - 6}
              textAnchor="middle"
              className="fill-slate-700 text-[12px] font-bold"
            >
              {row.jobs}
            </text>
            <text
              x={x + barWidth / 2}
              y={chartHeight - 10}
              textAnchor="middle"
              className="fill-slate-600 text-[12px] font-medium"
            >
              {row.tool}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function TimelineChart({ timeline }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!timeline.length) {
    return (
      <p className="py-12 text-center text-sm text-slate-500">
        No activity recorded in this time range yet.
      </p>
    );
  }

  const width = 680;
  const height = 240;
  const padLeft = 38;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxCount = Math.max(
    1,
    ...timeline.map((row) => Math.max(row.sessions, row.jobs))
  );

  const xFor = (idx) =>
    timeline.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (timeline.length - 1)) * plotW;

  const yFor = (val) => padTop + plotH - (val / maxCount) * plotH;

  const sessionsPath = timeline
    .map((row, i) => `${i === 0 ? "M" : "L"} ${xFor(i)} ${yFor(row.sessions)}`)
    .join(" ");
  const jobsPath = timeline
    .map((row, i) => `${i === 0 ? "M" : "L"} ${xFor(i)} ${yFor(row.jobs)}`)
    .join(" ");

  const labelStep = Math.max(1, Math.ceil(timeline.length / 7));

  return (
    <div className="relative">
      <div className="mb-2 flex items-center justify-end gap-4 text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <span className="h-2.5 w-2.5 rounded-full bg-[#60A5FA]" />
          Sessions
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <span className="h-2.5 w-2.5 rounded-full bg-[#F97316]" />
          Jobs
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-64 w-full"
        role="img"
        aria-label="Sessions and jobs over time"
      >
        {[0, 0.5, 1].map((fraction) => {
          const y = padTop + plotH * (1 - fraction);
          const value = Math.round(maxCount * fraction);
          return (
            <g key={fraction}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[11px]"
              >
                {value}
              </text>
            </g>
          );
        })}

        <path d={sessionsPath} fill="none" stroke="#60A5FA" strokeWidth="3" />
        <path d={jobsPath} fill="none" stroke="#F97316" strokeWidth="3" />

        {timeline.map((row, idx) => {
          const x = xFor(idx);
          const showLabel =
            idx % labelStep === 0 || idx === timeline.length - 1;
          return (
            <g
              key={row.date}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <circle
                cx={x}
                cy={yFor(row.sessions)}
                r={hoverIdx === idx ? 6 : 4}
                fill="#60A5FA"
                stroke="white"
                strokeWidth="1.5"
              />
              <circle
                cx={x}
                cy={yFor(row.jobs)}
                r={hoverIdx === idx ? 6 : 4}
                fill="#F97316"
                stroke="white"
                strokeWidth="1.5"
              />
              <rect
                x={x - 14}
                y={padTop}
                width={28}
                height={plotH}
                fill="transparent"
              />
              {showLabel && (
                <text
                  x={x}
                  y={height - 12}
                  textAnchor="middle"
                  className="fill-slate-500 text-[11px]"
                >
                  {row.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && timeline[hoverIdx] && (
        <div className="mt-2 inline-flex items-center gap-3 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">
          <span className="font-bold">{timeline[hoverIdx].date}</span>
          <span className="text-sky-300">
            Sessions: {timeline[hoverIdx].sessions}
          </span>
          <span className="text-orange-300">
            Jobs: {timeline[hoverIdx].jobs}
          </span>
        </div>
      )}
    </div>
  );
}

export default function AdminPage({
  onExit,
  backendStatus = "ready",
  wakeSeconds = 0,
  backendHealthUrl,
  onToggleEngine,
  ensureBackendReady,
}) {
  const [password, setPassword] = useState("");
  const [unlockedPassword, setUnlockedPassword] = useState("");
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadDashboard(pwd, selectedDays) {
    setLoading(true);
    setError("");
    try {
      if (ensureBackendReady && !(await ensureBackendReady())) {
        throw new Error("Backend is still offline. Try waking the engine and retry.");
      }
      const summary = await fetchAnalytics(pwd, selectedDays);
      setData(summary);
      setUnlockedPassword(pwd);
    } catch (err) {
      setError(err.message || "Could not load analytics.");
      if (err.status === 401) {
        setUnlockedPassword("");
        setData(null);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleUnlock(event) {
    event.preventDefault();
    if (!password) return;
    loadDashboard(password, days);
  }

  function handleExit() {
    setUnlockedPassword("");
    setPassword("");
    setData(null);
    setError("");
    onExit?.();
  }

  if (!unlockedPassword || !data) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <form
          onSubmit={handleUnlock}
          className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-center text-xl font-extrabold text-slate-900">
            Usage Analytics
          </h1>
          <p className="mt-1 text-center text-xs text-slate-500">
            Enter your admin password to unlock private traffic metrics.
          </p>

          {backendStatus === "waking" && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-center text-xs font-medium text-amber-700">
              Waking engine…{wakeSeconds > 0 ? ` ${wakeSeconds}s` : ""}
            </p>
          )}
          {(backendStatus === "stopped" || backendStatus === "offline") && (
            <p className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-center text-xs font-medium text-slate-600">
              Engine is currently off — unlocking will wake it automatically.
            </p>
          )}

          <label
            htmlFor="admin-password"
            className="mt-6 block text-xs font-semibold text-slate-700"
          >
            Admin password
          </label>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            autoFocus
          />

          {error && (
            <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !password}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Unlocking…</span>
              </>
            ) : (
              <span>Unlock analytics</span>
            )}
          </button>

          {onExit && (
            <button
              type="button"
              onClick={handleExit}
              className="mt-3 w-full rounded-xl py-2 text-center text-xs font-semibold text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            >
              ← Back to home
            </button>
          )}
        </form>
      </div>
    );
  }

  const m = data.metrics;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Usage Analytics
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Jobs by tool: BAR date filler {m.operations.date_filler} · merge{" "}
            {m.operations.merge} · split {m.operations.split}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {backendStatus === "ready" && (
            <button
              type="button"
              onClick={onToggleEngine}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
              title="Engine is ON — click to turn OFF"
            >
              <Power className="h-3.5 w-3.5" />
              Engine ON
            </button>
          )}
          {backendStatus === "waking" && (
            <span
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700"
              title="Waking up the free-tier backend server (usually 60–90s)"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
              Waking engine…{wakeSeconds > 0 ? ` ${wakeSeconds}s` : ""}
            </span>
          )}
          {backendStatus === "stopping" && (
            <span
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600"
              title="Stopping backend container"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400" />
              Stopping…
            </span>
          )}
          {(backendStatus === "stopped" || backendStatus === "offline") && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleEngine}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
                title="Engine is OFF — click to turn ON"
              >
                <Power className="h-3.5 w-3.5" />
                Engine OFF
              </button>
              {backendStatus === "offline" && backendHealthUrl && (
                <a
                  href={backendHealthUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  title="Open backend wake page directly"
                  aria-label="Open backend wake page directly"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}

          <div className="flex rounded-xl border border-slate-200 bg-white p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => {
                  setDays(opt.days);
                  loadDashboard(unlockedPassword, opt.days);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  days === opt.days
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadDashboard(unlockedPassword, days)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Exit
          </button>
        </div>
      </div>

      {data.truncated && (
        <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
          Showing the latest 10,000 events. Choose a shorter range for recent data.
        </p>
      )}

      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">App sessions (approx.)</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{m.sessions}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Processing jobs</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{m.jobs}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">PDFs processed</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{m.total_files}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Successful PDFs</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900">{m.successes}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {m.failures} failed
            </span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Fully successful jobs</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {m.successful_jobs} / {m.jobs}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Average job time</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {m.avg_duration_seconds != null ? `${m.avg_duration_seconds}s` : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Average batch size</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {m.avg_batch_size != null ? m.avg_batch_size : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Largest batch</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{m.largest_batch}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Job type comparison</h2>
          <div className="mt-3">
            <ToolBarChart rows={data.tool_rows} />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 font-semibold">Tool</th>
                  <th className="py-2 font-semibold">Jobs</th>
                  <th className="py-2 font-semibold">Successful</th>
                  <th className="py-2 font-semibold">Failed</th>
                  <th className="py-2 font-semibold">Avg time (s)</th>
                </tr>
              </thead>
              <tbody>
                {data.tool_rows.map((row) => (
                  <tr key={row.key} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 font-semibold text-slate-900">{row.tool}</td>
                    <td className="py-2 text-slate-700">{row.jobs}</td>
                    <td className="py-2 text-emerald-700">{row.successful}</td>
                    <td className="py-2 text-red-600">{row.failed}</td>
                    <td className="py-2 text-slate-700">{row.average_seconds}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Sessions and jobs over time
          </h2>
          <div className="mt-3">
            <TimelineChart timeline={data.timeline} />
          </div>
          {data.timeline.length > 0 && (
            <div className="mt-4 max-h-48 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 font-semibold">Date</th>
                    <th className="py-2 font-semibold">Sessions</th>
                    <th className="py-2 font-semibold">Jobs</th>
                  </tr>
                </thead>
                <tbody>
                  {data.timeline.map((row) => (
                    <tr key={row.date} className="border-b border-slate-100 last:border-0">
                      <td className="py-1.5 font-medium text-slate-900">{row.label}</td>
                      <td className="py-1.5 text-slate-700">{row.sessions}</td>
                      <td className="py-1.5 text-slate-700">{row.jobs}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">
            Detection method &amp; language
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="font-semibold text-slate-500">Detection methods</p>
              {Object.keys(data.detection_methods).length ? (
                <ul className="mt-2 space-y-1">
                  {Object.entries(data.detection_methods).map(([k, v]) => (
                    <li key={k} className="flex justify-between font-semibold text-slate-800">
                      <span>{k}</span>
                      <span>{v}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-slate-400">No data</p>
              )}
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="font-semibold text-slate-500">Languages</p>
              {Object.keys(data.languages).length ? (
                <ul className="mt-2 space-y-1">
                  {Object.entries(data.languages).map(([k, v]) => (
                    <li key={k} className="flex justify-between font-semibold text-slate-800">
                      <span>{k}</span>
                      <span>{v}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-slate-400">No data</p>
              )}
            </div>
          </div>
          {!data.detection_methods?.OCR && (
            <p className="mt-2.5 text-xs text-slate-500">
              No OCR usage recorded in this time range.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Failure categories</h2>
          <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs">
            {Object.keys(data.errors).length ? (
              <ul className="space-y-1.5">
                {Object.entries(data.errors).map(([k, v]) => (
                  <li key={k} className="flex justify-between font-semibold text-slate-800">
                    <span>{k}</span>
                    <span>{v}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-medium text-slate-600">No failures recorded</p>
            )}
          </div>
          {m.slowest_seconds != null && (
            <p className="mt-2.5 text-xs text-slate-500">
              Slowest processing job: {m.slowest_seconds}s
            </p>
          )}
        </section>
      </div>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-xs shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <p className="font-bold text-slate-900">
              Supabase Keep-Alive Status (excluded from analytics charts)
            </p>
            <p className="text-slate-500">
              {data.last_keepalive
                ? `Last ping: ${new Date(data.last_keepalive.pinged_at).toLocaleString()} — "${data.last_keepalive.note}"`
                : "No keep-alive pings recorded yet in public.keepalive_pings."}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-600">
          <Activity className="h-3.5 w-3.5" />
          Separate table
        </span>
      </section>
    </div>
  );
}
