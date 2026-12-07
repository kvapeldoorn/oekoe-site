// oekoe.tv: statische Webstudio-export + Tautulli-proxy op /tautulli/*
// Alleen onderstaande Tautulli-commando's zijn van buitenaf bereikbaar (alleen lezen).
const ALLOWED_CMDS = new Set([
  "get_activity",
  "get_recently_added",
  "get_home_stats",
  "get_libraries",
  "get_users",
  "pms_image_proxy",
]);

// Velden die nooit publiek mogen: e-mail, Plex-tokens, IP-adressen, locaties, bestandspaden.
const SENSITIVE_KEYS = new Set([
  "email",
  "server_token",
  "ip_address",
  "ip_address_public",
  "location",
  "machine_id",
  "file",
  "session_id",
  "shared_libraries",
]);

// get_users: alleen deze velden per gebruiker doorgeven.
const USER_FIELDS = ["user_id", "username", "friendly_name", "thumb", "is_active"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Max-Age": "86400",
};

function scrub(value) {
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (!SENSITIVE_KEYS.has(k)) out[k] = scrub(v);
    }
    return out;
  }
  return value;
}

function sanitize(cmd, json) {
  if (cmd === "get_users" && Array.isArray(json?.response?.data)) {
    json.response.data = json.response.data.map((u) =>
      Object.fromEntries(USER_FIELDS.filter((f) => f in u).map((f) => [f, u[f]]))
    );
  }
  return scrub(json);
}

async function tautulli(request, env, url) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }
  if (request.method !== "GET") {
    return new Response("Method not allowed", { status: 405, headers: CORS });
  }

  const path = url.pathname.replace(/^\/tautulli/, "");
  const cmd = url.searchParams.get("cmd");
  const allowed =
    (path === "/api/v2" && ALLOWED_CMDS.has(cmd)) || path === "/pms_image_proxy";
  if (!allowed) {
    return new Response("Forbidden", { status: 403, headers: CORS });
  }

  const target = new URL("https://tautulli.oekoe.tv" + path + url.search);
  target.searchParams.set("apikey", env.TAUTULLI_API_KEY);

  const response = await fetch(target, { redirect: "follow" });
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  headers.delete("Set-Cookie");

  const type = response.headers.get("Content-Type") || "";
  if (type.includes("json")) {
    try {
      const clean = sanitize(cmd, await response.json());
      headers.delete("Content-Length");
      headers.delete("Content-Encoding");
      return new Response(JSON.stringify(clean), { status: response.status, headers });
    } catch {
      return new Response("Bad gateway", { status: 502, headers: CORS });
    }
  }

  return new Response(response.body, { status: response.status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/tautulli/")) {
      return tautulli(request, env, url);
    }
    return env.ASSETS.fetch(request);
  },
};
