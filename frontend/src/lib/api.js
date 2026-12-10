export const API_BASE = (
  import.meta.env.VITE_API_URL || "http://localhost:7860"
).replace(/\/+$/, "");

const SESSION_STORAGE_KEY = "pdf_editor_session_id";

function generateUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const val = char === "x" ? rand : (rand & 0x3) | 0x8;
    return val.toString(16);
  });
}

export function getSessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!id) {
      id = generateUuid();
      sessionStorage.setItem(SESSION_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return generateUuid();
  }
}

async function parseError(response) {
  try {
    const data = await response.json();
    if (typeof data?.detail === "string" && data.detail.trim()) {
      return data.detail;
    }
    if (typeof data?.message === "string" && data.message.trim()) {
      return data.message;
    }
  } catch {
    // Ignore non-JSON error responses
  }
  return `Server returned an error (${response.status}).`;
}

async function apiFetch(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch {
    throw new Error(
      "Could not reach the PDF backend. If the free-tier server is sleeping, wait ~60–90s while it wakes up and try again."
    );
  }

  if (!response.ok) {
    const error = new Error(await parseError(response));
    error.status = response.status;
    throw error;
  }
  return response;
}

export async function checkHealth(outerSignal) {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) return false;
    outerSignal.addEventListener("abort", onAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${API_BASE}/health`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const data = await response.json();
    return data?.status === "ok";
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    if (outerSignal) {
      outerSignal.removeEventListener("abort", onAbort);
    }
  }
}

function waitWithSignal(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

export async function controlEngine(action) {
  try {
    const response = await fetch("/api/engine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await response.json().catch(() => null);
    return {
      ok: response.ok && Boolean(data?.ok),
      error: data?.error || "",
    };
  } catch {
    return { ok: false, error: "Could not reach engine control endpoint." };
  }
}

export async function wakeAndWaitForBackend({
  maxWaitMs = 120000,
  intervalMs = 4000,
  onWakeStart,
  onProgress,
  signal,
} = {}) {
  const startedAt = Date.now();
  let wakeSent = false;

  while (!signal?.aborted) {
    const ok = await checkHealth(signal);
    if (signal?.aborted) return false;
    if (ok) return true;

    if (!wakeSent) {
      wakeSent = true;
      onWakeStart?.();
      await controlEngine("wake");
      if (signal?.aborted) return false;
    }

    const elapsedMs = Date.now() - startedAt;
    if (elapsedMs >= maxWaitMs) return false;

    onProgress?.(Math.floor(elapsedMs / 1000));
    await waitWithSignal(intervalMs, signal);
  }
  return false;
}

export async function logSession() {
  try {
    await fetch(`${API_BASE}/api/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: getSessionId() }),
    });
  } catch {
    // Session logging is best-effort and never blocks the UI.
  }
}

export async function inspectPdf(file, maxThumbnails = 60) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("max_thumbnails", String(maxThumbnails));
  const response = await apiFetch("/api/pdf/inspect", {
    method: "POST",
    body: formData,
  });
  return response.json();
}

export async function renderPdfPageUrl(fileOrBlob, page = 1, scale = 1.5, signal) {
  const formData = new FormData();
  formData.append("file", fileOrBlob, fileOrBlob.name || "preview.pdf");
  formData.append("page", String(page));
  formData.append("scale", String(scale));
  const response = await apiFetch("/api/pdf/render-page", {
    method: "POST",
    body: formData,
    signal,
  });
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export async function processDateFill(files, selectedDate) {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append("files", file, file.name);
  });
  formData.append("selected_date", selectedDate);
  formData.append("session_id", getSessionId());
  const response = await apiFetch("/api/date-fill", {
    method: "POST",
    body: formData,
  });
  return response.json();
}

export async function mergePdfs(files, plan = null) {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append("files", file, file.name);
  });
  if (plan) {
    formData.append("plan_json", JSON.stringify(plan));
  }
  formData.append("session_id", getSessionId());
  const response = await apiFetch("/api/merge", {
    method: "POST",
    body: formData,
  });
  return response.json();
}

export async function splitPdf(file, mode, rangesText = "", pageGroups = null) {
  const formData = new FormData();
  formData.append("file", file, file.name);
  formData.append("mode", mode);
  formData.append("ranges_text", rangesText);
  if (mode === "groups" && pageGroups) {
    formData.append("groups_json", JSON.stringify(pageGroups));
  }
  formData.append("session_id", getSessionId());
  const response = await apiFetch("/api/split", {
    method: "POST",
    body: formData,
  });
  return response.json();
}

export async function fetchAnalytics(password, days) {
  const response = await apiFetch("/api/analytics/summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password, days }),
  });
  return response.json();
}
