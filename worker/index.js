// oekoe.tv: statische Webstudio-export + Tautulli-proxy op /tautulli/*
// Alleen onderstaande Tautulli-commando's zijn van buitenaf bereikbaar (alleen lezen).
const ALLOWED_CMDS = new Set([
  "get_activity",
  "get_recently_added",
  "get_home_stats",
  "get_libraries",
  "pms_image_proxy",
]);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Max-Age": "86400",
};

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
