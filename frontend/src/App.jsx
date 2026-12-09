import { useCallback, useEffect, useRef, useState } from "react";
import Navbar from "./components/Navbar";
import { API_BASE, controlEngine, logSession, wakeAndWaitForBackend } from "./lib/api";
import AdminPage from "./pages/AdminPage";
import DateFillerPage from "./pages/DateFillerPage";
import HomePage from "./pages/HomePage";
import MergePage from "./pages/MergePage";
import SplitPage from "./pages/SplitPage";

const PATH_TO_VIEW = {
  "/": "home",
  "/date-filler": "date-filler",
  "/merge": "merge",
  "/split": "split",
  "/admin": "admin",
};

const VIEW_TO_PATH = {
  home: "/",
  "date-filler": "/date-filler",
  merge: "/merge",
  split: "/split",
  admin: "/admin",
};

function viewFromLocation() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  return PATH_TO_VIEW[path] || "home";
}

export default function App() {
  const [activeView, setActiveView] = useState(viewFromLocation);
  const [backendStatus, setBackendStatus] = useState("waking");
  const [wakeSeconds, setWakeSeconds] = useState(0);
  const wakeAbortRef = useRef(null);

  const runHealthCheck = useCallback(() => {
    wakeAbortRef.current?.abort();
    const controller = new AbortController();
    wakeAbortRef.current = controller;

    setBackendStatus("waking");
    setWakeSeconds(0);

    wakeAndWaitForBackend({
      signal: controller.signal,
      onProgress: (seconds) => {
        if (!controller.signal.aborted) {
          setWakeSeconds(seconds);
        }
      },
    }).then((ready) => {
      if (controller.signal.aborted) return;
      if (ready) {
        setBackendStatus("ready");
        try {
          const key = "pdf_editor_session_logged";
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, "1");
            logSession();
          }
        } catch {
          logSession();
        }
      } else {
        setBackendStatus("offline");
      }
    });
  }, []);

  useEffect(() => {
    runHealthCheck();
    return () => wakeAbortRef.current?.abort();
  }, [runHealthCheck]);

  const toggleEngine = useCallback(async () => {
    if (backendStatus === "ready") {
      if (!window.confirm("Turn off the PDF engine to save free hours? Active jobs will stop.")) {
        return;
      }
      wakeAbortRef.current?.abort();
      setBackendStatus("stopping");
      const res = await controlEngine("stop");
      setBackendStatus(res.ok ? "stopped" : "ready");
      if (!res.ok && res.error) {
        window.alert(res.error);
      }
      return;
    }

    if (backendStatus === "stopped" || backendStatus === "offline") {
      runHealthCheck();
    }
  }, [backendStatus, runHealthCheck]);

  useEffect(() => {
    const onPopState = () => setActiveView(viewFromLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function navigate(view) {
    const targetPath = VIEW_TO_PATH[view] || "/";
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, "", targetPath);
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7FB]">
      <Navbar
        activeView={activeView}
        onNavigate={navigate}
        backendStatus={backendStatus}
        wakeSeconds={wakeSeconds}
        backendHealthUrl={`${API_BASE}/health`}
        onToggleEngine={toggleEngine}
      />

      <main className="flex-1">
        {activeView === "home" && <HomePage onNavigate={navigate} />}
        {activeView === "date-filler" && <DateFillerPage />}
        {activeView === "merge" && <MergePage />}
        {activeView === "split" && <SplitPage />}
        {activeView === "admin" && <AdminPage onExit={() => navigate("home")} />}
      </main>

      <footer className="border-t border-slate-200/80 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p>
            <span className="font-semibold text-slate-700">OpsBM PDF</span> · Built by{" "}
            <span className="font-semibold text-slate-800">M. Arif Faisal</span>
          </p>
          <div className="flex items-center gap-4">
            <a
              href="https://www.linkedin.com/in/mariff/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 transition-colors hover:text-[#0A66C2]"
            >
              <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
              </svg>
              LinkedIn
            </a>
            <a
              href="https://github.com/ariffaisal05"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2z" />
              </svg>
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
