// shortcut: /api/engine has no user auth so any visitor can toggle wake/stop; gate stop behind ANALYTICS_PASSWORD if exposed outside the team.

const SNAP_API = "https://snapdeploy.dev/api/mobile";
let cachedContainerId = "";

async function snapRequest(path, apiKey, method = "GET") {
  const response = await fetch(`${SNAP_API}${path}`, {
    method,
    headers: { "X-API-Key": apiKey },
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: response.ok, status: response.status, data };
}

async function resolveContainerId(apiKey) {
  const configured = process.env.SNAPDEPLOY_CONTAINER_ID?.trim();
  if (configured) return configured;
  if (cachedContainerId) return cachedContainerId;

  const listed = await snapRequest("/containers", apiKey);
  if (!listed.ok) {
    throw new Error(
      listed.data?.error || listed.data?.message || `Failed to list containers (${listed.status}).`
    );
  }

  const containers = Array.isArray(listed.data)
    ? listed.data
    : listed.data?.containers || listed.data?.data || [];

  let hostHint = "";
  try {
    if (process.env.VITE_API_URL) {
      hostHint = new URL(process.env.VITE_API_URL).hostname.split(".")[0].toLowerCase();
    }
  } catch {
    // Ignore malformed VITE_API_URL
  }

  const match =
    containers.find((item) => {
      const text = JSON.stringify(item).toLowerCase();
      return (hostHint && text.includes(hostHint)) || text.includes("pdf-editor");
    }) || (containers.length === 1 ? containers[0] : null);

  const id = match?.id || match?.container_id || match?.containerId;
  if (!id) {
    throw new Error("Could not match your PDF Editor container. Set SNAPDEPLOY_CONTAINER_ID.");
  }
  cachedContainerId = String(id);
  return cachedContainerId;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const action = body?.action;
  if (action !== "wake" && action !== "stop") {
    return res.status(400).json({ ok: false, error: "Action must be 'wake' or 'stop'." });
  }

  const apiKey = process.env.SNAPDEPLOY_API_KEY?.trim();
  if (!apiKey) {
    return res.status(503).json({ ok: false, error: "SNAPDEPLOY_API_KEY is not configured." });
  }

  try {
    const id = await resolveContainerId(apiKey);
    if (action === "wake") {
      let result = await snapRequest(`/containers/${id}/wake`, apiKey, "POST");
      if (!result.ok) {
        result = await snapRequest(`/containers/${id}/start`, apiKey, "POST");
      }
      const msg = String(result.data?.message || result.data?.error || "").toLowerCase();
      if (result.ok || msg.includes("already running")) {
        return res.status(200).json({ ok: true, action: "wake" });
      }
      return res.status(result.status || 502).json({
        ok: false,
        error: result.data?.error || result.data?.message || "Failed to wake container.",
      });
    }

    const result = await snapRequest(`/containers/${id}/stop`, apiKey, "POST");
    if (!result.ok) {
      return res.status(result.status || 502).json({
        ok: false,
        error: result.data?.error || result.data?.message || "Failed to stop container.",
      });
    }
    return res.status(200).json({ ok: true, action: "stop" });
  } catch (error) {
    return res.status(502).json({ ok: false, error: error.message || "SnapDeploy API error." });
  }
}
