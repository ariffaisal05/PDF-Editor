import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import Navbar from "./components/Navbar";
import {
  API_BASE,
  checkHealth,
  controlEngine,
  logSession,
  wakeAndWaitForBackend,
} from "./lib/api";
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
  const [toast, setToast] = useState(null);
  const activeViewRef = useRef(activeView);
  const backendStatusRef = useRef("waking");
  const wakeAbortRef = useRef(null);
  const wakePromiseRef = useRef(null);
  const toastTimerRef = useRef(null);

  activeViewRef.current = activeView;
  backendStatusRef.current = backendStatus;

  const showToast = useCallback((nextToast, autoHideMs = 0) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(nextToast);
    if (autoHideMs > 0) {
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, autoHideMs);
    }
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const runHealthCheck = useCallback(() => {
    wakeAbortRef.current?.abort();
    const controller = new AbortController();
    wakeAbortRef.current = controller;

    backendStatusRef.current = "waking";
    setBackendStatus("waking");
    setWakeSeconds(0);

    const promise = wakeAndWaitForBackend({
      signal: controller.signal,
      onWakeStart: () => {
        if (!controller.signal.aborted && activeViewRef.current === "admin") {
          showToast({
            avatar: "/avatars/avatar-3.png",
            title: "Hi there!",
            message:
              "Please wait a moment while the engine wakes up before using the tools.",
            tone: "amber",
          });
        }
      },
      onProgress: (seconds) => {
        if (!controller.signal.aborted) {
          setWakeSeconds(seconds);
        }
      },
    }).then((ready) => {
      if (controller.signal.aborted) return false;
      if (wakePromiseRef.current === promise) {
        wakePromiseRef.current = null;
      }
      if (ready) {
        backendStatusRef.current = "ready";
        setBackendStatus("ready");
        if (activeViewRef.current === "admin") {
          showToast(
            {
              avatar: "/avatars/avatar-4.png",
              title: "Engine is ON!",
              message: "You're all set—start using the tools right away.",
              tone: "emerald",
            },
            6000
          );
        }
        try {
          const key = "pdf_editor_session_logged";
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, "1");
            logSession();
          }
        } catch {
          logSession();
        }
        return true;
      }
      backendStatusRef.current = "offline";
      setBackendStatus("offline");
      return false;
    });

    wakePromiseRef.current = promise;
    return promise;
  }, [showToast]);

  const ensureBackendReady = useCallback(async () => {
    if (wakePromiseRef.current) {
      return wakePromiseRef.current;
    }
    if (backendStatusRef.current === "ready") {
      if (await checkHealth()) {
        return true;
      }
    }
    return runHealthCheck();
  }, [runHealthCheck]);

  useEffect(() => {
    runHealthCheck();
    return () => {
      wakeAbortRef.current?.abort();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [runHealthCheck]);

  useEffect(() => {
    if (activeView !== "admin") {
      dismissToast();
    } else if (backendStatusRef.current === "waking") {
      showToast({
        avatar: "/avatars/avatar-3.png",
        title: "Hi there!",
        message:
          "Please wait a moment while the engine wakes up before using the tools.",
        tone: "amber",
      });
    }
  }, [activeView, dismissToast, showToast]);

  const toggleEngine = useCallback(async () => {
    if (backendStatusRef.current === "ready") {
      if (!window.confirm("Turn off the PDF engine to save free hours? Active jobs will stop.")) {
        return;
      }
      wakeAbortRef.current?.abort();
      wakePromiseRef.current = null;
      backendStatusRef.current = "stopping";
      setBackendStatus("stopping");
      const res = await controlEngine("stop");
      if (res.ok) {
        backendStatusRef.current = "stopped";
        setBackendStatus("stopped");
        if (activeViewRef.current === "admin") {
          showToast(
            {
              avatar: "/avatars/avatar-2.png",
              title: "Engine is OFF!",
              message: "Click the Engine OFF button anytime to turn it back on.",
              tone: "slate",
            },
            6000
          );
        }
      } else {
        backendStatusRef.current = "ready";
        setBackendStatus("ready");
        if (res.error) window.alert(res.error);
      }
      return;
    }

    if (backendStatusRef.current === "stopped" || backendStatusRef.current === "offline") {
      runHealthCheck();
    }
  }, [runHealthCheck, showToast]);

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
      <Navbar activeView={activeView} onNavigate={navigate} />

      {activeView === "admin" && toast && (
        <div
          role="status"
          className={`fixed right-4 top-[72px] z-40 flex w-[calc(100vw-2rem)] max-w-sm items-center gap-3 rounded-2xl border bg-white/95 p-3 shadow-xl backdrop-blur ${
            toast.tone === "emerald"
              ? "border-emerald-200"
              : toast.tone === "amber"
                ? "border-amber-200"
                : "border-slate-200"
          }`}
        >
          <img
            src={toast.avatar}
            alt=""
            className="h-14 w-14 shrink-0 object-contain"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold text-slate-900">{toast.title}</p>
            <p className="mt-0.5 text-xs leading-snug text-slate-600">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            className="self-start rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <main className="flex-1">
        {activeView === "home" && <HomePage onNavigate={navigate} />}
        <div className={activeView === "date-filler" ? "" : "hidden"}>
          <DateFillerPage
            ensureBackendReady={ensureBackendReady}
            backendStatus={backendStatus}
          />
        </div>
        <div className={activeView === "merge" ? "" : "hidden"}>
          <MergePage
            ensureBackendReady={ensureBackendReady}
            backendStatus={backendStatus}
          />
        </div>
        <div className={activeView === "split" ? "" : "hidden"}>
          <SplitPage
            ensureBackendReady={ensureBackendReady}
            backendStatus={backendStatus}
          />
        </div>
        {activeView === "admin" && (
          <AdminPage
            onExit={() => navigate("home")}
            backendStatus={backendStatus}
            wakeSeconds={wakeSeconds}
            backendHealthUrl={`${API_BASE}/health`}
            onToggleEngine={toggleEngine}
            ensureBackendReady={ensureBackendReady}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <img
              src="/avatars/avatar-1.png"
              alt="M. Arif Faisal"
              className="h-9 w-9 shrink-0 object-contain"
            />
            <p>
              <span className="font-semibold text-slate-700">OpsBM PDF</span> · Built by{" "}
              <span className="font-semibold text-slate-800">M. Arif Faisal</span>
            </p>
          </div>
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
