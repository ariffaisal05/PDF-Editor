import { useCallback, useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import { checkHealth, logSession } from "./lib/api";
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

  const runHealthCheck = useCallback(() => {
    setBackendStatus("waking");
    checkHealth()
      .then(() => setBackendStatus("ready"))
      .catch(() => setBackendStatus("offline"));
  }, []);

  useEffect(() => {
    runHealthCheck();
    try {
      const key = "pdf_editor_session_logged";
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        logSession();
      }
    } catch {
      logSession();
    }
  }, [runHealthCheck]);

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
        onRetryHealth={runHealthCheck}
      />

      <main className="flex-1">
        {activeView === "home" && <HomePage onNavigate={navigate} />}
        {activeView === "date-filler" && <DateFillerPage />}
        {activeView === "merge" && <MergePage />}
        {activeView === "split" && <SplitPage />}
        {activeView === "admin" && <AdminPage />}
      </main>

      <footer className="border-t border-slate-200/80 bg-white py-5 text-center text-xs text-slate-500">
        PDF Editor · Date Filler, Merge &amp; Split · Powered by PyMuPDF &amp; Tesseract OCR
      </footer>
    </div>
  );
}
