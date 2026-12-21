var http = require("http");
var os = require("os");
var fs = require("fs");
var path = require("path");
var { Readable } = require("stream");
var url = require("url");
var { URL } = require("url");
var { parseHTML } = require("linkedom");
var crypto = require("crypto");
var setCookie = require("set-cookie-parser");
var urlModule = require("url");
var dns = require("dns");
var https = require("https");
try {
  dns.setServers(["1.1.1.1", "1.0.0.1"]);
} catch (e) {
  // DNS override not supported in this Node build
}
var PORT = process.env.PORT || 4000;
var BASE_URL = b64d("aHR0cHM6Ly93d3cuZmlsbW92aXBsZXguY29t==");
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36";
var BASE_URL_GLEDAJ = b64d("aHR0cHM6Ly9nbGVkYWpkb21hY2UuY29t");
var NEW_IFRAME_BASE = `/player?url=`;
function b64d(s) { return Buffer.from(s, "base64").toString("utf8"); }
function fetchWithTimeout(url, opts = {}, timeoutMs = 30000, extraSignal = null) {
  return new Promise((resolve, reject) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let done = false;
    function cleanup() { if (!done) { done = true; clearTimeout(timer); if (extraSignal) extraSignal.removeEventListener("abort", onExtAbort); } }
    function onExtAbort() { if (!done) { done = true; clearTimeout(timer); ctrl.abort(); } }
    if (extraSignal) { if (extraSignal.aborted) ctrl.abort(); else extraSignal.addEventListener("abort", onExtAbort); }
    fetch(url, { ...opts, signal: ctrl.signal })
      .then(res => { cleanup(); resolve(res); })
      .catch(err => { cleanup(); if (ctrl.signal.aborted && !(extraSignal && extraSignal.aborted)) reject(new Error("fetch timeout")); else reject(err); });
  });
}
function httpsGet(urlStr, headers, method = "GET", body = null) {
  return new Promise(function (resolve, reject) {
    var u = new URL(urlStr);
    dns.resolve4(u.hostname, function (err, addrs) {
      if (err || !addrs || !addrs.length) {
        return reject(err || new Error("no A record for " + u.hostname));
      }
      var req = https.request(
        {
          hostname: addrs[0],
          path: u.pathname + u.search,
          method: method,
          headers: Object.assign({ Host: u.hostname }, headers),
          servername: u.hostname,
          family: 4,
          rejectUnauthorized: false
        },
        function (res) {
          var chunks = [];
          res.on("data", function (c) { chunks.push(c); });
          res.on("end", function () {
            var body = Buffer.concat(chunks);
            resolve(body);
          });
        }
      );
      req.on("error", function (e) {
        reject(e);
      });
      if (body) req.write(body);
      req.end();
    });
  });
}
process.on("unhandledRejection", (err) => {
  try { console.error("Unhandled rejection:", err && err.message ? err.message : err); } catch {}
});
process.on("uncaughtException", (err) => {
  try { console.error("Uncaught exception:", err && err.message ? err.message : err); } catch {}
});
function JSDOM(html) {
  const { document, window } = parseHTML(html);
  return { window, document };
}
function escapeHtml(str) {
  if (str == null) return "";
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function isValidAbsoluteUrl(value) {
  if (!value) return false;
  try {
    const url2 = new URL(value);
    return Boolean(url2.protocol && url2.host);
  } catch {
    return false;
  }
}
function base64Decode(value) {
  if (!value) return null;
  try {
    return Buffer.from(value, "base64").toString("utf8");
  } catch {
    return null;
  }
}
function decodeEmbedVid(vid) {
  if (!vid) return null;
  try {
    vid = decodeURIComponent(vid);
  } catch {
  }
  return base64Decode(vid);
}
function isByseResolvableUrl(url2) {
  const lower = String(url2 || "").toLowerCase();
  return lower.includes("filemoon") || lower.includes("bysesukior") || lower.includes("bysekoze") || lower.includes("bysevepoin") || lower.includes("n1mwq") || lower.includes("byse") || lower.includes("player.videoteka");
}
function buildEmbedResult(url2) {
  if (!url2) return null;
  return {
    url: url2,
    isFilemoon: isByseResolvableUrl(url2)
  };
}
function buildPreferredEmbedResult(urls) {
  if (!Array.isArray(urls)) return null;
  const nonFilemoonUrls = [];
  const filemoonUrls = [];
  for (const url2 of urls) {
    if (!url2) continue;
    const isFilemoon = isByseResolvableUrl(url2);
    if (isFilemoon) {
      filemoonUrls.push(url2);
    } else {
      nonFilemoonUrls.push(url2);
    }
  }
  if (filemoonUrls.length > 0) return buildEmbedResult(filemoonUrls[0]);
  if (nonFilemoonUrls.length > 0) return buildEmbedResult(nonFilemoonUrls[0]);
  return null;
}
function buildSearchUrl(search, page) {
  let url2 = BASE_URL;
  if (page > 1) url2 += `/page/${page}`;
  const params = new URLSearchParams({
    s: search || "",
    type: "",
    genre: "",
    sort: "latest"
  });
  return `${url2}?${params.toString()}`;
}
async function fetchHtml(url2) {
  try {
    const buf = await httpsGet(url2, {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Referer": b64d("aHR0cHM6Ly93d3cuZ29vZ2xlLmNvbS8=")
    });
    return buf.toString("utf8");
  } catch (err) {
    console.error("ERROR CAUSE:", err.cause || err);
    return "";
  }
}
function parseHeaderBundle(encoded) {
  if (!encoded) return [];
  try {
    const decoded = Buffer.from(encoded, "base64").toString("utf8");
    return decoded.split("|").map((entry) => entry.trim()).filter((entry) => entry && entry.includes("=")).map((entry) => {
      const [name, ...rest] = entry.split("=");
      const value = rest.join("=").trim().replace(/^['"]|['"]$/g, "");
      return [name.trim(), value];
    });
  } catch {
    return [];
  }
}
function applyCorsHeaders(res) {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("access-control-allow-headers", "x-requested-with, content-type, authorization, accept, range");
  res.setHeader("Access-Control-Max-Age", "86400");
}
function buildProxyBaseUrl(req, urlObj) {
  const forwardedProto = (req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const protocol = forwardedProto || (req.socket.encrypted ? "https" : "http");
  const forwardedHost = (req.headers["x-forwarded-host"] || "").split(",")[0].trim();
  const host = forwardedHost || req.headers.host || "localhost";
  const pathname = urlObj.pathname || "";
  const lastSlash = pathname.lastIndexOf("/");
  const directory = lastSlash > 0 ? pathname.slice(0, lastSlash).replace(/\/+$/, "") : "";
  let base = `${protocol}://${host}`;
  if (directory) {
    base += directory.startsWith("/") ? directory : `/${directory}`;
  }
  if (!base.endsWith("/")) base += "/";
  return base;
}
function getServerOrigin(req) {
  const forwardedProto = (req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const protocol = forwardedProto || (req.socket.encrypted ? "https" : "http");
  const forwardedHost = (req.headers["x-forwarded-host"] || "").split(",")[0].trim();
  const host = forwardedHost || req.headers.host || "localhost";
  return `${protocol}://${host}/`;
}
function resolvePlaylistUrl(target, baseUrl) {
  if (!target) return target;
  try {
    const origin = baseUrl ? new URL(baseUrl) : null;
    const resolved = origin ? new URL(target, origin).href : new URL(target).href;
    return resolved;
  } catch {
    return target;
  }
}
function parseJSONBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}
function decodeUN(a) {
  a = a.substring(1);
  let s3 = "";
  for (let i = 0; i < a.length; i += 3) {
    s3 += String.fromCharCode(parseInt(a.substring(i, i + 3), 16));
  }
  return s3;
}
async function requestGet(url2) {
  const response = await fetch(url2, {
    headers: {
       "Referer": b64d("aHR0cHM6Ly9ocXEudG8v"),
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
  });
  return response.text();
}
async function requestPost(url2, postData, headers) {
  const response = await fetch(url2, {
    method: "POST",
    body: JSON.stringify(postData),
    headers: {
      ...headers
    }
  });
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch (error) {
    console.error(`Invalid JSON response from ${url2}:`, text);
  }
}
function extractVideoData(pageContent) {
  const videoidMatch = pageContent.match(/'videoid': '(\d+)'/);
  const videokeyMatch = pageContent.match(/'videokey': '([^']+)'/);
  const adbnMatch = pageContent.match(/adbn = '(.*?)',$/m);
  const vMatch = pageContent.match(/orig_vid\s*\=\s*\"([^\"]+)\"/);
  const srtMatch = pageContent.match(/file2sub\(\"([^\"]+)\"/);
  if (!videoidMatch || !videokeyMatch || !adbnMatch || !vMatch) {
    return null;
  }
  return {
    videoid: videoidMatch[1],
    videokey: videokeyMatch[1],
    adbn: adbnMatch[1],
    v: vMatch[1],
    srt: srtMatch ? srtMatch[1] : ""
  };
}
function rewritePlaylist(content, proxyUrl, data, upstreamUrl) {
  const lines = content.split(/\r?\n/);
  const rewritten = [];
  let nextLineIsUrl = false;
  for (const line of lines) {
    const trimLine = line.trim();
    if (trimLine === "") {
      rewritten.push(line);
      continue;
    }
    const encodedData = data ? encodeURIComponent(data) : "";
    const makeProxyUrl = (target, type) => {
      const absoluteTarget = resolvePlaylistUrl(target, upstreamUrl);
      return `${proxyUrl}?url=${encodeURIComponent(absoluteTarget)}${encodedData ? `&data=${encodedData}` : ""}&type=${encodeURIComponent(type)}`;
    };
    if (/\bURI="([^"]+)"/i.test(trimLine)) {
      const updated = trimLine.replace(/\bURI="([^"]+)"/i, (_, uri) => {
        const proxied = makeProxyUrl(uri, "/index.m3u8");
        return `URI="${proxied}"`;
      });
      rewritten.push(updated);
      continue;
    }
    if (trimLine.toUpperCase().includes("#EXT-X-STREAM-INF")) {
      nextLineIsUrl = true;
      rewritten.push(line);
      continue;
    }
    if (nextLineIsUrl) {
      rewritten.push(makeProxyUrl(trimLine, "/index.m3u8"));
      nextLineIsUrl = false;
      continue;
    }
    if (/^#EXTINF:/i.test(trimLine) && trimLine.includes(",")) {
      const [tag, urlPart] = trimLine.split(",", 2);
      const urlValue = urlPart.trim();
      if (urlValue) {
        const proxied = makeProxyUrl(urlValue, "/index.ts");
        rewritten.push(`${tag},${proxied}`);
        continue;
      }
    }
    if (!trimLine.startsWith("#") && trimLine) {
      rewritten.push(makeProxyUrl(trimLine, "/index.ts"));
      continue;
    }
    rewritten.push(line);
  }
  return rewritten.join("\n");
}
function parseSearchResults(html, page) {
  const items = [];
  const articleRegex = /<article[^>]*class="[^"]*card[^"]*"[\s\S]*?<\/article>/gi;
  let match;
  while ((match = articleRegex.exec(html)) !== null) {
    const articleContent = match[0];
    const linkMatch = articleContent.match(/<a[^>]*href\s*=\s*["']([^"']*)["'][^>]*>/i);
    if (!linkMatch) continue;
    const link = linkMatch[1] || "";
    const imgMatch = articleContent.match(/<img[^>]*src\s*=\s*["']([^"']*)["'][^>]*>/i);
    const image = imgMatch ? imgMatch[1] : "";
    const titleMatch = articleContent.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    let titleHtml = titleMatch ? titleMatch[1] : "";
    titleHtml = titleHtml.trim();
    items.push({
      href: link,
      img: image,
      titleHtml,
      rating: "0"
    });
  }
  const hasNextPage = html.includes(`/page/${page + 1}?`);
  return { items, hasNextPage };
}
function renderSearchPage({ search, page, items, hasNextPage }) {
  const cards = items.map((movie, index) => {
    const watchUrl = `/filmoviplex/watch?url=${encodeURIComponent(movie.href)}`;
    const imgUrl = `/image-proxy?url=${encodeURIComponent(movie.img)}`;
    const title = movie.titleHtml.replace(/<[^>]*>/g, "").trim();
    return `
            <div class="flex flex-col">
                <a href="${watchUrl}" 
                   class="tv-card group relative block bg-gray-900 rounded-lg overflow-hidden border-4 border-transparent focus:border-blue-500 focus:ring-4 focus:ring-blue-600/40 transition-all duration-200 outline-none"
                   tabindex="${index + 10}">
                    
                    <div class="relative w-full aspect-[2/3] bg-gray-800 overflow-hidden">
                        <img src="${imgUrl}"
                             alt="${escapeHtml(title)}"
                             loading="lazy"
                             class="absolute inset-0 w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-300"
                             onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 300 450%22><rect fill=%22%231e293b%22 width=%22300%22 height=%22450%22/><text x=%22150%22 y=%22225%22 text-anchor=%22middle%22 fill=%22%2394a3b8%22 font-family=%22sans-serif%22 font-size=%2224%22>Nema+Slike</text></svg>';">
                        
                        <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-focus:opacity-100 transition-opacity"></div>
                    </div>

                    <div class="p-2 h-12 flex items-center bg-gray-900">
                        <h2 class="text-[11px] sm:text-xs font-semibold line-clamp-2 text-gray-300 group-focus:text-white leading-tight">
                            ${movie.titleHtml}
                        </h2>
                    </div>
                </a>
            </div>
        `;
  }).join("");
  return `<!DOCTYPE html>
<html lang="hr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>Pretraga: ${escapeHtml(search)}</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <style>
        body { background-color: #050505; color: white; -webkit-tap-highlight-color: transparent; }
        
        /* The "Grid of Truth": prevents any item from being larger than others */
        .poster-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr); /* Mobile default */
            gap: 12px;
            padding: 8px;
        }

        @media (min-width: 640px) { .poster-grid { grid-template-columns: repeat(3, 1fr); gap: 16px; } }
        @media (min-width: 1024px) { .poster-grid { grid-template-columns: repeat(5, 1fr); } }
        @media (min-width: 1440px) { .poster-grid { grid-template-columns: repeat(6, 1fr); } }

        /* Focus Animation for TV/Electron */
        .tv-card:focus {
            transform: translateY(-8px) scale(1.02);
            z-index: 10;
        }

        /* Line Clamp for titles (fallback) */
        .line-clamp-2 {
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }
    </style>
</head>
<body class="p-4 sm:p-8">
    <div class="max-w-[1600px] mx-auto">
        
        <div class="mb-8 max-w-xl mx-auto">
            <form method="get" action="/filmoviplex" class="relative group">
                <input name="s" value="${escapeHtml(search)}" placeholder="Tra\u017Ei..."
                       class="w-full bg-gray-900 border-2 border-gray-800 rounded-full py-3 px-6 pl-12 focus:border-blue-600 focus:bg-black outline-none transition-all"
                       tabindex="1">
                <span class="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500">\u{1F50D}</span>
            </form>
        </div>

        ${items.length ? `
            <div class="poster-grid">
                ${cards}
            </div>
        ` : `
            <div class="text-center opacity-50 mt-20 text-xl">Nema rezultata.</div>
        `}

        <div class="mt-16 flex justify-center items-center gap-6 pb-20">
            ${page > 1 ? `<a href="/filmoviplex?s=${encodeURIComponent(search)}&page=${page - 1}" class="p-3 bg-gray-800 rounded-lg border-2 border-transparent focus:border-white transition outline-none" tabindex="1000">PRETHODNA</a>` : ""}
            <span class="text-blue-500 font-black tracking-widest uppercase">Strana ${page}</span>
            ${hasNextPage ? `<a href="/filmoviplex?s=${encodeURIComponent(search)}&page=${page + 1}" class="p-3 bg-gray-800 rounded-lg border-2 border-transparent focus:border-white transition outline-none" tabindex="1001">SLEDE\u0106A</a>` : ""}
        </div>
		    <div class="mt-12 mb-8 text-center flex justify-center gap-4">
                <a href="javascript:history.back()" class="btn-nav focusable bg-slate-800 text-slate-300 px-8 py-3 rounded-xl border border-slate-700 font-bold">\u{1F519} Nazad</a>
                <a href="javascript:location.reload()" class="btn-nav focusable bg-blue-900 text-blue-100 px-8 py-3 rounded-xl border border-blue-800 font-bold">\u{1F504} Osvje\u017Ei</a>
            </div>
    </div>

    <script>
        document.addEventListener('keydown', (e) => {
            setTimeout(() => {
                const active = document.activeElement;
                if (active && active.classList.contains('tv-card')) {
                    active.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }, 10);
        });
    </script>
</body>
</html>`;
}
function isTvShow(html) {
  const cvEpsMatch = html.match(/<script[^>]*type\s*=\s*["']application\/json["'][^>]*id\s*=\s*["']cv-eps["'][^>]*>([\s\S]*?)<\/script>/i);
  if (cvEpsMatch) {
    try {
      const dbEpisodes = JSON.parse(cvEpsMatch[1]);
      if (dbEpisodes && typeof dbEpisodes === "object" && Object.keys(dbEpisodes).length > 0) {
        return dbEpisodes;
      }
    } catch (err) {
      console.error("Failed to parse cv-eps:", err.message);
    }
  }
  const match = html.match(/DB_EPISODES\s*=\s*(\{[\s\S]+?\});/);
  if (!match) return parseGledajDomaceSeasons(html);
  try {
    const dbEpisodes = new Function("return " + match[1])();
    return dbEpisodes;
  } catch (err) {
    console.error("Failed to parse DB_EPISODES:", err);
    return null;
  }
}
function parseGledajDomaceSeasons(html) {
  try {
    const dom = JSDOM(html);
    const doc = dom.window.document;
    const sidebar = doc.querySelector(".serie-sidebar");
    if (!sidebar) return null;
    const seasons = {};
    const panes = sidebar.querySelectorAll(".tab-content-block");
    panes.forEach((pane, index) => {
      const showExpr = pane.getAttribute("x-show") || "";
      const tabMatch = showExpr.match(/season-(\d+)/i);
      const seasonIndex = tabMatch ? Number(tabMatch[1]) : index;
      const navButton = sidebar.querySelectorAll("nav button")[seasonIndex];
      const buttonText = navButton ? navButton.textContent : "";
      const buttonSeasonMatch = buttonText.match(/(\d+)/);
      const seasonNum = buttonSeasonMatch ? Number(buttonSeasonMatch[1]) : seasonIndex + 1;
      const episodes = {};
      pane.querySelectorAll("article.epsd a[href]").forEach((link, episodeIndex) => {
        const href = link.getAttribute("href");
        if (!href) return;
        const badgeText = link.querySelector(".yellow-co")?.textContent || "";
        const badgeMatch = badgeText.match(/(\d+)\s*-\s*(\d+)/);
        const slugMatch = href.match(/-(\d+)x(\d+)\/?$/i);
        const epNum = badgeMatch ? Number(badgeMatch[2]) : slugMatch ? Number(slugMatch[2]) : episodeIndex + 1;
        if (!Number.isFinite(epNum) || epNum <= 0) return;
        episodes[epNum] = {
          href: new URL(href, BASE_URL_GLEDAJ).toString(),
          title: (link.querySelector("h2")?.textContent || `Epizoda ${epNum}`).trim(),
          date: (link.querySelector(".op5")?.textContent || "").trim(),
          thumb: link.querySelector("img")?.getAttribute("src") || ""
        };
      });
      if (Object.keys(episodes).length) {
        seasons[seasonNum] = episodes;
      }
    });
    return Object.keys(seasons).length ? seasons : null;
  } catch (err) {
    console.error("Failed to parse GledajDomace seasons:", err.message);
    return null;
  }
}
function extractIframeFromMovie(html) {
  let server1 = null;
  let server2 = null;
  //console.log("--- START extractIframeFromMovie ---");
  const onclickRegex = /<a[^>]*onclick\s*=\s*"([^"]*)"[^>]*>(.*?)<\/a>/gis;
  let onclickMatch;
  while ((onclickMatch = onclickRegex.exec(html)) !== null) {
    const onclick = onclickMatch[1];
    const text = onclickMatch[2];
    //console.log("[ONCLICK RAW]", text, onclick);
    const match = onclick && onclick.match(/loadEmbed\(this,\s*'[^']*embed\.php\?vid=([^'"]+)'/);
    if (!match) {
      continue;
    }
    const decoded = decodeEmbedVid(match[1]);
    //console.log("[ONCLICK DECODED]", decoded);
    if (!decoded || !isValidAbsoluteUrl(decoded)) {
      //console.log("[ONCLICK] invalid URL after decode");
      continue;
    }
    if (text.includes("Player 1")) {
      server1 = decoded;
      //console.log("[SERVER1 SET]", server1);
    }
    if (text.includes("Player 2")) {
      server2 = decoded;
      //console.log("[SERVER2 SET]", server2);
    }
  }
  const allUrls = [];
  const iframeRegex = /<iframe[^>]*src\s*=\s*["']([^"']*)["'][^>]*>/gi;
  let iframeMatch;
  while ((iframeMatch = iframeRegex.exec(html)) !== null) {
    const srcAttr = iframeMatch[1];
    //console.log("[IFRAME SRC RAW]", srcAttr);
    const match = srcAttr && srcAttr.match(/\/embed\.php\?vid=([^'"]+)/);
    if (!match) {
      //console.log("[IFRAME] no embed.php match");
      continue;
    }
    const decoded = decodeEmbedVid(match[1]);
    //console.log("[IFRAME DECODED]", decoded);
    if (decoded && isValidAbsoluteUrl(decoded)) {
      allUrls.push(decoded);
      //console.log("[IFRAME PUSH]", decoded);
    } else {
      //console.log("[IFRAME] invalid URL after decode");
    }
  }
  const srvRegex = /<button[^>]*class="[^"]*srv[^"]*"[^>]*data-src\s*=\s*["']([^"']*)["'][^>]*>/gi;
  let srvMatch;
  while ((srvMatch = srvRegex.exec(html)) !== null) {
    const dataSrc = srvMatch[1];
    //console.log("[SRV DATA-SRC RAW]", dataSrc);
    const match = dataSrc && dataSrc.match(/\/embed\.php\?vid=([^'"]+)/);
    if (!match) {
      //console.log("[SRV] no embed.php match");
      continue;
    }
    const decoded = decodeEmbedVid(match[1]);
    //console.log("[SRV DECODED]", decoded);
    if (decoded && isValidAbsoluteUrl(decoded)) {
      allUrls.push(decoded);
      //console.log("[SRV PUSH]", decoded);
    } else {
      //console.log("[SRV] invalid URL after decode");
    }
  }
  if (server1) {
    allUrls.push(server1);
    //console.log("[PUSH SERVER1]", server1);
  }
  if (server2) {
    allUrls.push(server2);
    console.log("[PUSH SERVER2]", server2);
  }
  //console.log("[ALL URLS]", allUrls);
  const embedResult = buildPreferredEmbedResult(allUrls);
  //console.log("[RETURN PREFERRED EMBED]", embedResult);
  return embedResult;
}
function extractIframeFromEpisode(html, season, episode, dbEpisodes) {
  if (!dbEpisodes?.[season]?.[episode]) {
    return null;
  }
  const entry = dbEpisodes[season][episode];
  let encodedUrl;
  if (entry && typeof entry === "object") {
    encodedUrl = entry.l || entry.url || entry.href || null;
  } else {
    encodedUrl = entry;
  }
  if (!encodedUrl) return null;
  const decodedUrl = decodeEmbedVid(encodedUrl);
  if (!decodedUrl || !isValidAbsoluteUrl(decodedUrl)) return null;
  const embedResult = buildPreferredEmbedResult([decodedUrl]);
  return embedResult;
}
function renderWatchPage({
  upstreamUrl,
  isSeries,
  seasons,
  selectedSeason,
  selectedEpisode,
  iframeUrl,
  playerEmbed,
  message,
  movieDetails
}) {
  const watchTitle = isSeries ? "Gledaj Seriju" : "Gledaj Film";
  const seasonsJson = JSON.stringify(seasons || {}).replace(/</g, "\\u003c");
  const seasonNumbers = Object.keys(seasons || {}).map(Number).sort((a, b) => a - b);
  const seasonTabs = isSeries ? seasonNumbers.map((num) => `
        <button 
            onclick="switchSeason(${num})" 
            id="s-btn-${num}"
            class="season-tab tv-focus px-6 py-2 rounded-full border-2 ${num === selectedSeason ? "bg-red-600 border-red-600" : "bg-gray-800 border-transparent"} transition-all font-bold text-sm"
            tabindex="1">
            Sezona ${num}
        </button>
    `).join("") : "";
  const episodes = seasons?.[selectedSeason] || {};
  const episodeNumbers = Object.keys(episodes).map(Number).sort((a, b) => a - b);
  const episodeGrid = isSeries ? episodeNumbers.map((num) => `
        <button 
            onclick="go(${selectedSeason}, ${num})" 
            id="e-btn-${num}"
            class="episode-card tv-focus bg-gray-800 p-4 rounded-lg border-2 ${num === selectedEpisode ? "border-green-500 bg-green-900/20" : "border-transparent"} transition-all text-center"
            tabindex="2">
            <span class="block text-xs text-gray-400 uppercase tracking-widest">Epizoda</span>
            <span class="text-2xl font-black">${num}</span>
        </button>
    `).join("") : "";
  const playerMarkup = playerEmbed ? `<div class="player-wrapper">${playerEmbed}</div>` : iframeUrl ? `<div class="player-wrapper">
            <iframe src="/player?url=${encodeURIComponent(iframeUrl)}" 
                    id="video-player" tabindex="3" allowfullscreen 
                    class="w-full h-full rounded-lg border-2 border-transparent focus:border-blue-500 outline-none">
            </iframe>
           </div>` : `<p class="text-center text-red-400 py-10">${message || (isSeries ? "Epizoda nije prona\u0111ena." : "Film nije prona\u0111en.")}</p>`;
  let movieInfoSection = "";
  console.log(movieDetails);
  if (movieDetails && movieDetails.title) {
    const posterImg = movieDetails.poster ? `<img src="/image-proxy?url=${encodeURIComponent(movieDetails.poster)}" alt="${escapeHtml(movieDetails.title)}" class="w-full h-full object-cover">` : `<div class="w-full h-full bg-gray-800 flex items-center justify-center"><span class="text-4xl text-gray-600">\u{1F3AC}</span></div>`;
    const genresHtml = movieDetails.genres.length ? movieDetails.genres.map((g) => `<span class="px-2 py-1 bg-gray-700 rounded text-xs">${escapeHtml(g)}</span>`).join("") : "";
    const actorsHtml = movieDetails.actors.length ? movieDetails.actors.slice(0, 5).map((a) => `<span class="text-gray-400">${escapeHtml(a)}</span>`).join(", ") : "";
    const directorsHtml = movieDetails.directors.length ? movieDetails.directors.map((d) => `<span class="text-blue-400">${escapeHtml(d)}</span>`).join(", ") : "";
    const viewsHtml = movieDetails.views ? `<span class="text-gray-400 text-sm flex items-center gap-1"><i class="fa fa-eye"></i> ${movieDetails.views} Pregleda</span>` : "";
    const taglineHtml = movieDetails.tagline ? `<p class="text-gray-500 text-sm italic mb-4">${escapeHtml(movieDetails.tagline)}</p>` : "";
    const countryHtml = movieDetails.country ? `<span class="text-gray-400 text-sm flex items-center gap-1"><i class="fa fa-flag"></i> ${escapeHtml(movieDetails.country)}</span>` : "";
    movieInfoSection = `
        <div class="bg-gray-900 rounded-lg p-4 mb-6">
            <div class="flex flex-col md:flex-row gap-6">
                <!-- Poster -->
                <div class="w-40 shrink-0 aspect-[2/3] rounded-lg overflow-hidden bg-gray-800 shadow-lg">
                    ${posterImg}
                </div>
                
                <!-- Info -->
                <div class="flex-1">
                    <h1 class="text-2xl font-bold text-white mb-2">${escapeHtml(movieDetails.title)} ${movieDetails.year ? `(${movieDetails.year})` : ""}</h1>
                    
                    <!-- Rating & Duration & Views -->
                    <div class="flex flex-wrap items-center gap-4 mb-4">
                        ${movieDetails.rating ? `<span class="flex items-center gap-1 bg-yellow-600/20 text-yellow-500 px-3 py-1 rounded-full text-sm font-bold">
                                \u2B50 ${movieDetails.rating}/10
                            </span>` : ""}
                        ${movieDetails.duration ? `<span class="text-gray-400 text-sm">
                                <i class="fa fa-clock-o"></i> ${movieDetails.duration}
                            </span>` : ""}
                        ${viewsHtml}
                        ${countryHtml}
                    </div>
                    
                    <!-- Tagline -->
                    ${taglineHtml}
                    
                    <!-- Genres -->
                    <div class="flex flex-wrap gap-2 mb-4">
                        ${genresHtml}
                    </div>
                    
                    <!-- Description -->
                    ${movieDetails.description ? `<p class="text-gray-300 text-sm leading-relaxed mb-4">${escapeHtml(movieDetails.description)}</p>` : ""}
                    
                    <!-- Director -->
                    ${directorsHtml ? `<div class="mb-2">
                            <span class="text-gray-500 text-sm font-bold uppercase">Re\u017Eija:</span>
                            <span class="ml-2">${directorsHtml}</span>
                        </div>` : ""}
                    
                    <!-- Actors -->
                    ${actorsHtml ? `<div>
                            <span class="text-gray-500 text-sm font-bold uppercase">Glumci:</span>
                            <div class="text-gray-400 text-sm mt-1">${actorsHtml}${movieDetails.actors.length > 5 ? ` (+${movieDetails.actors.length - 5} vi\u0161e)` : ""}</div>
                        </div>` : ""}
                </div>
            </div>
        </div>`;
  }
  return `<!DOCTYPE html>
<html lang="hr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>${movieDetails?.title || (isSeries ? "Serija" : "Film")}</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/4.7.0/css/font-awesome.min.css">
<style>
        body { 
            background-color: #0c0c0c; 
            margin: 0; 
            padding: 0; 
            /* Force scrollability in Electron */
            overflow-y: auto !important; 
            height: 100%;
        }
        
        /* 1. MOBILE/SMALL TABLET (Phones) */
        @media (max-width: 1023px) {
            .player-section {
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                z-index: 100;
                background: #000;
            }
            .player-wrapper { height: 56.25vw; width: 100%; }
            .content-section { margin-top: 56.25vw; padding-bottom: 140px; }
        }

        /* 2. DESKTOP / ELECTRON (Large screens) */
        @media (min-width: 1024px) {
            .player-section { position: relative; width: 100%; }
            /* Reduced height from 60vh to 50vh to ensure episodes are visible on 800px height */
            .player-wrapper { 
                height: 50vh; 
                min-height: 300px;
                max-height: 500px;
                width: 100%; 
                margin-bottom: 1rem; 
            }
            .content-section { padding-bottom: 180px; }
        }

        /* Prevent hidden content in Electron/TV */
        .custom-scrollbar::-webkit-scrollbar { height: 6px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #444; border-radius: 10px; }

        .tv-focus:focus {
            outline: none !important;
            border-color: #3b82f6 !important;
            background-color: #1d4ed8 !important;
            transform: scale(1.05);
            z-index: 50;
            box-shadow: 0 0 20px rgba(59, 130, 246, 0.6);
        }
    </style>
</head>
<body class="text-white">

    <div class="player-section">
        <div class="max-w-7xl mx-auto">
            ${playerMarkup}
        </div>
    </div>

    <div class="content-section p-4 lg:p-10">
        <div class="max-w-7xl mx-auto">
            ${movieInfoSection}
            
            ${isSeries ? `
            <div class="mb-6">
                <h2 class="text-gray-500 text-sm font-bold uppercase mb-3">Sezone</h2>
                <div class="flex space-x-3 overflow-x-auto pb-4 custom-scrollbar">
                    ${seasonTabs}
                </div>
            </div>

            <div class="mb-8">
                <h2 class="text-gray-500 text-sm font-bold uppercase mb-3">Epizode</h2>
                <div class="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-3">
                    ${episodeGrid}
                </div>
            </div>
            ` : ""}
        </div>
    </div>

    <div class="mt-8 flex justify-center gap-6 pb-20">
        <a href="javascript:history.back()" class="tv-focus bg-gray-800 px-8 py-3 rounded-md font-bold border-2 border-white" tabindex="4">Nazad</a>
        <a href="javascript:location.reload()" class="tv-focus bg-blue-700 px-8 py-3 rounded-md font-bold border-2 border-white" tabindex="5">Osvje\u017Ei</a>
    </div>

<script>
    const seasons = ${seasonsJson};
    const upstreamUrl = ${JSON.stringify(upstreamUrl)};

    function switchSeason(s) {
        const u = new URL(window.location);
        u.searchParams.set('url', upstreamUrl);
        u.searchParams.set('season', s);
        u.searchParams.delete('episode'); 
        window.location = u.href;
    }

    function go(s, e) {
        const u = new URL(window.location);
        u.searchParams.set('url', upstreamUrl);
        u.searchParams.set('season', s);
        u.searchParams.set('episode', e);
        window.location = u.href;
    }

        window.addEventListener('load', () => {
            const currentEp = document.querySelector('.border-green-500');
            if(currentEp) currentEp.focus();
        });
</script>
</body>
</html>`;
}
function buildHlsPlayerMarkup(src, pageurl, season = "", episode = "", options = {}) {
  const { movieDetails = {} } = options;
  const safePageUrl = pageurl || "default-video-key";
  const containerId = `player-container-${Date.now().toString(36)}`;
  const playerId = `jw-inner-${Date.now().toString(36)}`;
  
  const movieDetailsHtml = movieDetails && (movieDetails.title || movieDetails.poster || movieDetails.genres?.length || movieDetails.rating || movieDetails.duration) ? `
    <div class="movie-details mb-4">
      ${movieDetails.poster ? `<img src="/image-proxy?url=${encodeURIComponent(movieDetails.poster)}" alt="${escapeHtml(movieDetails.title || '')}" class="movie-poster w-32 h-48 object-cover rounded-lg shadow-lg float-left mr-4 mb-2" />` : ''}
      <div class="movie-info">
        ${movieDetails.title ? `<h1 class="text-2xl sm:text-3xl font-bold text-white mb-1">${escapeHtml(movieDetails.title)}</h1>` : ''}
        ${movieDetails.year ? `<span class="text-gray-400 text-sm">${movieDetails.year}</span>` : ''}
        ${movieDetails.genres?.length ? `<span class="text-gray-500 text-sm ml-2">${movieDetails.genres.join(', ')}</span>` : ''}
        ${movieDetails.rating ? `<span class="text-yellow-400 text-sm font-bold ml-2">${movieDetails.rating}</span>` : ''}
        ${movieDetails.duration ? `<span class="text-gray-500 text-sm ml-2">${movieDetails.duration}</span>` : ''}
        ${movieDetails.directors?.length ? `<p class="text-sm text-gray-300 mt-1"><strong>Režija:</strong> ${movieDetails.directors.join(', ')}</p>` : ''}
        ${movieDetails.actors?.length ? `<p class="text-sm text-gray-300 mt-1"><strong>Glumci:</strong> ${movieDetails.actors.join(', ')}</p>` : ''}
        ${movieDetails.description ? `<p class="text-sm text-gray-300 mt-2 leading-relaxed">${escapeHtml(movieDetails.description)}</p>` : ''}
      </div>
      <div style="clear: both;"></div>
    </div>
  ` : '';
  
  const chromeCss = options.chrome ? `
        body, html { background-color: #0f172a; color: #f1f5f9; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; display: block; height: auto; min-height: 100vh; overflow-y: auto; }
        .page { width: 100%; max-width: 900px; margin: 0 auto; padding: 20px; box-sizing: border-box; }
        .controls { display: flex; gap: 15px; margin-bottom: 20px; }
        .back-link, .refresh-btn { padding: 12px 24px; background-color: #1e293b; color: white; text-decoration: none; border-radius: 8px; border: 2px solid transparent; cursor: pointer; font-size: 16px; font-weight: bold; flex: 1; text-align: center; transition: all 0.2s ease; outline: none; font-family: inherit; }
        .back-link:focus, .refresh-btn:focus { background-color: #3b82f6; border-color: white; transform: scale(1.05); box-shadow: 0 0 20px rgba(59, 130, 246, 0.5); }
        .player-frame { position: relative; width: 100%; height: min(62vh, 620px); background: #000; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5); border: 1px solid #334155; }
        @media (max-width: 600px) { .page { padding: 10px; } .controls { gap: 8px; } .back-link, .refresh-btn { padding: 10px 5px; font-size: 14px; } .player-frame { height: 56.25vw; } }
    ` : "";
  const controlsMarkup = options.chrome ? `<div class="controls"><a href="javascript:history.back()" class="back-link" id="bt-back" tabindex="0">\u2190 Nazad</a><button class="refresh-btn" onclick="location.reload()" tabindex="0">\u{1F504} Osvje\u017Ei</button></div>` : "";
  const focusScript = options.chrome ? `<script>window.addEventListener('load', () => { const b = document.getElementById('bt-back'); if (b) b.focus(); });</script>` : "";

  if (options.embedOnly) {
    return `<div id="${containerId}" style="width:100%;height:100%;position:relative;background:#000;">
        <div id="resume-modal" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:1000;background:rgba(20,20,20,0.95);color:white;padding:40px;border-radius:8px;text-align:center;border:1px solid #444;display:none;box-shadow:0 0 50px rgba(0,0,0,1);min-width:400px;">
            <h3 style="font-size:28px;margin:0 0 15px 0;">Nastavi gledanje?</h3>
            <p id="resume-text" style="color:#bcbcbc;margin:0 0 25px 0;font-size:18px;"></p>
            <div class="modal-buttons" style="margin-top:25px;display:flex;gap:20px;justify-content:center;">
                <button class="btn-resume tv-focusable" id="btn-resume">Nastavi</button>
                <button class="btn-start-over tv-focusable" id="btn-start-over">Ispo\u010Detka</button>
            </div>
        </div>
        <div id="${playerId}" style="width:100% !important;height:100% !important;"></div>
    </div>
    <script>
        (() => {
            const config = {
                source: ${JSON.stringify(src)},
                type: ${JSON.stringify(options.type || 'hls')},
                tracks: ${JSON.stringify(options.tracks || [])},
                storageKey: getHashCode(${JSON.stringify(safePageUrl)}, ${JSON.stringify(season)}, ${JSON.stringify(episode)}),
                playerId: ${JSON.stringify(playerId)}
            };

            function getHashCode(u, s, e) {
                const str = u + "_S" + s + "_E" + e;
                let h = 0;
                for (let i = 0; i < str.length; i++) h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
                return 'resume_' + Math.abs(h);
            }

            function formatTime(s) {
                const h = Math.floor(s / 3600);
                const m = Math.floor((s % 3600) / 60);
                const sec = Math.floor(s % 60).toString().padStart(2, '0');
                return h > 0 ? \`\${h}:\${m.toString().padStart(2, '0')}:\${sec}\` : \`\${m}:\${sec}\`;
            }

            function loadScript(url) {
                return new Promise(r => {
                    if (window.jwplayer) return r();
                    const s = document.createElement('script');
                    s.src = url; s.onload = r; document.head.appendChild(s);
                });
            }

            loadScript('/jwplayer.js').then(() => {
                const jw = window.jwplayer(config.playerId);

                function injectCustomControls() {
                    const playerContainer = jw.getContainer();
                    if (!playerContainer) return;

                    // Prevent double injection
                    if (playerContainer.querySelector(".jw-forward-injected")) return;

                    const buttonContainer = playerContainer.querySelector(".jw-button-container");
                    if (!buttonContainer) return;

                    // 1. Move Time Slider
                    const spacer = buttonContainer.querySelector(".jw-spacer");
                    const timeSlider = playerContainer.querySelector(".jw-slider-time");
                    if (spacer && timeSlider) {
                        buttonContainer.replaceChild(timeSlider, spacer);
                    }

                    // 2. Center Display Icons
                    const rewindContainer = playerContainer.querySelector(".jw-display-icon-rewind");
                    const nextContainer = playerContainer.querySelector(".jw-display-icon-next");
                    
                    if (rewindContainer && nextContainer) {
                        const forwardContainer = rewindContainer.cloneNode(true);
                        forwardContainer.classList.add("jw-forward-injected");
                        const forwardBtn = forwardContainer.querySelector(".jw-icon-rewind");
                        if (forwardBtn) {
                            forwardBtn.style.transform = "scaleX(-1)";
                            forwardBtn.ariaLabel = "Naprijed 10s";
                            forwardBtn.onclick = (e) => { e.stopPropagation(); jw.seek(jw.getPosition() + 10); };
                            nextContainer.parentNode.insertBefore(forwardContainer, nextContainer);
                        }
                        nextContainer.style.display = "none";
                    }

                    // 3. Control Bar Icons
                    const rewindCB = buttonContainer.querySelector(".jw-icon-rewind");
                    if (rewindCB) {
                        const forwardCB = rewindCB.cloneNode(true);
                        forwardCB.classList.add("jw-forward-injected");
                        forwardCB.style.transform = "scaleX(-1)";
                        forwardCB.ariaLabel = "Naprijed 10s";
                        forwardCB.onclick = (e) => { e.stopPropagation(); jw.seek(jw.getPosition() + 10); };
                        rewindCB.parentNode.insertBefore(forwardCB, rewindCB.nextElementSibling);
                    }
                }

                jw.setup({
                    file: config.source,
                    type: config.type,
                    tracks: config.tracks && config.tracks.length ? config.tracks : undefined,
                    width: '100%',
                    height: '100%',
                    aspectRatio: '16:9',
                    autostart: true,
                    captions: { color: '#FFFF00', fontSize: 16 }
                });

                // Event Listeners for Injection
                jw.on("ready", () => setTimeout(injectCustomControls, 250));
                jw.on("play", () => setTimeout(injectCustomControls, 250));
                jw.on("controls", (e) => { if(e.controls) injectCustomControls(); });

                jw.on("ready", function () {
                    const modal = document.getElementById('resume-modal');
                    const btnR = document.getElementById('btn-resume');
                    const btnS = document.getElementById('btn-start-over');
                    const savedTime = localStorage.getItem(config.storageKey);

                    if (savedTime && parseFloat(savedTime) > 10) {
                        jw.pause();
                        document.getElementById('resume-text').innerText = "Stali ste na " + formatTime(parseFloat(savedTime));
                        modal.style.display = 'block';
                        setTimeout(() => btnR.focus(), 500);
                    }

                    btnR.onclick = () => {
                        jw.seek(parseFloat(savedTime));
                        modal.style.display = 'none';
                        jw.play();
                    };

                    btnS.onclick = () => {
                        localStorage.removeItem(config.storageKey);
                        modal.style.display = 'none';
                        jw.play();
                    };

                    window.addEventListener("keydown", (e) => {
                        const isModalOpen = modal.style.display === "block";
                        const code = e.keyCode || e.which;

                        switch (code) {
                            case 37: // Left
                                if (isModalOpen) btnR.focus();
                                else jw.seek(Math.max(0, jw.getPosition() - 10));
                                break;
                            case 39: // Right
                                if (isModalOpen) btnS.focus();
                                else jw.seek(jw.getPosition() + 10);
                                break;
                            case 13: // Enter
                                if (!isModalOpen) {
                                    const state = jw.getState();
                                    if (state === "playing") {
                                        if (!jw.getFullscreen()) jw.setFullscreen(true);
                                        else jw.pause();
                                    } else jw.play();
                                }
                                break;
                            case 8: case 27: case 461: case 10009: // Back
                                if (isModalOpen) {
                                    modal.style.display = "none";
                                    jw.play();
                                } else if (jw.getFullscreen()) {
                                    if (code !== 27) jw.setFullscreen(false);
                                } else if (code !== 27) {
                                    window.history.back();
                                }
                                break;
                        }
                    });
                });

                jw.on('time', (e) => {
                    if (Math.floor(e.position) % 10 === 0) {
                        localStorage.setItem(config.storageKey, e.position);
                    }
                });

                jw.on('complete', () => localStorage.removeItem(config.storageKey));
            });
        })();
    </script>`.trim();
  }

  const embed = buildHlsPlayerMarkup(src, pageurl, season, episode, { ...options, embedOnly: true });
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>
        html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
        .player-frame { width: 100%; height: 100%; position: relative; }
        ${chromeCss}
    </style>
</head>
<body>
    ${options.chrome ? `${movieDetailsHtml}<div class="page">${controlsMarkup}<div class="player-frame">${embed}</div></div>` : `${movieDetailsHtml}${embed}`}
    ${focusScript}
</body>
</html>`.trim();
}
var Byse = class {
  constructor() {
    this.userAgent = "Mozilla/5.0 (Linux; Android 6.0.1; SAMSUNG SM-G5510 Build/MMB29M) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/7.2 Chrome/59.0.3071.125 Mobile Safari/537.36";
    this.redirectDomains = ["boosteradx.online", "byse.sx", "streamlyplayer.online"];
    this.lastTargetRef = null;
  }
  async httpRequest(url2, options = {}) {
    const response = await fetch(url2, options);
    const rawText = await response.text();
    if (!response.ok) {
      const err = new Error(`HTTP Error: ${response.status} at ${url2}`);
      err.status = response.status;
      err.responseText = rawText;
      throw err;
    }
    return {
      json: JSON.parse(rawText),
      headers: response.headers
    };
  }
  async getMediaUrl(fullUrl, refererUrl = null) {
    try {
      let { host, mediaId } = this.extractHostAndId(fullUrl);
      if (!mediaId) {
        return null;
      }
      let referer = false;
      if (mediaId.includes("$$")) {
        const parts = mediaId.split("$$");
        mediaId = parts[0];
        referer = parts[1];
      }
      if (refererUrl) {
        referer = refererUrl;
      }
      if (this.redirectDomains.includes(host)) {
        host = "streamlyplayero.online";
      }
      const webUrl = `https://${host}/e/${mediaId}`;
      const ref = `https://${host}/`;
      const headers = {
        "User-Agent": this.userAgent,
        "Referer": ref,
        "Origin": ref.slice(0, -1)
      };
      if (referer) {
        const parent = new URL(referer).hostname || "";
        const parentHost = parent.startsWith("www.") ? parent.slice(4) : parent;
        headers["X-Embed-Origin"] = parentHost;
        headers["X-Embed-Referer"] = referer;
      }
      let embed = "";
      let detailsUrl = `${ref}api/videos/${mediaId}/details`;
      try {
        const detailsResult2 = await this.httpRequest(detailsUrl, { headers });
      } catch (err) {
        if (err.status === 404) {
          embed = "embed/";
          detailsUrl = `${ref}api/videos/${mediaId}/${embed}details`;
        } else {
          throw err;
        }
      }
      const detailsResult = await this.httpRequest(detailsUrl, { headers });
      await new Promise((r) => setTimeout(r, 300));
      const details = detailsResult.json;
      let targetRef = ref;
      if (details.embed_frame_url) {
        targetRef = new URL("/", details.embed_frame_url).href;
        headers["X-Embed-Parent"] = webUrl;
        headers["Referer"] = targetRef;
        headers["Origin"] = targetRef.slice(0, -1);
      }
      this.lastTargetRef = targetRef;
      const settingsUrl = `${targetRef}api/videos/${mediaId}/${embed}settings`;
      const settingsResult = await this.httpRequest(settingsUrl, { headers });
      const settings = settingsResult.json;
      await new Promise((r) => setTimeout(r, 300));
      let data;
      if (settings.captcha_required) {
        const challengeUrl = `${targetRef}api/videos/access/challenge`;
        const challengeResult = await this.httpRequest(challengeUrl, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams()
        });
        const challenge = challengeResult.json;
        await new Promise((r) => setTimeout(r, 300));
        const attestUrl = `${targetRef}api/videos/access/attest`;
        const attestPayload = this.wn(challenge);
        const attestResult = await this.httpRequest(attestUrl, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(attestPayload)
        });
        const attest = attestResult.json;
        await new Promise((r) => setTimeout(r, 300));
        const fingerprint = {
          token: attest.token,
          viewer_id: attest.viewer_id,
          device_id: attest.device_id,
          confidence: attest.confidence
        };
        const captchaUrl = `${targetRef}api/videos/${mediaId}/${embed}captcha`;
        const captchaResult = await this.httpRequest(captchaUrl, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ fingerprint })
        });
        const captcha = captchaResult.json;
        await new Promise((r) => setTimeout(r, 300));
        const solution = this.er(captcha.pow_nonce, captcha.pow_difficulty);
        if (!solution) return null;
        const verifyUrl = `${targetRef}api/videos/${mediaId}/${embed}captcha/verify`;
        const verifyPayload = { pow_token: captcha.pow_token, solution, fingerprint };
        const verifyResult = await this.httpRequest(verifyUrl, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(verifyPayload)
        });
        const verify = verifyResult.json;
        await new Promise((r) => setTimeout(r, 300));
        if (verify.token) {
          headers["X-Captcha-Token"] = verify.token;
        } else {
          console.error("Captcha verification failed:", verify);
          return null;
        }
        const playbackUrl = `${targetRef}api/videos/${mediaId}/${embed}playback`;
        const playbackResult = await this.httpRequest(playbackUrl, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ fingerprint })
        });
        data = playbackResult.json;
        await new Promise((r) => setTimeout(r, 300));
      } else {
        const playbackUrl = `${targetRef}api/videos/${mediaId}/${embed}playback`;
        const fingerprint = this.fp(16, 0.83, 0.94);
        const playbackResult = await this.httpRequest(playbackUrl, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(fingerprint)
        });
        data = playbackResult.json;
      }
      return this.handleResponse(data, targetRef);
    } catch (err) {
      console.error("\n[FATAL ERROR Context]:", err.message);
      return null;
    }
  }
  handleResponse(data, targetRef) {
    if (!data) return null;
    if (data.sources && data.sources.length) {
      return this.processSources(data.sources, targetRef);
    }
    if (data.playback) {
      const pd = data.playback;
      const key = this.xn(pd.key_parts, pd.version);
      const decrypted = this.aesGcmDecrypt(key, this.ft(pd.iv), this.ft(pd.payload));
      if (decrypted) {
        const ct = JSON.parse(decrypted);
        return this.processSources(ct.sources, targetRef);
      }
    }
    return null;
  }
  extractCookies(setCookieHeader) {
    if (!setCookieHeader) return "";
    return setCookieHeader.split(",").map((c) => c.split(";")[0]).join("; ");
  }
  mergeCookies(existing, newSetCookie) {
    if (!newSetCookie) return existing;
    const nextCookies = this.extractCookies(newSetCookie);
    if (!existing) return nextCookies;
    const cookieMap = new Map();
    [existing, nextCookies].forEach((str) => {
      str.split(";").forEach((pair) => {
        const parts = pair.split("=");
        if (parts[0]) cookieMap.set(parts[0].trim(), pair.trim());
      });
    });
    return Array.from(cookieMap.values()).join("; ");
  }
  ft(e) {
    let t = e.replace(/-/g, "+").replace(/_/g, "/");
    const r = (4 - t.length % 4) % 4;
    t += "=".repeat(r);
    return Buffer.from(t, "base64");
  }
  xn(e, v) {
    let parts = e;
    if (v) {
      const version = parseInt(v, 10);
      parts = [e[version - 1], e[e.length - version]];
    }
    return Buffer.concat(parts.map((item) => this.ft(item)));
  }
  wn(ch) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const signature = crypto.sign("sha256", Buffer.from(ch.nonce), privateKey);
    const keyDetails = publicKey.export({ format: "jwk" });
    const padCoordinate = (base64urlStr) => {
      let buf = Buffer.from(base64urlStr, "base64");
      if (buf.length < 32) {
        const padded = Buffer.alloc(32);
        buf.copy(padded, 32 - buf.length);
        buf = padded;
      }
      return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    };
    const x_padded = padCoordinate(keyDetails.x);
    const y_padded = padCoordinate(keyDetails.y);
    const b64url = (buf) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const r = Math.random();
    return {
      viewer_id: "",
      device_id: "",
      challenge_id: ch.challenge_id,
      nonce: ch.nonce,
      signature: b64url(signature),
      public_key: { crv: "P-256", ext: true, key_ops: ["verify"], kty: "EC", x: x_padded, y: y_padded },
      client: {
        user_agent: this.userAgent,
        architecture: "arm",
        bitness: "32",
        platform: "Android",
        platform_version: "6.0.1",
        model: "SM-G5510",
        ua_full_version: "59.0.3071.125",
        brand_full_versions: [{ brand: "SamsungBrowser", version: "7.2" }],
        pixel_ratio: 1,
        screen_width: 1280,
        screen_height: 720,
        color_depth: 24,
        languages: ["en-US"],
        timezone: "America/New_York",
        hardware_concurrency: 4,
        device_memory: 2,
        touch_points: 1,
        canvas_hash: this.fh(r),
        audio_hash: this.fh(r + 1),
        fonts_hash: this.fh(r + 3),
        codecs_hash: this.fh(r + 4),
        media_devices: "ai1ao1vi4",
        pointer_type: "coarse",
        extra: { vendor: "Samsung", appVersion: "7.2" }
      },
      storage: {},
      attributes: { entropy: "high" }
    };
  }
  fh(e) {
    return crypto.createHash("sha256").update(String(e)).digest("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  re(t, e) {
    const m = 4294967295;
    return (t << e | t >>> 32 - e) & m;
  }
  ye(t) {
    const m = 4294967295;
    t[0] = t[0] + t[1] & m;
    t[3] = this.re(t[3] ^ t[0], 16);
    t[2] = t[2] + t[3] & m;
    t[1] = this.re(t[1] ^ t[2], 12);
    t[0] = t[0] + t[1] & m;
    t[3] = this.re(t[3] ^ t[0], 8);
    t[2] = t[2] + t[3] & m;
    t[1] = this.re(t[1] ^ t[2], 7);
  }
  gr(t) {
    const m = 4294967295;
    let e = [1779033703, 3144134277, 1013904242, 2773480762];
    const be = 512, lt = 511, dr = 2, lr = 2654435761, hr = 2246822519;
    for (let i = 0; i < t.length; i++) {
      e[0] = e[0] + t[i] & m;
      e[0] = this.re(e[0], 7);
      this.ye(e);
    }
    for (let i = 0; i < 8; i++) {
      this.ye(e);
    }
    let r = new Array(be).fill(0);
    for (let i = 0; i < be; i++) {
      this.ye(e);
      r[i] = (e[0] ^ e[2]) & m;
    }
    for (let i = 0; i < dr; i++) {
      for (let s = 0; s < be; s++) {
        let a = r[s] & lt;
        let c = r[s] + r[a] & m;
        c = this.re(c, 13);
        c = (c ^ Math.imul(r[s + 1 & lt], lr) >>> 0) & m;
        r[s] = c;
        e[0] = (e[0] ^ c) & m;
        this.ye(e);
      }
    }
    let n = new Array(8).fill(0);
    let o = Math.floor(be / 8);
    for (let i = 0; i < 8; i++) {
      this.ye(e);
      let s = e[0];
      let a = i * o;
      for (let c = 0; c < o; c++) {
        let d = r[a + c];
        s = s + d & m;
        s = this.re(s, 5);
        s = (s ^ Math.imul(d, hr) >>> 0) & m;
      }
      n[i] = (s ^ e[2]) & m;
    }
    return n;
  }
  wr(arr) {
    let bits = 0;
    for (const n of arr) {
      const un = n >>> 0;
      if (un === 0) {
        bits += 32;
      } else {
        bits += Math.clz32(un);
        break;
      }
    }
    return bits;
  }
  er(nonce, difficulty, timeout = 45000) {
    if (difficulty <= 0) return "0";
    if (difficulty > 32) {
      return this.es(nonce, difficulty, timeout);
    }
    const k = 64;
    const m = 4294967295;
    const start = Date.now();
    const encoder = new TextEncoder();
    const nonceBytes = encoder.encode(nonce + ":");
    let s = 0;
    while (true) {
      const cnt = Math.min(k, 10);
      const ds = Array.from({ length: cnt }, (_, i) => String(s + i));
      for (let i = 0; i < cnt; i++) {
        const solBytes = encoder.encode(ds[i]);
        const dataBytes = new Uint8Array(nonceBytes.length + solBytes.length);
        dataBytes.set(nonceBytes);
        dataBytes.set(solBytes, nonceBytes.length);
        const hashArr = this.gr(dataBytes);
        if (this.wr(hashArr) >= difficulty) {
          return String(s + i);
        }
      }
      s += cnt;
      if (Date.now() - start > timeout) {
        return null;
      }
    }
  }
  es(nonce, difficulty, timeout) {
    const start = Date.now();
    let s = 0;
    const encoder = new TextEncoder();
    const nonceBytes = encoder.encode(nonce + ":");
    while (true) {
      for (let i = 0; i < 1024; i++) {
        const solBytes = encoder.encode(String(s));
        const dataBytes = new Uint8Array(nonceBytes.length + solBytes.length);
        dataBytes.set(nonceBytes);
        dataBytes.set(solBytes, nonceBytes.length);
        const hashArr = this.gr(dataBytes);
        if (this.wr(hashArr) >= difficulty) {
          return String(s);
        }
        s++;
      }
      if (Date.now() - start > timeout) {
        return null;
      }
    }
  }
  fp(x, y, z) {
    const v_id = crypto.randomBytes(x).toString("hex");
    const d_id = crypto.randomBytes(x).toString("hex");
    const ctime = Math.floor(Date.now() / 1000);
    const confidence = Math.random() * (z - y) + y;
    const t_data = {
      viewer_id: v_id,
      device_id: d_id,
      confidence: parseFloat(confidence.toFixed(2)),
      iat: ctime,
      exp: ctime + 600
    };
    const t_bdata = Buffer.from(JSON.stringify(t_data)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const t_sig = crypto.createHash("sha256").update(t_bdata).digest("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const token = `${t_bdata}.${t_sig}`;
    t_data.token = token;
    delete t_data.iat;
    delete t_data.exp;
    return { fingerprint: t_data };
  }
  aesGcmDecrypt(key, iv, ciphertext) {
    try {
      const tag = ciphertext.slice(-16);
      const data = ciphertext.slice(0, -16);
      const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
    } catch (e) {
      return null;
    }
  }
  extractHostAndId(fullUrl) {
    try {
      const url2 = new URL(fullUrl);
      const segments = url2.pathname.split("/").filter(Boolean);
      const eIndex = segments.indexOf("e");
      const dIndex = segments.indexOf("d");
      const downloadIndex = segments.indexOf("download");
      let mediaId;
      if (eIndex !== -1 && segments[eIndex + 1]) {
        mediaId = segments[eIndex + 1];
      } else if (dIndex !== -1 && segments[dIndex + 1]) {
        mediaId = segments[dIndex + 1];
      } else if (downloadIndex !== -1 && segments[downloadIndex + 1]) {
        mediaId = segments[downloadIndex + 1];
      } else {
        mediaId = segments.pop();
      }
      if (mediaId && mediaId.includes("$$")) {
        mediaId = mediaId.split("$$")[0];
      }
      return { host: url2.hostname, mediaId };
    } catch (e) {
      return { host: null, mediaId: null };
    }
  }
  processSources(sourcesList, targetRef) {
    const sources = sourcesList.map((s) => [s.label || "", s.url || ""]);
    const sorted = sources.sort((a, b) => this.getQualityValue(b[0]) - this.getQualityValue(a[0]));
    let uri = sorted.length ? sorted[0][1] : "";
    if (uri && uri.startsWith("/")) uri = new URL(uri, targetRef).href;
    return uri;
  }
  getQualityValue(label) {
    const q = { "4k": 2160, "1080p": 1080, "720p": 720, "480p": 480, "360p": 360 };
    label = (label || "").toLowerCase();
    for (const k in q) if (label.includes(k)) return q[k];
    return 0;
  }
};
var ABYSS_REFERER = b64d("aHR0cHM6Ly9hYnlzc3BsYXllci5jb20v");
var ABYSS_SUB_BASE = b64d("aHR0cHM6Ly9jZG4uaWFtY2RuLm5ldC9zdWJ0aXRsZS8=");
var ABYSS_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
function aesCtrAbyss(data, seedBytes) {
  const key = Buffer.from(crypto.createHash("md5").update(seedBytes).digest("hex"));
  return crypto.createCipheriv("aes-256-ctr", key, key.subarray(0, 16)).update(data);
}
function b64NoPadAbyss(buf) {
  return buf.toString("base64").replace(/=+$/, "");
}
function parseAbyssDatas(html) {
  const match = /(?:const|var)\s+datas\s*=\s*"([^"]+)"/.exec(html || "");
  if (!match) throw new Error('"datas" not found in page (video removed or site changed)');
  const raw = Buffer.from(match[1], "base64");
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch {
    const text = raw.toString("latin1").replace(
      /\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})|\\|[\x00-\x1f]/g,
      (s) => {
        if (s.length > 1) return s;
        if (s === "\\") return "\\\\";
        return `\\u${s.charCodeAt(0).toString(16).padStart(4, "0")}`;
      }
    );
    return JSON.parse(text);
  }
}
function decryptAbyssMedia(datas) {
  const { media, user_id: userId, slug, md5_id: md5Id } = datas || {};
  if (typeof media !== "string") return media || {};
  const plain = aesCtrAbyss(Buffer.from(media, "latin1"), `${userId}:${slug}:${md5Id}`);
  return JSON.parse(plain.toString("utf8"));
}
function abyssSourceUrl(src, domains, md5Id, slug) {
  const { size, res_id: resId, sub, url, path, file } = src;
  if (size && resId && sub) {
    const domain = domains.find((d) => d.includes(sub)) || (String(sub).includes(".") ? sub : url && new URL(url, ABYSS_REFERER).host);
    if (domain) {
      const seed = Buffer.from([...String(size)].map(Number));
      const token = b64NoPadAbyss(Buffer.from(b64NoPadAbyss(aesCtrAbyss(Buffer.from(`/mp4/${md5Id}/${resId}/${size}?v=${slug}`), seed))));
      return `${domain.startsWith("http") ? "" : "https://"}${domain.replace(/\/+$/, "")}/sora/${size}/${token}`;
    }
  }
  if (file) return file;
  if (url && path) return `${url.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
  return url || null;
}
async function getAbyssStreams(input) {
  const id = String(input || "").trim().replace(/\/+$/, "").split(/\/|\?v=/).pop();
  if (!/^[\w-]+$/.test(id)) throw new Error(`Invalid Abyss video URL or ID: ${input}`);
  const res = await fetchWithTimeout(ABYSS_REFERER + id, { headers: { "User-Agent": ABYSS_UA, Referer: ABYSS_REFERER } }, 30000);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${res.url}`);
  const datas = parseAbyssDatas(await res.text());
  const { hls, mp4 } = decryptAbyssMedia(datas);
  const streams = [];
  const hlsUrl = hls?.file || hls?.url || hls?.master || hls?.sources?.[0]?.file;
  if (hlsUrl) streams.push({ type: "hls", quality: "auto", url: hlsUrl });
  for (const src of [...(mp4?.sources || [])].sort((a, b) => b.size - a.size)) {
    const url2 = abyssSourceUrl(src, mp4.domains || [], datas.md5_id, datas.slug);
    if (url2) streams.push({ type: "mp4", quality: src.label || src.type || "", url: url2 });
  }
  if (!streams.length) throw new Error("No streams found in Abyss media data");
  const subtitles = (datas.config?.subtitles || []).map(({ lang, slug, type }) => ({
    lang,
    type,
    url: `${ABYSS_SUB_BASE}${datas.md5_id}/${slug}.${type}`
  }));
  return { headers: { Referer: ABYSS_REFERER, "User-Agent": ABYSS_UA }, streams, subtitles };
}
function isAbyssUrl(value) {
  try {
    const u = new URL(value);
    return u.hostname.toLowerCase().endsWith("abyssplayer.com");
  } catch {
    return false;
  }
}
function isFilmoviplexAbyssUrl(value) {
  try {
    const u = new URL(value);
    return u.hostname.toLowerCase().includes("filmoviplex.com") && u.searchParams.has("v");
  } catch {
    return false;
  }
}
function extractFilmoviplexAbyssId(value) {
  try {
    return new URL(value).searchParams.get("v") || "";
  } catch {
    return "";
  }
}
function encodeAbyssData(url2, headers) {
  return Buffer.from(
    [url2, ...Object.entries(headers || {}).map(([k, v]) => `${k}=${v}`)].join("|")
  ).toString("base64url");
}
function decodeAbyssData(data) {
  const [videoUrl, ...pairs] = Buffer.from(String(data || ""), "base64url").toString("utf8").split("|");
  const headers = {};
  for (const pair of pairs) {
    const eq = pair.indexOf("=");
    if (eq < 1) continue;
    const key = pair.slice(0, eq).toLowerCase();
    if (key !== "host" && key !== "content-length") {
      headers[key] = pair.slice(eq + 1).replace(/^"(.*)"$/, "$1");
    }
  }
  return { videoUrl, headers };
}
async function fetchWithRetries(url2, options, abort, res, attempts = 5, timeoutMs = 30000) {
  let lastErr = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const { signal: extSignal, ...fetchOpts } = options || {};
      return await fetchWithTimeout(url2, fetchOpts, timeoutMs, extSignal);
    } catch (err) {
      lastErr = err;
      if (abort.signal.aborted || res.destroyed || res.writableEnded) break;
      if (attempt < attempts - 1) await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
  }
  throw lastErr || new Error("fetch failed");
}
async function handleVideoProxy(req, res, urlObj) {
  applyCorsHeaders(res);
  if (req.method === "OPTIONS") {
    res.statusCode = 200;
    res.end();
    return;
  }
  const data = urlObj.searchParams.get("data") || "";
  if (!data) {
    res.statusCode = 400;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("Missing data parameter");
    return;
  }
  const { videoUrl, headers } = decodeAbyssData(data);
  if (!/^https?:\/\//i.test(videoUrl || "")) {
    res.statusCode = 400;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("Invalid video URL");
    return;
  }
  if (req.headers.range) headers.range = req.headers.range;
  headers["accept-encoding"] = "identity";
  const abort = new AbortController();
  res.on("close", () => abort.abort());
  let upstream;
  try {
    upstream = await fetchWithRetries(videoUrl, { method: req.method, headers, signal: abort.signal }, abort, res);
  } catch (err) {
    if (res.destroyed || res.writableEnded) return;
    res.statusCode = 502;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end(`Video proxy error: ${err.message}\nURL: ${videoUrl}`);
    return;
  }
  const encoding = upstream.headers.get("content-encoding");
  const decodedBody = !encoding || encoding.toLowerCase() === "identity";
  const contentRange = upstream.headers.get("content-range");
  const contentLength = upstream.headers.get("content-length");
  let rangeStart = 0;
  let rangeEnd = null;
  let expectedBytes = null;
  const rangeMatch = contentRange ? /^bytes (\d+)-(\d+)\/(\d+|\*)/i.exec(contentRange.trim()) : null;
  if (rangeMatch) {
    rangeStart = parseInt(rangeMatch[1], 10);
    rangeEnd = parseInt(rangeMatch[2], 10);
    expectedBytes = rangeEnd - rangeStart + 1;
  } else if (upstream.status === 200 && contentLength && decodedBody) {
    rangeStart = 0;
    expectedBytes = parseInt(contentLength, 10);
    if (Number.isFinite(expectedBytes)) rangeEnd = expectedBytes - 1;
    else expectedBytes = null;
  }
  if (!decodedBody) expectedBytes = null;
  const out = { "Access-Ranges": "bytes", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Range", "Access-Control-Expose-Headers": "Content-Range, Content-Length, Accept-Ranges" };
  const contentType = upstream.headers.get("content-type");
  if (contentType) out["content-type"] = contentType;
  if (contentRange) out["content-range"] = contentRange;
  if (contentLength && decodedBody) out["content-length"] = contentLength;
  res.writeHead(upstream.status, out);
  if (!upstream.body || req.method === "HEAD") {
    res.end();
    return;
  }
    let sent = 0;
  let currentBody = upstream.body;
  let resumes = 0;
  const maxResumes = 6;
  while (true) {
    let streamError = null;
    let clientGone = false;
    const reader = currentBody.getReader();
    try {
      while (true) {
        if (res.destroyed || abort.signal.aborted) { clientGone = true; break; }
        let timer = null;
        const stall = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Upstream stall timeout")), 30000); });
        let result;
        try {
          result = await Promise.race([reader.read(), stall]);
        } finally {
          clearTimeout(timer);
        }
        if (result.done) break;
        const chunk = result.value;
        sent += chunk.length;
        if (!res.write(chunk)) {
          await new Promise((resolve) => {
            const done = () => {
              res.off("drain", done);
              res.off("close", done);
              resolve();
            };
            res.once("drain", done);
            res.once("close", done);
          });
          if (res.destroyed || abort.signal.aborted) { clientGone = true; break; }
        }
      }
    } catch (err) {
      streamError = err;
    } finally {
      try { await reader.cancel(); } catch {}
      try { reader.releaseLock(); } catch {}
    }
    if (clientGone || res.destroyed || abort.signal.aborted || res.writableEnded) return;
    const incomplete = streamError || (expectedBytes !== null && sent < expectedBytes);
    if (!incomplete) break;
    if (!decodedBody || expectedBytes === null || resumes >= maxResumes) {
      if (streamError) {
        console.error("Video proxy stream error:", streamError.message);
        res.destroy(streamError);
      } else {
        res.destroy(new Error("Upstream stream ended prematurely"));
      }
      return;
    }
    const nextStart = rangeStart + sent;
    if (rangeEnd !== null && nextStart > rangeEnd) break;
    if (streamError) console.error(`Video proxy resume ${resumes + 1} at byte ${nextStart}:`, streamError.message);
    resumes++;
    await new Promise((r) => setTimeout(r, 250 * resumes));
    if (res.destroyed || abort.signal.aborted) return;
    const resumeHeaders = { ...headers, range: `bytes=${nextStart}${rangeEnd !== null ? `-${rangeEnd}` : ""}` };
    let resumed;
    try {
      resumed = await fetchWithRetries(videoUrl, { headers: resumeHeaders, signal: abort.signal }, abort, res);
    } catch (err) {
      if (res.destroyed || abort.signal.aborted || res.writableEnded) return;
      console.error("Video proxy resume failed:", err.message);
      res.destroy(err);
      return;
    }
    if (!resumed.body || (nextStart > 0 && resumed.status !== 206) || (nextStart === 0 && resumed.status !== 200 && resumed.status !== 206)) {
      console.error(`Video proxy resume returned unexpected status ${resumed.status}`);
      if (!res.destroyed && !res.writableEnded) res.destroy(new Error(`Resume failed with status ${resumed.status}`));
      return;
    }
    currentBody = resumed.body;
  }
  if (!res.destroyed && !res.writableEnded) res.end();
}
async function handleAbyssSubtitleProxy(req, res, urlObj) {
  const data = urlObj.searchParams.get("data") || "";
  if (!data) {
    res.statusCode = 400;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("Missing data parameter");
    return;
  }
  const { videoUrl: subUrl, headers } = decodeAbyssData(data);
  if (!subUrl || !subUrl.startsWith(ABYSS_SUB_BASE)) {
    res.statusCode = 400;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("Invalid subtitle URL");
    return;
  }
  let upstream;
  try {
    upstream = await fetchWithTimeout(subUrl, { headers }, 30000);
  } catch (err) {
    res.statusCode = 502;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end(`Subtitle proxy error: ${err.message}`);
    return;
  }
  if (!upstream.ok) {
    res.statusCode = upstream.status;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("Subtitle fetch failed");
    return;
  }
  const raw = Buffer.from(await upstream.arrayBuffer());
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  } catch {
    text = new TextDecoder("windows-1250").decode(raw);
  }
  text = text.replace(/\r\n?/g, "\n");
  if (!text.startsWith("WEBVTT")) {
    text = `WEBVTT\n\n${text.replace(/(\d\d:\d\d:\d\d),(\d{3})/g, "$1.$2")}`;
  }
  res.statusCode = 200;
  res.setHeader("content-type", "text/vtt; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.end(text);
}
async function resolveAbyssEmbed(req, abyssUrl, refererUrl, season, episode, options = {}) {
  try {
    const result = await getAbyssStreams(abyssUrl);
    const origin = getServerOrigin(req);
    const tracks = (result.subtitles || []).map((sub, i) => ({
      file: `${origin}sub?data=${encodeURIComponent(encodeAbyssData(sub.url, result.headers))}`,
      label: sub.lang || `Subtitle ${i + 1}`,
      kind: "captions",
      default: i === 0
    }));
    const mp4 = result.streams.find((s) => s.type === "mp4");
    if (mp4) {
      const proxyUrl = `${origin}video_proxy?data=${encodeURIComponent(encodeAbyssData(mp4.url, result.headers))}`;
      return {
        iframeUrl: null,
        playerEmbed: buildHlsPlayerMarkup(proxyUrl, refererUrl, season, episode, { type: "mp4", tracks, chrome: !!options.chrome }),
        errorMessage: null
      };
    }
    const hls = result.streams.find((s) => s.type === "hls");
    if (hls) {
      const headerBundleStr = Object.entries(result.headers).map(([k, v]) => `${k}=${v}`).join("|");
      const encodedHeaders = Buffer.from(headerBundleStr, "utf8").toString("base64");
      const hlsUrl = `${origin}hls_proxy?url=${encodeURIComponent(hls.url)}&data=${encodeURIComponent(encodedHeaders)}`;
      return {
        iframeUrl: null,
        playerEmbed: buildHlsPlayerMarkup(hlsUrl, refererUrl, season, episode, { type: "hls", tracks, chrome: !!options.chrome }),
        errorMessage: null
      };
    }
    return { iframeUrl: null, playerEmbed: null, errorMessage: "No MP4 or HLS stream found in Abyss player" };
  } catch (err) {
    console.error("Abyss resolve failed:", err.message);
    return { iframeUrl: null, playerEmbed: null, errorMessage: `Failed to resolve Abyss media: ${err.message}` };
  }
}
async function resolveEmbed(req, urlObj, refererUrl, season, episode, embedResult) {
  if (!embedResult || !embedResult.url) {
    return { iframeUrl: null, playerEmbed: null, errorMessage: "Missing embed data" };
  }
  if (!embedResult.isFilemoon) {
    if (isAbyssUrl(embedResult.url) || isFilmoviplexAbyssUrl(embedResult.url)) {
      const resolved = await resolveAbyssEmbed(req, embedResult.url, refererUrl, season, episode);
      if (!resolved.errorMessage) return resolved;
    }
    return { iframeUrl: null, playerEmbed: null, errorMessage: "Non-Byse embed URLs are not supported" };
  }
  try {
    const byse = new Byse();
    const urlbyse = await byse.getMediaUrl(embedResult.url, refererUrl);
    if (!urlbyse) {
      throw new Error("Resolver returned empty URL");
    }
    const originHeader = byse.lastTargetRef ? new URL(byse.lastTargetRef).origin : new URL(embedResult.url).origin;
    const headerBundle = [
      `Referer=${byse.lastTargetRef || embedResult.url}`,
      `Origin=${originHeader}`,
      `User-Agent=${byse.userAgent}`
    ];
    if (refererUrl) {
      const parent = new URL(refererUrl).hostname || "";
      const parentHost = parent.startsWith("www.") ? parent.slice(4) : parent;
      headerBundle.push(`X-Embed-Origin=${parentHost}`);
      headerBundle.push(`X-Embed-Referer=${refererUrl}`);
    }
    headerBundle.push(`X-Embed-Parent=${embedResult.url}`);
    const headerBundleStr = headerBundle.join("|");
    const origin = getServerOrigin(req);
    const proxyUrl = `${origin.endsWith("/") ? origin : origin + "/"}hls_proxy`;
    const encodedHeaders = Buffer.from(headerBundleStr, "utf8").toString("base64");
    let hlsUrl = `${proxyUrl}?url=${encodeURIComponent(urlbyse)}&data=${encodeURIComponent(encodedHeaders)}`;
    return {
      iframeUrl: null,
      playerEmbed: buildHlsPlayerMarkup(hlsUrl, refererUrl, season, episode),
      errorMessage: null
    };
  } catch (err) {
    console.error("Byse/FileMoon resolve failed:", err.message);
    return {
      iframeUrl: null,
      playerEmbed: null,
      errorMessage: "Failed to resolve media"
    };
  }
}
async function extractMovieDetails(html, upstreamUrl) {
  if (!html || typeof html !== "string") {
    return {
      title: "",
      poster: "",
      description: "",
      genres: [],
      actors: [],
      directors: [],
      year: "",
      rating: "",
      duration: "",
      country: "",
      views: "",
      tagline: ""
    };
  }
  try {
    const details = {
      title: "",
      poster: "",
      description: "",
      genres: [],
      actors: [],
      directors: [],
      year: "",
      rating: "",
      duration: "",
      country: "",
      views: "",
      tagline: ""
    };
    const titleMatch = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (titleMatch) {
      const titleText = titleMatch[1].replace(/<[^>]+>/g, "").trim();
      details.title = titleText.replace(/\s*\(\d{4}\)\s*gledaj online sa prevodom/i, "").trim();
    }
    const yearMatch = html.match(/<a[^>]*href=[^>]*years\/(\d{4})[^>]*>(\d{4})<\/a>/i);
    if (yearMatch) {
      details.year = yearMatch[1];
    }
    if (!details.year) {
      const yearMatch2 = html.match(/<p[^>]*class=["'][^"']*meta-line[^"']*["'][^>]*>[\s\S]*?<span[^>]*>(\d{4})<\/span>/i);
      if (yearMatch2) details.year = yearMatch2[1];
    }
    if (!details.year) {
      const detailYearMatch = html.match(/<li[^>]*fa-calendar-times[\s\S]*?<span[^>]*>(\s*\d{4}\s*)<\/span>/i);
      if (detailYearMatch) details.year = detailYearMatch[1].trim();
    }
    let posterUrl = "";
    const thPosterMatch = html.match(/<div[^>]*class=["'][^"']*th-poster[^"']*["'][^>]*>[\s\S]*?<img[^>]*src\s*=\s*["']([^"']+)["'][^>]*>/i);
    if (thPosterMatch && thPosterMatch[1]) {
      posterUrl = thPosterMatch[1];
    }
    if (!posterUrl) {
      const posterMatches = html.match(/src=["'](https?:\/\/[^"']*wp-content\/uploads[^"']+)["']/gi);
      if (posterMatches && posterMatches.length > 0) {
        const preferredPoster = posterMatches.find((src) => /poster|pstr|-\d+x\d+\./i.test(src)) || posterMatches[0];
        const firstPoster = preferredPoster.match(/src=["']([^"']+)["']/);
        if (firstPoster) posterUrl = firstPoster[1];
      }
    }
    if (!posterUrl) {
      const bgImgMatch = html.match(/--bg-img\s*:\s*url\(['"]?([^'")]+)['"]?\)/i);
      if (bgImgMatch) posterUrl = bgImgMatch[1];
    }
    if (!posterUrl) {
      const ogImageMatch = html.match(/<meta[^>]*property\s*=\s*["']og:image["'][^>]*content\s*=\s*["']([^"']+)["']/i);
      if (ogImageMatch) posterUrl = ogImageMatch[1];
    }
    if (posterUrl) details.poster = posterUrl;
    const plotMatch = html.match(/<p[^>]*class=["'][^"']*plot[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    if (plotMatch) {
      details.description = plotMatch[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    }
    if (!details.description) {
      const descMatch = html.match(/<span[^>]*itemprop="description"[^>]*>([\s\S]*?)<\/span>/i);
      if (descMatch) {
        details.description = descMatch[1].replace(/<[^>]+>/g, "").trim();
      }
    }
    if (!details.description) {
      const entryMatch = html.match(/<div[^>]*class=["'][^"']*\bentry\b[^"']*["'][^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
      if (entryMatch) {
        details.description = entryMatch[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      }
    }
    if (!details.description) {
      const metaDescMatch = html.match(/<meta[^>]*name\s*=\s*["']description["'][^>]*content\s*=\s*["']([^"']+)["']/i);
      if (metaDescMatch) {
        details.description = metaDescMatch[1].trim();
      }
    }
    if (!details.description) {
      const descMatch2 = html.match(/<div[^>]*class="des-text"[^>]*>([\s\S]*?)<\/div>/i);
      if (descMatch2) {
        details.description = descMatch2[1].replace(/<[^>]+>/g, "").trim();
      }
    }
    const genreLinksMatch = html.match(/href=["'][^"']*\/genre\/[^"']*["'][^>]*>([^<]+)<\/a>/gi);
    if (genreLinksMatch) {
      details.genres = genreLinksMatch.map((g) => {
        const m = g.match(/>([^<]+)<\/a>/i);
        return m ? m[1].trim() : "";
      }).filter((g, i, arr) => g.length > 0 && arr.indexOf(g) === i).slice(0, 5);
    }
    if (!details.genres.length) {
      const genreSectionMatch = html.match(/<span[^>]*id="p-cat"[^>]*>([\s\S]*?)<\/span>/i);
      if (genreSectionMatch) {
        const genreMatches = genreSectionMatch[1].match(/<a[^>]*>([^<]+)<\/a>/gi);
        if (genreMatches) {
          details.genres = genreMatches.map((g) => g.replace(/<[^>]+>/g, "").trim()).slice(0, 5);
        }
      }
    }
    if (!details.genres.length) {
      const genreMatches = html.match(/<span[^>]*itemprop="genre"[\s\S]*?<a[^>]*>([^<]+)<\/a>/gi);
      if (genreMatches) {
        details.genres = genreMatches.map((g) => g.replace(/<[^>]+>/g, "").trim()).slice(0, 5);
      }
    }
    if (!details.genres.length) {
      const categoryMatches = html.match(/<a[^>]*href=["'][^"']*\/category\/[^"']*["'][^>]*>([^<]+)<\/a>/gi);
      if (categoryMatches) {
        details.genres = categoryMatches.map((g) => g.replace(/<[^>]+>/g, "").trim()).slice(0, 5);
      }
    }
    const actorsSectionMatch = html.match(/<dl[^>]*class="info"[\s\S]*?<dt>Cast<\/dt>[\s\S]*?<dd[^>]*class="people[^"]*"[\s\S]*?>([\s\S]*?)<\/dd>/i);
    if (actorsSectionMatch) {
      const actorMatches = actorsSectionMatch[1].match(/<a[^>]*>([^<]+)<\/a>/gi);
      if (actorMatches) {
        details.actors = actorMatches.map((a) => a.replace(/<[^>]+>/g, "").trim()).slice(0, 10);
      }
    }
    if (!details.actors.length) {
      const actorsSectionMatch2 = html.match(/<b>Glumci:<\/b>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i);
      if (actorsSectionMatch2) {
        const actorMatches = actorsSectionMatch2[1].match(/<a[^>]*>([^<]+)<\/a>/gi);
        if (actorMatches) {
          details.actors = actorMatches.map((a) => a.replace(/<[^>]+>/g, "").trim()).slice(0, 10);
        }
      }
    }
    if (!details.actors.length) {
      const actorMatches = html.match(/<span[^>]*itemprop="actors"[\s\S]*?<a[^>]*>([^<]+)<\/a>/gi);
      if (actorMatches) {
        details.actors = actorMatches.map((a) => a.replace(/<[^>]+>/g, "").trim()).slice(0, 10);
      }
    }
    const directorSectionMatch = html.match(/<dl[^>]*class="info"[\s\S]*?<dt>Director<\/dt>[\s\S]*?<dd[^>]*>([\s\S]*?)<\/dd>/i);
    if (directorSectionMatch) {
      const directorMatches = directorSectionMatch[1].match(/<a[^>]*>([^<]+)<\/a>/gi);
      if (directorMatches) {
        details.directors = directorMatches.map((d) => d.replace(/<[^>]+>/g, "").trim());
      }
    }
    if (!details.directors.length) {
      const directorMatch = html.match(/<span[^>]*itemprop="director"[^>]*>[\s\S]*?<\/span>/gi);
      if (directorMatch) {
        const directorNames = directorMatch[0].match(/<a[^>]*>([^<]+)<\/a>/gi);
        if (directorNames) {
          details.directors = directorNames.map((d) => d.replace(/<[^>]+>/g, "").trim());
        }
      }
    }
    const imdbMatch = html.match(/IMDb\s*([\d.]+)/i);
    if (imdbMatch) {
      details.rating = imdbMatch[1];
    } else {
      const ratingMatch = html.match(/IMDB\s*([\d.]+)\s*\/\s*10/i);
      if (ratingMatch) {
        details.rating = ratingMatch[1];
      }
    }
    if (!details.rating) {
      const tmdbMatch = html.match(/TMDB\s*([\d.]+)/i);
      if (tmdbMatch) {
        details.rating = tmdbMatch[1];
      }
    }
    const durationMatch = html.match(/<p[^>]*class=["'][^"']*meta-line[^"']*["'][^>]*>[\s\S]*?<span[^>]*>(\d+h\s*\d*m|\d+m)<\/span>/i);
    if (durationMatch) {
      details.duration = durationMatch[1].replace(/\s+/g, " ").trim();
    }
    if (!details.duration) {
      const durationMatch2 = html.match(/Trajanje:\s*(\d+)\s*min/i);
      if (durationMatch2) {
        details.duration = durationMatch2[1] + " min";
      }
    }
    const viewsMatch = html.match(/👁\s*([\d.,]+)\s*Pregleda/i);
    if (viewsMatch) {
      details.views = viewsMatch[1];
    }
    // gledajdomace.com specific extraction
    if (!details.title) {
      const gdTitleMatch = html.match(/<h2[^>]*class="[^"]*title[^"]*"[^>]*>([\s\S]*?)<\/h2>/i);
      if (gdTitleMatch) {
        details.title = gdTitleMatch[1].replace(/<[^>]+>/g, "").trim();
      }
    }
    if (!details.year) {
      const gdYearMatch = html.match(/<span[^>]*class="[^"]*op7[^"]*"[^>]*>\s*(\d{4})\s*<\/span>/i);
      if (gdYearMatch) {
        details.year = gdYearMatch[1];
      }
    }
    if (!details.genres.length) {
      const gdGenreMatches = html.match(/<a[^>]*href=["'][^"']*\/category\/[^"']*["'][^>]*>([^<]+)<\/a>/gi);
      if (gdGenreMatches) {
        details.genres = gdGenreMatches.map((g) => g.replace(/<[^>]+>/g, "").trim()).slice(0, 5);
      }
    }
    if (!details.poster) {
      const gdPosterMatch = html.match(/<figure[^>]*class="[^"]*pstr[^"]*"[^>]*>[\s\S]*?<img[^>]*src\s*=\s*["']([^"']+)["']/i);
      if (gdPosterMatch) {
        details.poster = gdPosterMatch[1];
      }
    }
    if (!details.poster) {
      const gdPosterMatch2 = html.match(/<img[^>]*src\s*=\s*["']([^"']*\/wp-content\/uploads[^"']+)["']/i);
      if (gdPosterMatch2) {
        details.poster = gdPosterMatch2[1];
      }
    }
    if (!details.description) {
      const gdDescMatch = html.match(/<div[^>]*class="entry[^"]*"[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
      if (gdDescMatch) {
        details.description = gdDescMatch[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      }
    }
    if (!details.actors.length) {
      const gdActorMatches = html.match(/<div class="cast[^"]*"[\s\S]*?<a[^>]*aria-label="([^"]+)"[^>]*>/gi);
      if (gdActorMatches) {
        details.actors = gdActorMatches.map((a) => {
          const nameMatch = a.match(/aria-label="([^"]+)"/);
          return nameMatch ? nameMatch[1].trim() : "";
        }).filter((a) => a.length > 0).slice(0, 10);
      }
    }
    if (!details.rating) {
      const gdRatingMatch = html.match(/<li[^>]*class="[^"]*fa-fire[^"]*"[^>]*>\s*<span[^>]*class="db tvw"\s*>([\d.]+)<\/span>/i);
      if (gdRatingMatch) {
        details.rating = gdRatingMatch[1];
      }
    }
    if (!details.duration) {
      const gdDurationMatch = html.match(/<li[^>]*class="[^"]*fa-clock[^"]*"[^>]*>\s*<span[^>]*class="db tvw"\s*>([\dhm ]+)<\/span>/i);
      if (gdDurationMatch) {
        details.duration = gdDurationMatch[1].replace(/\s+/g, " ").trim();
      }
    }
    // videoteka.com specific extraction
    if (!details.title) {
      const vtTitleMatch = html.match(/<h1[^>]*class="entry-title"[^>]*>([\s\S]*?)<\/h1>/i);
      if (vtTitleMatch) {
        details.title = vtTitleMatch[1].replace(/<[^>]+>/g, "").replace(/ - Online sa Prevodom/i, "").trim();
      }
    }
    if (!details.year) {
      const vtYearMatch = html.match(/<span[^>]*class="year[^"]*"[^>]*>\s*(\d{4})\s*<\/span>/i);
      if (vtYearMatch) {
        details.year = vtYearMatch[1];
      }
    }
    if (!details.genres.length) {
      const vtGenreMatch = html.match(/<span[^>]*class="genres"[^>]*>([\s\S]*?)<\/span>/i);
      if (vtGenreMatch) {
        const genreLinks = vtGenreMatch[1].match(/<a[^>]*>([^<]+)<\/a>/gi);
        if (genreLinks) {
          details.genres = genreLinks.map((g) => g.replace(/<[^>]+>/g, "").trim()).slice(0, 5);
        }
      }
    }
    if (!details.poster) {
      const vtPosterMatch = html.match(/<div[^>]*class="post-thumbnail"[^>]*>[\s\S]*?<img[^>]*src\s*=\s*["']([^"']+)["']/i);
      if (vtPosterMatch) {
        details.poster = vtPosterMatch[1];
      }
    }
    if (!details.poster) {
      const vtPosterMatch2 = html.match(/<img[^>]*src\s*=\s*["']([^"']*\/wp-content\/uploads[^"']+)["']/i);
      if (vtPosterMatch2) {
        details.poster = vtPosterMatch2[1];
      }
    }
    if (!details.description) {
      const vtDescMatch = html.match(/<div[^>]*class="description"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
      if (vtDescMatch) {
        details.description = vtDescMatch[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      }
    }
    if (!details.actors.length) {
      const vtActorMatches = html.match(/<p[^>]*class="loadactor"[^>]*>([\s\S]*?)<\/p>/i);
      if (vtActorMatches) {
        const actorLinks = vtActorMatches[1].match(/<a[^>]*>([^<]+)<\/a>/gi);
        if (actorLinks) {
          details.actors = actorLinks.map((a) => a.replace(/<[^>]+>/g, "").trim()).slice(0, 10);
        }
      }
    }
    if (!details.directors.length) {
      const vtDirectorMatch = html.match(/<li[^>]*>\s*<span[^>]*>Direktor<\/span>\s*<p[^>]*>([\s\S]*?)<\/p>/i);
      if (vtDirectorMatch) {
        const directorLinks = vtDirectorMatch[1].match(/<a[^>]*>([^<]+)<\/a>/gi);
        if (directorLinks) {
          details.directors = directorLinks.map((d) => d.replace(/<[^>]+>/g, "").trim());
        }
      }
    }
    if (!details.rating) {
      const vtRatingMatch = html.match(/<span[^>]*class="vote[^"]*"[^>]*>\s*<span[^>]*class="num"\s*>([\d.]+)<\/span>/i);
      if (vtRatingMatch) {
        details.rating = vtRatingMatch[1];
      }
    }
    if (!details.duration) {
      const vtDurationMatch = html.match(/<span[^>]*class="duration[^"]*"[^>]*>\s*([\dhm ]+)<\/span>/i);
      if (vtDurationMatch) {
        details.duration = vtDurationMatch[1].replace(/\s+/g, " ").trim();
      }
    }
    const taglineMatch = html.match(/<p[^>]*class=["'][^"']*tagline[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    if (taglineMatch) {
      details.tagline = taglineMatch[1].replace(/<[^>]+>/g, "").trim();
    }
    const countrySectionMatch = html.match(/<dl[^>]*class="info"[\s\S]*?<dt>Country<\/dt>[\s\S]*?<dd[^>]*>([\s\S]*?)<\/dd>/i);
    if (countrySectionMatch) {
      const countryMatches = countrySectionMatch[1].match(/<a[^>]*>([^<]+)<\/a>/gi);
      if (countryMatches) {
        details.country = countryMatches.map((c) => c.replace(/<[^>]+>/g, "").trim()).join(", ");
      }
    }
    return details;
  } catch (e) {
    console.error("Error extracting movie details:", e);
    return {
      title: "",
      poster: "",
      description: "",
      genres: [],
      actors: [],
      directors: [],
      year: "",
      rating: "",
      duration: "",
      country: "",
      views: "",
      tagline: ""
    };
  }
}
async function handleSearch(req, res, urlObj) {
  const search = (urlObj.searchParams.get("s") || "").trim();
  const pageParam = parseInt(urlObj.searchParams.get("page") || "1", 10);
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
  const searchUrl = buildSearchUrl(search, page);
  const html = await fetchHtml(searchUrl);
  const { items, hasNextPage } = parseSearchResults(html, page);
  const out = renderSearchPage({ search, page, items, hasNextPage });
  res.statusCode = 200;
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.end(out);
}
async function handleSearchGledaj(req, res, urlObj) {
  try {
    const search = (urlObj.searchParams.get("s") || "").trim();
    const pageParam = parseInt(urlObj.searchParams.get("page") || "1", 10);
    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const { items, hasNextPage } = await scrapeGledajDomace(search, page);
    const out = renderGledajPage({ search, page, items, hasNextPage });
    res.statusCode = 200;
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.end(out);
  } catch (error) {
    console.error("handleSearchGledaj error:", error);
    res.statusCode = 500;
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.end(`<html><body style="background:#050505;color:white;padding:20px;font-family:sans-serif"><h2>Gre\u0161ka pri u\u010ditavanju</h2><p>${escapeHtml(error.message)}</p><a href="/gledajonline" style="color:#03c1ef">Nazad</a></body></html>`);
  }
}
function collectIframeUrls(html, pageUrl) {
  const urls = [];
  const seen = new Set();
  const iframeRegex = /<iframe[^>]*src=["']([^"']*)["'][^>]*>/gi;
  let match;
  while ((match = iframeRegex.exec(html || "")) !== null) {
    const raw = (match[1] || "").trim().replace(/&amp;/g, "&").replace(/&#038;/g, "&");
    if (!raw) continue;
    try {
      const absolute = new URL(raw, pageUrl).toString();
      if (!seen.has(absolute)) {
        seen.add(absolute);
        urls.push(absolute);
      }
    } catch {
    }
  }
  return urls;
}
function isGledajWrapperUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.hostname.toLowerCase().includes("gledajdomace.com") && /trembed=/.test(parsed.search);
  } catch {
    return false;
  }
}
function isVideotekaWrapperUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.hostname.toLowerCase().includes("videoteka.info") && /trembed=/.test(parsed.search);
  } catch {
    return false;
  }
}
function isN1mwqUrl(value) {
  try {
    return new URL(value).hostname.toLowerCase().includes("n1mwq.org");
  } catch {
    return false;
  }
}
function parseVideotekaSeasons(html) {
  try {
    const seasons = {};
    const articleRegex = /<article[^>]*>[\s\S]*?<\/article>/gi;
    let match;
    while ((match = articleRegex.exec(html || "")) !== null) {
      const block = match[0];
      const epiMatch = block.match(/<span[^>]*class="[^"]*num-epi[^"]*"[^>]*>(\d+)x(\d+)<\/span>/i);
      const linkMatch = block.match(/<a[^>]*href=["'](https:\/\/videoteka\.info\/episode\/[^"']+)["'][^>]*class="lnk-blk"/i);
      const titleMatch = block.match(/<h2[^>]*class="entry-title"[^>]*>([\s\S]*?)<\/h2>/i);
      const imgMatch = block.match(/<img[^>]*src=["']([^"']+)["']/i);
      if (!epiMatch || !linkMatch || !titleMatch) continue;
      const seasonNum = parseInt(epiMatch[1], 10);
      const episodeNum = parseInt(epiMatch[2], 10);
      const title = titleMatch[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();
      const link = linkMatch[1];
      const thumb = imgMatch ? imgMatch[1] : "";
      if (!seasons[seasonNum]) seasons[seasonNum] = {};
      seasons[seasonNum][episodeNum] = {
        href: link,
        title: title || `Epizoda ${episodeNum}`,
        thumb: thumb,
        season: seasonNum,
        episode: episodeNum
      };
    }
    // Parse total season count from the page (e.g. "<span>2</span> Sezone")
    const seasonCountMatch = html.match(/<span[^>]*class="seasons"[^>]*>\s*<span[^>]*>(\d+)<\/span>\s*Sezone/i);
    let totalSeasons = seasonCountMatch ? parseInt(seasonCountMatch[1], 10) : 0;
    // The season dropdown (<a data-season="N">) is the most reliable source of all seasons
    const dropdownRegex = /data-season=["'](\d+)["']/gi;
    let dm;
    while ((dm = dropdownRegex.exec(html || "")) !== null) {
      const n = parseInt(dm[1], 10);
      if (n > 0) {
        if (!seasons[n]) seasons[n] = {};
        if (n > totalSeasons) totalSeasons = n;
      }
    }
    totalSeasons = Math.max(totalSeasons, ...Object.keys(seasons).map(Number), 0);
    // Ensure all seasons from 1 to totalSeasons exist (even if empty)
    for (let s = 1; s <= totalSeasons; s++) {
      if (!seasons[s]) seasons[s] = {};
    }
    return Object.keys(seasons).length ? seasons : null;
  } catch (err) {
    console.error("Failed to parse videoteka seasons:", err.message);
    return null;
  }
}
async function fetchVideotekaSeasonEpisodes(pageHtml, referer, seasonNum) {
  try {
    const postIdMatch = (pageHtml || "").match(/postid-(\d+)/);
    const nonceMatch = (pageHtml || "").match(/"nonce":"([^"]+)"/);
    if (!postIdMatch || !nonceMatch) return null;
    const ajaxBuf = await httpsGet(b64d("aHR0cHM6Ly92aWRlb3Rla2EuaW5mby93cC1hZG1pbi9hZG1pbi1hamF4LnBocA=="), {
      "User-Agent": UA,
      "Content-Type": "application/x-www-form-urlencoded",
      "X-WP-Nonce": nonceMatch[1],
      "Referer": referer
    }, "POST", `action=action_select_season&season=${seasonNum}&post=${postIdMatch[1]}&_wpnonce=${nonceMatch[1]}`);
    if (!ajaxBuf) return null;
    const parsed = parseVideotekaSeasons(ajaxBuf.toString("utf8"));
    return parsed && parsed[seasonNum] && Object.keys(parsed[seasonNum]).length ? parsed[seasonNum] : null;
  } catch (err) {
    console.error("Failed to fetch season episodes via AJAX:", err.message);
    return null;
  }
}
function generateVideotekaSeriesWatchPage({ upstreamUrl, seasons, selectedSeason, selectedEpisode, movieDetails, message, playerEmbed }) {
  const seasonNumbers = Object.keys(seasons || {}).map(Number).sort((a, b) => a - b);
  const episodes = seasons?.[selectedSeason] || {};
  const episodeNumbers = Object.keys(episodes).map(Number).sort((a, b) => a - b);
  const seasonTabs = seasonNumbers.map((num) => `
        <button 
            onclick="switchSeason(${num})" 
            id="s-btn-${num}"
            class="season-tab px-4 py-2 rounded-lg border-2 ${num === selectedSeason ? "bg-primary border-primary text-white" : "bg-gray-dark border-gray-light text-gray-300 hover:bg-gray-light hover:text-white"} transition-all font-bold text-sm whitespace-nowrap"
            tabindex="1">
            Sezona ${num}
        </button>
    `).join("");
  const episodeGrid = episodeNumbers.map((num) => {
    const ep = episodes[num];
    return `
        <a href="/videoteka/watch?url=${encodeURIComponent(upstreamUrl)}&season=${ep.season}&episode=${ep.episode}" 
           class="block group">
            <div class="relative aspect-[2/3] rounded-xl overflow-hidden bg-gray-light mb-2 shadow-lg hover:shadow-primary/50 transition-shadow">
                <img src="${ep.thumb ? `/image-proxy?url=${encodeURIComponent(ep.thumb)}` : "data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 200 300%22><rect fill=%22%23242230%22 width=%22200%22 height=%22300%22/><text x=%22100%22 y=%22150%22 text-anchor=%22middle%22 fill=%22%2394a3b8%22 font-family=%22sans-serif%22 font-size=%2216%22>Nema+Slike</text></svg>"}" 
                     alt="${escapeHtml(ep.title)}" 
                     class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" 
                     onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 200 300%22><rect fill=%22%23242230%22 width=%22200%22 height=%22300%22/><text x=%22100%22 y=%22150%22 text-anchor=%22middle%22 fill=%22%2394a3b8%22 font-family=%22sans-serif%22 font-size=%2216%22>Nema+Slike</text></svg>';">
                <div class="absolute inset-0 bg-black/40 group-hover:bg-black/0 transition-colors"></div>
                <div class="absolute top-2 right-2 bg-red-600/90 text-white text-xs font-bold px-2 py-1 rounded">HD</div>
            </div>
            <span class="block text-xs text-gray-400 uppercase tracking-widest">Epizoda ${num}</span>
            <span class="block text-lg font-bold text-white truncate group-hover:text-primary transition-colors">${escapeHtml(ep.title)}</span>
        </a>
    `;
  }).join("");
  const posterImg = movieDetails?.poster ? `<img src="/image-proxy?url=${encodeURIComponent(movieDetails.poster)}" alt="${escapeHtml(movieDetails.title || "")}" class="w-full h-full object-cover rounded-xl shadow-xl">` : `<div class="w-full h-80 bg-gray-light rounded-xl flex items-center justify-center"><span class="text-gray-500 text-2xl">\u{1F3AC}</span></div>`;
  return `<!DOCTYPE html>
<html lang="hr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(movieDetails?.title || "Serija")}</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
    <script>
        tailwind.config = {
            theme: { extend: { colors: { primary: '#03c1ef', 'gray-dark': '#0f172a', 'gray-light': '#1e293b', 'gray-border': '#334155' } } }
        }
    </script>
    <style>
        body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #020617; color: #f8fafc; min-height: 100vh; }
        .season-tab:hover { background-color: #334155 !important; }
    </style>
</head>
<body class="antialiased">
    <div class="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6">
        ${playerEmbed ? `
        <div class="mb-8">
            <div class="bg-gray-dark rounded-2xl shadow-2xl p-2 border border-gray-border">
                <div class="relative aspect-[16/9] rounded-xl overflow-hidden bg-black">
                    ${playerEmbed}
                </div>
            </div>
        </div>
        ` : ''}
        <header class="mb-8">
            <div class="bg-gray-dark rounded-2xl shadow-2xl p-6 sm:p-8 border border-gray-border">
                <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                    <div class="flex-1">
                        <div class="flex items-center gap-3 mb-2">
                            <span class="text-primary font-bold">SERIJA</span>
                            ${movieDetails?.year ? `<span class="text-gray-500 text-sm">| ${movieDetails.year}</span>` : ''}
                        </div>
                        <h1 class="text-3xl sm:text-4xl font-bold text-white mb-3">${escapeHtml(movieDetails?.title || "Serija")}</h1>
                        <p class="text-gray-400 text-sm leading-relaxed">${escapeHtml(movieDetails?.description || "Gledaj ovu seriju online sa prevodom u HD rezoluciji.")}</p>
                        <div class="flex flex-wrap gap-4 mt-4">
                            ${movieDetails?.genres?.map(g => `<span class="px-3 py-1 bg-gray-light border border-gray-border rounded-full text-sm text-gray-300">${escapeHtml(g)}</span>`).join('') || ''}
                            ${movieDetails?.rating ? `<span class="flex items-center gap-1 bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-bold"><i class="fa fa-star"></i> ${movieDetails.rating}</span>` : ''}
                            ${movieDetails?.duration ? `<span class="flex items-center gap-1 text-gray-400 text-sm"><i class="fa fa-clock"></i> ${movieDetails.duration}</span>` : ''}
                            ${movieDetails?.director ? `<span class="flex items-center gap-1 text-gray-400 text-sm"><i class="fa fa-user-tie"></i> ${escapeHtml(movieDetails.director)}</span>` : ''}
                            ${movieDetails?.actors ? `<span class="flex items-center gap-1 text-gray-400 text-sm"><i class="fa fa-users"></i> ${escapeHtml(movieDetails.actors)}</span>` : ''}
                        </div>
                    </div>
                    <div class="flex gap-3 w-full sm:w-auto">
                        <a href="/videoteka" class="btn-animated bg-gray-light hover:bg-gray-dark text-white px-6 py-3 rounded-xl font-semibold flex items-center justify-center gap-2 border border-gray-border w-full sm:w-auto"><i class="fas fa-home"></i> Po\u010Detna</a>
                        <button onclick="window.location.reload()" class="btn-animated bg-gray-light hover:bg-gray-dark text-white px-6 py-3 rounded-xl font-semibold flex items-center justify-center gap-2 border border-gray-border"><i class="fas fa-sync-alt"></i> Osve\u017Ei</button>
                    </div>
                </div>
            </div>
        </header>
        <div class="bg-gray-dark rounded-2xl shadow-2xl p-6 border border-gray-border">
            <div class="poster-section mb-6">
                ${posterImg}
            </div>
            <div class="flex flex-col lg:flex-row gap-8">
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-4">
                        <h2 class="text-xl font-bold text-white">Sezone</h2>
                        <span class="text-xs text-gray-500 bg-gray-light/50 px-2 py-1 rounded">${seasonNumbers.length} sezona</span>
                    </div>
                    <div class="flex flex-wrap gap-2" id="seasonTabs">
                        ${seasonTabs}
                    </div>
                </div>
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-4">
                        <h2 class="text-xl font-bold text-white">Epizode - Sezona ${selectedSeason}</h2>
                        <span class="text-xs text-gray-500 bg-gray-light/50 px-2 py-1 rounded">${episodeNumbers.length} epizoda</span>
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4" id="episodeGrid">
                        ${episodeGrid || `<div class="col-span-full text-center py-20 text-gray-400"><i class="fa fa-video-slash text-2xl mb-3"></i><p>Nema epizoda za ovu sezonu.</p></div>`}
                    </div>
                </div>
            </div>
        </div>
    </div>
    <script>
        function switchSeason(season) {
            const url = new URL(window.location);
            url.searchParams.set("season", season);
            url.searchParams.delete("episode");
            window.location.href = url.toString();
        }
        const seasonButtons = document.querySelectorAll(".season-tab");
        seasonButtons.forEach(btn => {
            btn.addEventListener("click", function() {
                seasonButtons.forEach(b => b.className = "season-tab px-4 py-2 rounded-lg border-2 bg-gray-dark border-gray-light text-gray-300 hover:bg-gray-light hover:text-white transition-all font-bold text-sm whitespace-nowrap");
                this.className = "season-tab px-4 py-2 rounded-lg border-2 bg-primary border-primary text-white transition-all font-bold text-sm whitespace-nowrap";
            });
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    </script>
</body>
</html>`;
}
function isTrembedWrapperUrl(value) {
  return isGledajWrapperUrl(value) || isVideotekaWrapperUrl(value);
}
async function unwrapGledajIframeUrl(url2, refererUrl) {
  let current = url2;
  for (let hop = 0; hop < 3; hop++) {
    if (!isTrembedWrapperUrl(current)) return current;
    const base = isVideotekaWrapperUrl(current) ? b64d("aHR0cHM6Ly92aWRlb3Rla2EuaW5mby8=") : `${BASE_URL_GLEDAJ}/`;
    try {
      const buf = await httpsGet(current, { "User-Agent": ABYSS_UA, Referer: refererUrl || base });
      const html = buf.toString("utf8");
      const nested = collectIframeUrls(html, current);
      if (!nested.length) return current;
      current = nested[0];
    } catch (err) {
      console.error("Failed to unwrap trembed iframe:", err.message);
      return current;
    }
  }
  return current;
}
function getGledajEpisodePageUrl(entry) {
  if (!entry) return null;
  if (typeof entry === "string") {
    const decoded = decodeEmbedVid(entry);
    if (decoded && isValidAbsoluteUrl(decoded)) return decoded;
    if (isValidAbsoluteUrl(entry)) return entry;
    return null;
  }
  if (typeof entry === "object") {
    if (entry.href && isValidAbsoluteUrl(entry.href)) return entry.href;
    const raw = entry.l || entry.url || entry.href || null;
    if (!raw) return null;
    const decoded = decodeEmbedVid(raw);
    if (decoded && isValidAbsoluteUrl(decoded)) return decoded;
    if (isValidAbsoluteUrl(raw)) return raw;
  }
  return null;
}
async function resolveGledajDomaceVideo(req, pageHtml, pageUrl, season = "", episode = "") {
  const iframeUrls = collectIframeUrls(pageHtml, pageUrl);
  if (iframeUrls.length === 0) {
    return { iframeUrl: null, playerEmbed: null, errorMessage: "Embed iframe not found." };
  }
  const ordered = [
    ...iframeUrls.filter((u) => isAbyssUrl(u)),
    ...iframeUrls.filter((u) => isGledajWrapperUrl(u)),
    ...iframeUrls.filter((u) => !isAbyssUrl(u) && !isGledajWrapperUrl(u))
  ];
  let lastError = null;
  for (const candidate of ordered) {
    const realUrl = await unwrapGledajIframeUrl(candidate, pageUrl);
    if (isAbyssUrl(realUrl)) {
      const resolved = await resolveAbyssEmbed(req, realUrl, pageUrl, season, episode);
      if (resolved && !resolved.errorMessage) return resolved;
      lastError = resolved?.errorMessage || lastError;
      continue;
    }
    if (isByseResolvableUrl(realUrl)) {
      const resolved = await resolveEmbed(req, null, pageUrl, season, episode, buildEmbedResult(realUrl));
      if (resolved && !resolved.errorMessage) return resolved;
      lastError = resolved?.errorMessage || lastError;
    }
  }
  return { iframeUrl: null, playerEmbed: null, errorMessage: lastError || "Failed to resolve media" };
}
async function handleWatchGledaj(req, res, urlObj) {
  const upstreamParam = urlObj.searchParams.get("url") || "";
  if (!isValidAbsoluteUrl(upstreamParam)) {
    res.statusCode = 400;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end('Missing or invalid "url" query parameter');
    return;
  }
  const upstreamUrl = new URL(upstreamParam).toString();
  const html = await fetchHtml(upstreamUrl);
  const movieDetails = await extractMovieDetails(html, upstreamUrl);
  const dbEpisodes = isTvShow(html);
  if (dbEpisodes) {
    const seasonParam = parseInt(urlObj.searchParams.get("season") || "", 10);
    const episodeParam = parseInt(urlObj.searchParams.get("episode") || "", 10);
    const seasonNumbers = Object.keys(dbEpisodes).map(Number).sort((a, b) => a - b);
    const validSeason = seasonNumbers.includes(seasonParam) ? seasonParam : seasonNumbers[0];
    const episodeNumbers = validSeason ? Object.keys(dbEpisodes[validSeason]).map(Number).sort((a, b) => a - b) : [];
    const validEpisode = episodeNumbers.includes(episodeParam) ? episodeParam : episodeNumbers[0];
    if (!seasonParam || !episodeParam || !validSeason || !validEpisode) {
      urlObj.searchParams.set("url", upstreamUrl);
      if (validSeason) urlObj.searchParams.set("season", String(validSeason));
      if (validEpisode) urlObj.searchParams.set("episode", String(validEpisode));
      res.statusCode = 302;
      res.setHeader("Location", `${urlObj.pathname}?${urlObj.searchParams.toString()}`);
      res.end();
      return;
    }
    const episodePageUrl = getGledajEpisodePageUrl(dbEpisodes[validSeason]?.[validEpisode]);
    let resolved2;
    if (episodePageUrl) {
      const episodeHtml = await fetchHtml(episodePageUrl);
      resolved2 = await resolveGledajDomaceVideo(req, episodeHtml || "", episodePageUrl, validSeason, validEpisode);
    } else {
      const embedResult = extractIframeFromEpisode(html, validSeason, validEpisode, dbEpisodes);
      resolved2 = await resolveEmbed(req, urlObj, upstreamUrl, seasonParam, episodeParam, embedResult);
    }
    const out2 = renderWatchPage({
      upstreamUrl,
      isSeries: true,
      seasons: dbEpisodes,
      selectedSeason: validSeason,
      selectedEpisode: validEpisode,
      iframeUrl: resolved2.iframeUrl,
      playerEmbed: resolved2.playerEmbed,
      message: resolved2.errorMessage || (!episodePageUrl ? "Episode iframe not found." : null),
      movieDetails
    });
    res.statusCode = 200;
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Surrogate-Control", "no-store");
    res.end(out2);
    return;
  }
  const resolved = await resolveGledajDomaceVideo(req, html, upstreamUrl);
  const out = renderWatchPage({
    upstreamUrl,
    isSeries: false,
    iframeUrl: resolved.iframeUrl,
    playerEmbed: resolved.playerEmbed,
    message: resolved.errorMessage,
    movieDetails
  });
  res.statusCode = 200;
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Surrogate-Control", "no-store");
  res.end(out);
}
async function handleWatch(req, res, urlObj) {
  const upstreamParam = urlObj.searchParams.get("url") || "";
  if (!isValidAbsoluteUrl(upstreamParam)) {
    res.statusCode = 400;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end('Missing or invalid "url" query parameter');
    return;
  }
  const upstreamUrl = new URL(upstreamParam).toString();
  if (isFilmoviplexAbyssUrl(upstreamUrl)) {
    const resolved = await resolveAbyssEmbed(req, upstreamUrl, upstreamUrl, null, null, { chrome: true });
    const out = renderWatchPage({
      upstreamUrl,
      isSeries: false,
      iframeUrl: null,
      playerEmbed: resolved.playerEmbed,
      message: resolved.errorMessage || "Missing embed data",
      movieDetails: extractMovieDetails("", upstreamUrl)
    });
    res.statusCode = 200;
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Surrogate-Control", "no-store");
    res.end(out);
    return;
  }
  const html = await fetchHtml(upstreamUrl);
  const movieDetails = await extractMovieDetails(html, upstreamUrl);
  const dbEpisodes = isTvShow(html);
  if (dbEpisodes) {
    const seasonParam = parseInt(urlObj.searchParams.get("season") || "", 10);
    const episodeParam = parseInt(urlObj.searchParams.get("episode") || "", 10);
    const seasonNumbers = Object.keys(dbEpisodes).map(Number).sort((a, b) => a - b);
    const validSeason = seasonNumbers.includes(seasonParam) ? seasonParam : seasonNumbers[0];
    const episodeNumbers = validSeason ? Object.keys(dbEpisodes[validSeason]).map(Number).sort((a, b) => a - b) : [];
    const validEpisode = episodeNumbers.includes(episodeParam) ? episodeParam : episodeNumbers[0];
    if (!seasonParam || !episodeParam || !validSeason || !validEpisode) {
      urlObj.searchParams.set("url", upstreamUrl);
      if (validSeason) urlObj.searchParams.set("season", String(validSeason));
      if (validEpisode) urlObj.searchParams.set("episode", String(validEpisode));
      res.statusCode = 302;
      res.setHeader("Location", `${urlObj.pathname}?${urlObj.searchParams.toString()}`);
      res.end();
      return;
    }
    const embedResult2 = extractIframeFromEpisode(html, validSeason, validEpisode, dbEpisodes);
    const resolved2 = await resolveEmbed(req, urlObj, upstreamUrl, seasonParam, episodeParam, embedResult2);
    const out2 = renderWatchPage({
      upstreamUrl,
      isSeries: true,
      seasons: dbEpisodes,
      selectedSeason: validSeason,
      selectedEpisode: validEpisode,
      iframeUrl: resolved2.iframeUrl,
      playerEmbed: resolved2.playerEmbed,
      message: resolved2.errorMessage || (!embedResult2 ? "Episode iframe not found." : null),
      movieDetails
    });
    res.statusCode = 200;
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Surrogate-Control", "no-store");
    res.end(out2);
    return;
  }
  const embedResult = extractIframeFromMovie(html);
  const resolved = await resolveEmbed(req, urlObj, upstreamUrl, null, null, embedResult);
  const out = renderWatchPage({
    upstreamUrl,
    isSeries: false,
    iframeUrl: resolved.iframeUrl,
    playerEmbed: resolved.playerEmbed,
    message: resolved.errorMessage || (!embedResult ? "Movie iframe not found." : null),
    movieDetails
  });
  res.statusCode = 200;
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Surrogate-Control", "no-store");
  res.end(out);
}
async function handleImageProxy(req, res, urlObj) {
  const upstream = urlObj.searchParams.get("url") || "";
  if (!isValidAbsoluteUrl(upstream)) {
    res.statusCode = 400;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end('Missing or invalid "url" query parameter');
    return;
  }
  try {
    const html = await httpsGet(upstream, {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
      "Referer": new URL(upstream).origin
    });
    if (!html) {
      res.statusCode = 502;
      res.setHeader("content-type", "text/plain; charset=utf-8");
      res.end("Image fetch failed");
      return;
    }
    const contentType = "image/jpeg";
    const buffer = html;
    res.statusCode = 200;
    res.setHeader("content-type", contentType);
    res.setHeader("content-length", buffer.length);
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cross-Origin-Embedder-Policy", "unsafe-none");
    res.setHeader("cache-control", "public, max-age=604800, immutable");
    res.end(buffer);
  } catch (err) {
    res.statusCode = 502;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end(`Proxy error: ${err.message}`);
  }
}
async function handlePlayerGet(req, res, urlObj) {
  const iframe_url = urlObj.searchParams.get("url");
  if (!iframe_url) {
    return null;
  }
  const parsed_url = new URL(iframe_url);
  parsed_url.hostname = "hqq.to";
  const new_url = parsed_url.toString();
  try {
    const pageContent = await requestGet(new_url);
    const { videoid, videokey, adbn, v, srt } = extractVideoData(pageContent);
    const image_payload = {
      videoid,
      videokey,
      width: 400,
      height: 400
    };
    const image_res = await requestPost(b64d("aHR0cHM6Ly9ocXEudG8vcGxheWVyL2dldF9wbGF5ZXJfaW1hZ2UucGhw"), image_payload, {
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest",
      "Origin": parsed_url.origin
    });
    const { image, hash_image } = image_res;
    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Click to Continue</title>
<style>
body {
    display: grid;
    place-items: center;
    min-height: 100vh;
    background: #0b0b0b;
    color: #eaeaea;
    margin: 0;
}
.title {
    font-family: system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Cantarell, Noto Sans, "Helvetica Neue", Arial;
    margin-bottom: 12px;
}
.title2 {
    font-family: system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Cantarell, Noto Sans, "Helvetica Neue", Arial;
    margin-bottom: 12px;
}
img {
    display: block;
    max-width: 100%;
    cursor: crosshair;
}
.card {
    position: relative;
    display: inline-block;
    width: 400px;  
    height: 400px; 
    overflow: hidden; 
    line-height: 0;  
}

#cursor {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: red;
    position: absolute;
    pointer-events: none;
    z-index: 10;
    top: 0;
    left: 0;
    margin: 0; 
}
</style>
</head>
<body>
<div class="card" id="mainCard" tabindex="0" style="outline: none;">
    <h3 class="title">Klikni na play ikonu!</h3>
    <img id="cap" width="400" height="400" alt="verification" src="${image}" />
    <div id="cursor"></div>
</div>

<script>
const data = {
    iframe_url: ${JSON.stringify(iframe_url)},
    adbn: ${JSON.stringify(adbn)},
    v: ${JSON.stringify(v)},
    srt: ${JSON.stringify(srt)},
    hash_image: ${JSON.stringify(hash_image)},
    referer: ${JSON.stringify(new_url)}
};

document.addEventListener('DOMContentLoaded', function() {
    const img = document.getElementById('cap');
    const myId = document.getElementById('cursor');
	const mainCard = document.getElementById('mainCard');
    
    const STEP = 10;          
    const CURSOR_SIZE = 22;  
    const OFFSET = CURSOR_SIZE / 2; 

    var curTop = 200 - OFFSET; 
    var curLeft = 200 - OFFSET;

    setTimeout(() => {
        mainCard.focus();
        window.focus();
    }, 100);

    function applyPosition() {
        curTop = Math.max(0, Math.min(curTop, 400 - CURSOR_SIZE));
        curLeft = Math.max(0, Math.min(curLeft, 400 - CURSOR_SIZE));

        myId.style.top = Math.round(curTop) + "px";
        myId.style.left = Math.round(curLeft) + "px";
        myId.style.marginTop = "0px";  // Reset any potential CSS conflict
        myId.style.marginLeft = "0px"; // Reset any potential CSS conflict
    }

    async function test(x, y) {
        const finalX = Math.round(x + OFFSET);
        const finalY = Math.round(y + OFFSET);

        try {
            const resp = await fetch('/player/solve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Object.assign({}, data, { 
                    clickx: finalX, 
                    clicky: finalY 
                }))
            });
            const html = await resp.text();
            document.open();
            document.write(html);
            document.close();
        } catch(e) { console.error(e); }
    }

    // MOUSE CLICK LOGIC
    img.addEventListener('click', function(event) {
        const rect = img.getBoundingClientRect();
        
        // Get exact click position relative to the image
        const mouseX = event.clientX - rect.left;
        const mouseY = event.clientY - rect.top;

        // Shift the red dot so its CENTER (OFFSET) is under the mouse tip
        curLeft = mouseX - OFFSET;
        curTop = mouseY - OFFSET;
        
        applyPosition();
        test(curLeft, curTop);
    });

    // KEYBOARD LOGIC
// Attach keydown to the focused card or the whole document
    mainCard.onkeydown = function(e) {
        var code = e.keyCode || e.which;
        let moved = false;

        if (code == 38) { curTop -= STEP; moved = true; }
        else if (code == 40) { curTop += STEP; moved = true; }
        else if (code == 37) { curLeft -= STEP; moved = true; }
        else if (code == 39) { curLeft += STEP; moved = true; }
        
        if (moved) {
            e.preventDefault();
            applyPosition();
        }

        if (code == 13) { 
            e.preventDefault();
            test(curLeft, curTop);
        }
    };

    // Run once at start to center the dot
    applyPosition();
});
</script>
</body>
</html>
`;
    res.statusCode = 200;
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Surrogate-Control", "no-store");
    res.end(html);
  } catch (error) {
    console.error("Error:", error);
    res.statusCode = 500;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: error.message }));
  }
}
async function handlePlayerSolvePost(req, res) {
  try {
    const body = await parseJSONBody(req);
    const { iframe_url, adbn, v, srt, hash_image, clickx, clicky } = body || {};
    if (!iframe_url || !adbn || !v || !hash_image || typeof clickx !== "number" || typeof clicky !== "number") {
      res.statusCode = 400;
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Missing required fields" }));
      return;
    }
    const host = b64d("aHR0cHM6Ly9ocXEudG8=");
    const postData = JSON.stringify({
      htoken: "",
      sh: "762384534ad2168058529199987f15351806dc76",
      ver: "4",
      secure: "0",
      adb: adbn,
      v,
      token: "",
      gt: "",
      embed_from: "0",
      wasmcheck: 1,
      adscore: "",
      click_hash: encodeURIComponent(hash_image),
      clickx,
      clicky
    });
    const md5ResponseRaw = await fetch(`${host}/player/get_md5.php`, {
      method: "POST",
      body: postData,
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
        "Content-Length": Buffer.byteLength(postData).toString(),
        "Origin": host,
        "Referer": host + "/"
      }
    });
    const md5Text = await md5ResponseRaw.text();
    let md5Response = {};
    if (md5Text.trim()) {
      try {
        md5Response = JSON.parse(md5Text);
      } catch (e) {
        console.error("Parse error");
      }
    }
    let link = "";
    if (md5Response && md5Response.obf_link) {
      let y = decodeUN(md5Response.obf_link);
      if (y && !y.startsWith("http"))
        y = `https:${y}`;
      if (y && y.trim() !== "")
        link = `${y}.mp4.m3u8`;
    }
    const origin = getServerOrigin(req);
    const proxyUrl = `${origin}hls_proxy`;
    const headerBundle = [
      `Referer=${host}/`,
      `Origin=${host}`,
      `User-Agent=Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36`
    ].join("|");
    const encodedHeaders = Buffer.from(headerBundle, "utf8").toString("base64");
    let hlsUrl = `${proxyUrl}?url=${encodeURIComponent(link)}&data=${encodeURIComponent(encodedHeaders)}`;
    if (link && link.trim() !== "") {
      const html = `<!DOCTYPE html>
<html lang="hr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
<title>Player</title>
<link rel="stylesheet" type="text/css" href="/netflix.css">
<style>
    body, html { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
    #player { position: absolute; top:0; left:0; width: 100% !important; height: 100% !important; }
    
    #resume-container {
        display: none;
        background: rgba(15, 23, 42, 0.95);
        color: white;
        padding: 25px;
        text-align: center;
        position: absolute;
        top: 50%; left: 50%;
        transform: translate(-50%, -50%);
        z-index: 9999;
        border-radius: 20px;
        border: 2px solid #3b82f6;
        box-shadow: 0 0 30px rgba(0,0,0,0.5);
        width: 85%;
        max-width: 400px;
        font-family: sans-serif;
    }

    .resume-btn {
        background: #1e293b;
        color: white;
        border: 2px solid #334155;
        padding: 12px 25px;
        margin: 10px 5px;
        cursor: pointer;
        border-radius: 12px;
        font-size: 16px;
        font-weight: bold;
        transition: all 0.2s;
        outline: none;
    }

    .resume-btn:focus {
        background: #3b82f6;
        border-color: white;
        transform: scale(1.1);
    }
</style>
<script src="/jwplayer.js"></script>
<script>jwplayer.key="Ywok59g9j93GtuSU7+axNzjIp/TBfiK4s0vvYg==";</script>
</head>
<body style="margin:0;padding:0;background:#000;">
<div id="player"></div>
<div id="resume-container" style="display:none; background:rgba(0,0,0,0.9); color:white; padding:18px; text-align:center; position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); z-index:9999; border-radius:10px; border:1px solid #ffd700; width:80%; max-width:300px;">
    <p style="color:#ffd700; font-size:14px; font-weight:bold; margin:0 0 10px 0;">Ve\u0107 ste gledali ovaj video. \u017Delite li nastaviti?</p>
    <p style="color:#ffd700; font-size:12px; margin:0 0 15px 0;">Vreme: <span id="resume-time" style="font-weight:bold;"></span></p>
    <button id="resume-btn" style="background:#007bff; color:white; border:none; padding:8px 15px; margin:4px; cursor:pointer; border-radius:5px; font-size:13px;">Nastavi</button>
    <button id="skip-btn" style="background:#6c757d; color:white; border:none; padding:8px 15px; margin:4px; cursor:pointer; border-radius:5px; font-size:13px;">Presko\u010Di</button>
</div>

<script>
function getVideoKey(url) {
  return "video_progress_" + btoa("netu_" + url);
}

const playerInstance = jwplayer("player").setup({
  controls: true,
  sharing: false,
  displaytitle: false,
  displaydescription: false,
  abouttext: "",
  aboutlink: "",	
  skin: { name: "netflix" },
  file: "${hlsUrl}",
  type: "application/vnd.apple.mpegurl",
  tracks: [
    ${srt ? `{ file: "${srt}", label: "CC", kind: "captions", default: true }` : ""}
  ].filter(Boolean),
  captions: {
    color: '#FFFF00',
    fontSize: 16
  },
  width: "100%", 
  height: "100%",
  preload: "none",
  autostart: false
});

const IFRAME_URL = "${iframe_url}";
const videoKey = getVideoKey(IFRAME_URL);

function formatTime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return [h, m > 9 ? m : (h ? '0' + m : m || '0'), s > 9 ? s : '0' + s].filter(Boolean).join(':');
}

playerInstance.on("ready", function () {
  const playerContainer = playerInstance.getContainer();
  const buttonContainer = playerContainer.querySelector(".jw-button-container");
  const spacer = buttonContainer.querySelector(".jw-spacer");
  const timeSlider = playerContainer.querySelector(".jw-slider-time");
  buttonContainer.replaceChild(timeSlider, spacer);

  const rewindContainer = playerContainer.querySelector(
  ".jw-display-icon-rewind"
  );
  const forwardContainer = rewindContainer.cloneNode(true);
  const forwardDisplayButton = forwardContainer.querySelector(
  ".jw-icon-rewind"
  );
  forwardDisplayButton.style.transform = "scaleX(-1)";
  forwardDisplayButton.ariaLabel = "Forward 10 Seconds";
  const nextContainer = playerContainer.querySelector(".jw-display-icon-next");
  nextContainer.parentNode.insertBefore(forwardContainer, nextContainer);

  playerContainer.querySelector(".jw-display-icon-next").style.display = "none";
  const rewindControlBarButton = buttonContainer.querySelector(
  ".jw-icon-rewind"
  );
  const forwardControlBarButton = rewindControlBarButton.cloneNode(true);
  forwardControlBarButton.style.transform = "scaleX(-1)";
  forwardControlBarButton.ariaLabel = "Forward 10 Seconds";
  rewindControlBarButton.parentNode.insertBefore(
  forwardControlBarButton,
  rewindControlBarButton.nextElementSibling
  );

  [forwardDisplayButton, forwardControlBarButton].forEach((button) => {
    button.onclick = () => {
      playerInstance.seek(playerInstance.getPosition() + 10);
    };
  });

    const savedPosition = localStorage.getItem(videoKey);
    if (savedPosition && parseFloat(savedPosition) > 10) {
        const position = parseFloat(savedPosition);
        document.getElementById('resume-time').textContent = formatTime(position);
        document.getElementById('resume-container').style.display = 'block';
        
        setTimeout(() => document.getElementById('resume-btn').focus(), 500);

        document.getElementById('resume-btn').onclick = function() {
            playerInstance.seek(position);
            document.getElementById('resume-container').style.display = 'none';
            playerInstance.play();
        };
        document.getElementById('skip-btn').onclick = function() {
            document.getElementById('resume-container').style.display = 'none';
            playerInstance.play();
        };
    } else {
        playerInstance.play(); 
    }
});

window.addEventListener('keydown', function(e) {
    const modal = document.getElementById('resume-container');
    const isModalOpen = modal && modal.style.display === 'block';

    switch(e.keyCode) {
        case 37: // Left
            if (isModalOpen) document.getElementById('resume-btn').focus();
            else playerInstance.seek(playerInstance.getPosition() - 10);
            break;
            
        case 39: // Right
            if (isModalOpen) document.getElementById('skip-btn').focus();
            else playerInstance.seek(playerInstance.getPosition() + 10);
            break;

        case 13: // Dugme OK / ENTER
            if (!isModalOpen) {
                const state = playerInstance.getState();
                
                // 1. Ako video stoji, pokreni ga
                if (state !== 'playing') {
                    playerInstance.play();
                } else {
                    playerInstance.pause();
                }

                // 2. OVO JE KLJU\u010C ZA FULLSCREEN:
                // Ako nismo u fullscreenu, u\u0111i odmah na prvi pritisak OK dugmeta
                if (!playerInstance.getFullscreen()) {
                    playerInstance.setFullscreen(true);
                }
            }
            break;

        case 38: // Up
            playerInstance.setVolume(playerInstance.getVolume() + 10);
            break;
        case 40: // Down
            playerInstance.setVolume(playerInstance.getVolume() - 10);
            break;

        case 8: // Back dugme (Android TV)
        case 27: // Esc
            if (isModalOpen) {
                modal.style.display = 'none';
                playerInstance.play();
            } else {
                // Ako je u fullscreenu, prvo iza\u0111i iz njega, pa tek onda idi Back
                if (playerInstance.getFullscreen()) {
                    playerInstance.setFullscreen(false);
                } else {
                    window.history.back();
                }
            }
            break;
    }
});

playerInstance.on("time", function(event) {
    if (Math.floor(event.position) % 5 === 0) { 
        localStorage.setItem(videoKey, event.position);
    }
});

playerInstance.on("complete", function() {
    localStorage.removeItem(videoKey);
});
</script>
</body>
</html>`;
      res.statusCode = 200;
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.end(html);
    } else {
      res.statusCode = 404;
      res.end('<html><body><h1 style="color: yellow;">Poku\u0161aj ponovo</h1></body></html>');
    }
  } catch (e) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: e.message }));
  }
}
async function handleHlsProxy(req, res, urlObj) {
  applyCorsHeaders(res);
  if (req.method === "OPTIONS") {
    res.statusCode = 200;
    res.end();
    return;
  }
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.setHeader("allow", "GET, OPTIONS");
    res.end("Method Not Allowed");
    return;
  }
  const upstreamParam = urlObj.searchParams.get("url");
  if (!upstreamParam) {
    res.statusCode = 400;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end('Missing "url" query parameter');
    return;
  }
  const typeParam = urlObj.searchParams.get("type") || "/index.m3u8";
  const dataParam = urlObj.searchParams.get("data") || "";
  const proxyBase = buildProxyBaseUrl(req, urlObj);
  const proxyUrl = `${proxyBase}hls_proxy`;
  let upstreamUrl;
  try {
    upstreamUrl = decodeURIComponent(upstreamParam);
  } catch {
    upstreamUrl = upstreamParam;
  }
  const headerEntries = parseHeaderBundle(dataParam);
  const headers = {};
  for (const [name, value] of headerEntries) {
    if (name && value) {
      headers[name] = Buffer.from(value, "utf-8").toString("latin1");
    }
  }
  if (req.headers["range"]) {
    headers["Range"] = req.headers["range"];
  }
  let upstreamResponse;
  try {
    upstreamResponse = await fetch(upstreamUrl, {
      redirect: "follow",
      headers
    });
  } catch (err) {
    res.statusCode = 502;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end(`Proxy error: ${err.message}`);
    return;
  }
  if (!upstreamResponse.ok && upstreamResponse.status >= 400) {
    const body2 = await upstreamResponse.text();
    res.statusCode = upstreamResponse.status;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end(body2 || `Error fetching URL: ${upstreamUrl}`);
    return;
  }
  res.statusCode = upstreamResponse.status;
  if (typeParam === "/index.m3u8") {
    const text = await upstreamResponse.text();
    const rewritten = rewritePlaylist(text, proxyUrl, dataParam, upstreamUrl);
    res.setHeader("content-type", "application/x-mpegURL");
    res.setHeader("content-disposition", 'attachment; filename="playlist.m3u8"');
    res.end(rewritten);
    return;
  }
  res.setHeader("content-type", "video/mp2t");
  res.setHeader("content-disposition", 'attachment; filename="segment.ts"');
  const body = upstreamResponse.body;
  if (body) {
    const stream = Readable.fromWeb(body);
    stream.on("error", (err) => {
      if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
      res.end(`Proxy stream error: ${err.message}`);
    });
    stream.pipe(res);
  } else {
    const buf = Buffer.from(await upstreamResponse.arrayBuffer());
    res.end(buf);
  }
}
function renderHTMLOnlinesaprevodom(items, search, page) {
  return `
<!DOCTYPE html>
<html lang="hr">
<head>
<meta charset="UTF-8">
<title>Tra\u017Eilica - Onlinesaprevodom</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
    :root {
        --primary: #ff4444;
        --bg: #0f172a; /* Darker slate for modern TV look */
        --card-bg: #1e293b;
        --focus-ring: #3b82f6;
    }

    body { 
        font-family: 'Segoe UI', Roboto, Arial, sans-serif; 
        background: var(--bg); 
        color: white; 
        margin: 0; 
        padding: 0; 
        overflow-x: hidden;
    }

    header { 
        padding: 20px; 
        background: rgba(30, 41, 59, 0.95); 
        position: sticky; 
        top: 0; 
        z-index: 100; 
        backdrop-filter: blur(10px);
        border-bottom: 1px solid #334155;
    }

    form { display: flex; gap: 12px; max-width: 1000px; margin: 0 auto; }

    input[type=search] { 
        flex: 1; 
        padding: 14px; 
        font-size: 18px; 
        border-radius: 12px; 
        border: 2px solid #334155; 
        background: #0f172a; 
        color: white;
        outline: none;
    }
    
    input[type=search]:focus { border-color: var(--focus-ring); background: #1e293b; }

    .btn-action { 
        padding: 12px 24px; 
        font-size: 18px; 
        background: var(--primary); 
        border: none; 
        border-radius: 12px; 
        color: #fff; 
        cursor: pointer; 
        font-weight: bold;
        transition: all 0.2s;
        outline: none;
    }

    .focusable:focus {
        transform: scale(1.08);
        box-shadow: 0 0 20px rgba(59, 130, 246, 0.5);
        background: var(--focus-ring) !important;
        border-color: white !important;
        z-index: 10;
    }

    .grid { 
        display: grid; 
        grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); 
        gap: 20px; 
        padding: 25px; 
        max-width: 1200px; 
        margin: 0 auto;
    }

    .card { 
        background: var(--card-bg); 
        border-radius: 15px; 
        overflow: hidden; 
        text-align: center; 
        text-decoration: none; 
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); 
        border: 2px solid transparent;
        color: white;
        display: block;
        outline: none;
    }

    .card img { width: 100%; aspect-ratio: 2/3; object-fit: cover; transition: 0.3s; }
    
    .title { 
        padding: 12px 8px; 
        font-size: 15px; 
        font-weight: 500;
        white-space: nowrap; 
        overflow: hidden; 
        text-overflow: ellipsis; 
    }

    .pagination { 
        text-align: center; 
        padding: 40px 20px 80px; 
        display: flex; 
        justify-content: center; 
        flex-wrap: wrap; 
        gap: 10px; 
    }

    .pagination a, .pagination button { 
        padding: 14px 22px; 
        background: #334155; 
        color: white; 
        border-radius: 12px; 
        text-decoration: none; 
        border: none;
        font-weight: bold;
        cursor: pointer;
        outline: none;
    }

    .loading-overlay {
        position: fixed; inset: 0;
        background: var(--bg);
        display: flex; flex-direction: column; justify-content: center; align-items: center;
        z-index: 9999;
    }
    
    .spinner {
        border: 5px solid rgba(255, 255, 255, 0.1);
        border-top: 5px solid var(--primary);
        border-radius: 50%; width: 50px; height: 50px;
        animation: spin 1s linear infinite;
        margin-bottom: 15px;
    }
    @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }

    @media (max-width: 600px) {
        .grid { grid-template-columns: repeat(2, 1fr); gap: 12px; padding: 12px; }
        .card img { height: auto; }
        header { padding: 10px; }
    }
</style>
</head>
<body>

<div id="loadingOverlay" class="loading-overlay">
    <div class="spinner"></div>
    <div style="font-size: 20px; font-weight: bold;">U\u010Ditavanje...</div>
</div>

<div id="mainContent" style="opacity: 0; transition: opacity 0.4s;">
    <header>
        <form id="searchForm" action="/onlinesaprevodom">
            <input type="search" name="s" id="searchInput" class="focusable" placeholder="Tra\u017Ei..." value="${escapeHtml(search)}">
            <button type="submit" id="searchButton" class="btn-action focusable">Tra\u017Ei</button>
        </form>
    </header>

    ${items.length > 0 ? `
    <div class="grid">
        ${items.map((m, index) => `
            <a class="card focusable" id="card-${index}" href="/watch?url=${encodeURIComponent(m.href)}">
                <img src="${escapeHtml(m.img)}" onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 300 450%22><rect fill=%22%231e293b%22 width=%22300%22 height=%22450%22/><text x=%22150%22 y=%22225%22 text-anchor=%22middle%22 fill=%22%2394a3b8%22 font-family=%22sans-serif%22 font-size=%2224%22>Nema+Slike</text></svg>';">
                <div class="title">${escapeHtml(m.titleHtml)}</div>
            </a>
        `).join("")}
    </div>
    ` : `
    <div style="text-align:center; padding: 100px 20px; color: #64748b;">
        <h2 style="font-size: 32px; margin-bottom: 10px;">Nema rezultata</h2>
        <p>Poku\u0161ajte s drugim pojmom ili osvje\u017Eite stranicu.</p>
    </div>
    `}

    <div class="pagination">
        ${page > 1 ? `<a href="/onlinesaprevodom?s=${encodeURIComponent(search)}&page=${page - 1}" class="focusable">Prethodna</a>` : ""}
        <a href="/onlinesaprevodom?s=${encodeURIComponent(search)}&page=${page + 1}" class="focusable">Sljede\u0107a</a>
        <button onclick="window.location.reload()" class="focusable">Osvje\u017Ei</button>
        <button onclick="history.back()" class="focusable">Nazad</button>
    </div>
</div> 

<script>
    const loadingOverlay = document.getElementById('loadingOverlay');
    const mainContent = document.getElementById('mainContent');

    function hideLoading() {
        loadingOverlay.style.display = 'none';
        mainContent.style.opacity = '1';
        
        const firstCard = document.getElementById('card-0');
        if (firstCard) {
            firstCard.focus();
        } else {
            document.getElementById('searchInput').focus();
        }
    }

    window.addEventListener('load', () => {
        setTimeout(hideLoading, 300);
    });

    window.addEventListener('pageshow', (e) => {
        if (e.persisted) hideLoading();
    });
</script>

</body>
</html>
`;
}
function renderGledajPage({ search, page, items, hasNextPage }) {
  const cards = items.map((movie, index) => {
    const watchUrl = `/gledajonline/watch?url=${encodeURIComponent(movie.href)}`;
    const imgUrl = movie.img;
    const title = movie.titleHtml.replace(/<[^>]*>/g, "").trim();
    return `
            <div class="flex flex-col">
                <a href="${watchUrl}" 
                   class="tv-card group relative block bg-gray-900 rounded-lg overflow-hidden border-4 border-transparent focus:border-blue-500 focus:ring-4 focus:ring-blue-600/40 transition-all duration-200 outline-none"
                   tabindex="${index + 10}">
                     
                    <div class="relative w-full aspect-[2/3] bg-gray-800 overflow-hidden">
                        <img src="${imgUrl}"
                             alt="${escapeHtml(title)}"
                             loading="lazy"
                             class="absolute inset-0 w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-300"
                             onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220%200%20300%20450%22><rect fill=%22%231e293b%22 width=%22300%22 height=%22450%22/><text x=%22150%22 y=%22225%22 text-anchor=%22middle%22 fill=%22%2394a3b8%22 font-family=%22sans-serif%22 font-size=%2224%22>Nema+Slike</text></svg>';">
                         
                        <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-focus:opacity-100 transition-opacity"></div>
                    </div>

                    <div class="p-2 h-12 flex items-center bg-gray-900">
                        <h2 class="text-[11px] sm:text-xs font-semibold line-clamp-2 text-gray-300 group-focus:text-white leading-tight">
                            ${movie.titleHtml}
                        </h2>
                    </div>
                </a>
            </div>
        `;
  }).join("");
  return `<!DOCTYPE html>
<html lang="hr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>Pretraga: ${escapeHtml(search)} - Gledaj Domace</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <style>
        body { background-color: #050505; color: white; -webkit-tap-highlight-color: transparent; }
        
        /* The "Grid of Truth": prevents any item from being larger than others */
        .poster-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr); /* Mobile default */
            gap: 12px;
            padding: 8px;
        }

        @media (min-width: 640px) { .poster-grid { grid-template-columns: repeat(3, 1fr); gap: 16px; } }
        @media (min-width: 1024px) { .poster-grid { grid-template-columns: repeat(5, 1fr); } }
        @media (min-width: 1440px) { .poster-grid { grid-template-columns: repeat(6, 1fr); } }

        /* Focus Animation for TV/Electron */
        .tv-card:focus {
            transform: translateY(-8px) scale(1.02);
            z-index: 10;
        }

        /* Line Clamp for titles (fallback) */
        .line-clamp-2 {
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }
    </style>
</head>
<body class="p-4 sm:p-8">
    <div class="max-w-[1600px] mx-auto">
        
        <div class="mb-8 max-w-xl mx-auto">
            <form method="get" action="/gledajonline" class="relative group">
                <input name="s" value="${escapeHtml(search)}" placeholder="Tra\u017Ei..."
                       class="w-full bg-gray-900 border-2 border-gray-800 rounded-full py-3 px-6 pl-12 focus:border-blue-600 focus:bg-black outline-none transition-all"
                       tabindex="1">
                <span class="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500">\u{1F50D}</span>
            </form>
        </div>

        ${items.length ? `
            <div class="poster-grid">
                ${cards}
            </div>
        ` : `
            <div class="text-center opacity-50 mt-20 text-xl">Nema rezultata.</div>
        `}

        <div class="mt-16 flex justify-center items-center gap-6 pb-20">
            ${page > 1 ? `<a href="/gledajonline?s=${encodeURIComponent(search)}&page=${page - 1}" class="p-3 bg-gray-800 rounded-lg border-2 border-transparent focus:border-white transition outline-none" tabindex="1000">PRETHODNA</a>` : ""}
            <span class="text-blue-500 font-black tracking-widest uppercase">Strana ${page}</span>
            ${hasNextPage ? `<a href="/gledajonline?s=${encodeURIComponent(search)}&page=${page + 1}" class="p-3 bg-gray-800 rounded-lg border-2 border-transparent focus:border-white transition outline-none" tabindex="1001">SLEDE\u0106A</a>` : ""}
        </div>
		    <div class="mt-12 mb-8 text-center flex justify-center gap-4">
                <a href="javascript:history.back()" class="btn-nav focusable bg-slate-800 text-slate-300 px-8 py-3 rounded-xl border border-slate-700 font-bold">\u{1F519} Nazad</a>
                <a href="javascript:location.reload()" class="btn-nav focusable bg-blue-900 text-blue-100 px-8 py-3 rounded-xl border border-blue-800 font-bold">\u{1F504} Osvje\u017Ei</a>
            </div>
    </div>

    <script>
        document.addEventListener('keydown', (e) => {
            setTimeout(() => {
                const active = document.activeElement;
                if (active && active.classList.contains('tv-card')) {
                    active.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }, 10);
        });
    </script>
</body>
</html>`;
}
async function fetchMovieIframeOnlinesaprevodom(movieUrl) {
  const res = await fetch(movieUrl);
  const html = await res.text();
  const dom = JSDOM(html);
  const doc = dom.window.document;
  const a = doc.querySelector("#videoplayer");
  if (!a) return null;
  const original = a.href;
  if (!original.startsWith("http")) return null;
  const url2 = new URL(original);
  url2.host = "hqq.to";
  return NEW_IFRAME_BASE + encodeURIComponent(url2.toString());
}
async function handleWatchOnlinesaprevodom(req, res, urlObj) {
  const movieUrl = urlObj.searchParams.get("url");
  if (!movieUrl) return res.end("Invalid URL");
  let requestedSeason = urlObj.searchParams.get("season");
  let requestedEpisode = urlObj.searchParams.get("episode");
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
    "Referer": b64d("aHR0cHM6Ly9nb29vZGUucnMv")
  };
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(movieUrl, { headers, signal: controller.signal });
    clearTimeout(timeoutId);
    const html = await response.text();
    const extractMovieDetails2 = (html2) => {
      const details = {
        title: "",
        poster: "",
        rating: "",
        year: "",
        genre: "",
        duration: "",
        description: "",
        director: "",
        actors: []
      };
      const titleMatch = html2.match(/<h1[^>]*class="[^"]*entry-title[^"]*"[^>]*>([^<]+)<\/h1>/i);
      if (titleMatch) details.title = titleMatch[1].trim();
      let posterMatch = html2.match(/<img[^>]*class="[^"]*noad[^"]*"[^>]*src\s*=\s*["']([^"']+)["']/i);
      if (!posterMatch) {
        posterMatch = html2.match(/<div[^>]*class="[^"]*tv-poster[^"]*"[^>]*>\s*<img[^>]*src\s*=\s*["']([^"']+)["']/i);
      }
      if (posterMatch) details.poster = posterMatch[1];
      const ratingMatch = html2.match(/<span[^>]*class="[^"]*progress-value[^"]*"[^>]*>\s*([0-9.]+)\s*<\/span>/i);
      if (ratingMatch) details.rating = ratingMatch[1].trim();
      const detailsDivMatch = html2.match(/<div[^>]*class="[^"]*details[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
      if (detailsDivMatch) {
        const detailsContent = detailsDivMatch[1];
        const yearMatch = detailsContent.match(/<span[^>]*>(\d{4})<\/span>/i);
        if (yearMatch) details.year = yearMatch[1];
        const genreMatch = detailsContent.match(/<span[^>]*itemprop="genre"[^>]*>[\s\S]*?<a[^>]*>([^<]+)<\/a>/i);
        if (genreMatch) details.genre = genreMatch[1].trim();
        const durationMatch = detailsContent.match(/<span[^>]*itemprop="duration"[^>]*>([^<]+)<\/span>/i);
        if (durationMatch) details.duration = durationMatch[1].trim();
      }
      let descMatch = html2.match(/<span[^>]*itemprop="description"[^>]*class="[^"]*trama[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
      if (!descMatch) {
        descMatch = html2.match(/<span[^>]*class="[^"]*trama[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
      }
      if (descMatch) details.description = descMatch[1].trim();
      const directorMatch = html2.match(/<span[^>]*itemprop="director"[^>]*>[\s\S]*?<span[^>]*itemprop="name"[^>]*>[\s\S]*?<a[^>]*>([^<]+)<\/a>/i);
      if (directorMatch) details.director = directorMatch[1].trim();
      const actorsRegex = /<span[^>]*itemprop="actors"[^>]*>[\s\S]*?<span[^>]*itemprop="name"[^>]*>[\s\S]*?<a[^>]*>([^<]+)<\/a/gi;
      let actorsMatch;
      while ((actorsMatch = actorsRegex.exec(html2)) !== null) {
        details.actors.push(actorsMatch[1].trim());
      }
      return details;
    };
    const movieDetails = extractMovieDetails2(html);
    const commonHead = `
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
            <script src="https://cdn.tailwindcss.com"></script>
            <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/4.7.0/css/font-awesome.min.css">
            <style>
                body { background-color: #020617; margin: 0; padding: 0; }

                @media (max-width: 1023px) {
                    .video-section {
                        position: fixed !important;
                        top: 0 !important;
                        left: 0 !important;
                        width: 100% !important;
                        height: auto !important;
                        z-index: 9999 !important;
                        background: #000;
                    }
                    .scroll-section {
                        margin-top: 56.25vw !important;
                        padding: 20px 10px;
                    }
                }

                .focusable { transition: all 0.2s ease; outline: none; }
                .focusable:focus {
                    transform: scale(1.05);
                    background-color: #2563eb !important;
                    border-color: #ffffff !important;
                    box-shadow: 0 0 15px rgba(37, 99, 235, 0.5);
                    z-index: 10;
                }

                @media (min-width: 1024px) {
                    .video-section { position: relative; padding-top: 2rem; }
                    .scroll-section { margin-top: 0; padding: 40px 0; }
                }
            </style>
        `;
    const navButtons = `
            <div class="mt-12 mb-16 text-center flex justify-center gap-6">
                <a href="javascript:history.back()" class="focusable bg-slate-800 text-slate-300 px-10 py-4 rounded-2xl border border-slate-700 font-bold flex items-center gap-2"><span>\u{1F519}</span> Nazad</a>
                <a href="javascript:location.reload()" class="focusable bg-blue-900/40 text-blue-100 px-10 py-4 rounded-2xl border border-blue-800 font-bold flex items-center gap-2"><span>\u{1F504}</span> Osvje\u017Ei</a>
            </div>
        `;
    const streamingMatch = html.match(/var\s+streaming\s*=\s*({.*?});/s);
    const isShow = !!streamingMatch;
    const buildMovieInfo = (details) => {
      if (!details || !details.title) return "";
      const posterHtml = details.poster ? `<img src="${details.poster}" alt="${escapeHtml(details.title)}" class="w-full h-full object-cover">` : `<div class="w-full h-full bg-gray-800 flex items-center justify-center"><span class="text-4xl text-gray-600">\u{1F3AC}</span></div>`;
      const genresHtml = details.genre ? `<span class="px-3 py-1 bg-gray-700 rounded text-sm">${escapeHtml(details.genre)}</span>` : "";
      const actorsHtml = details.actors.length ? details.actors.map((a) => `<span class="text-gray-300">${escapeHtml(a)}</span>`).join(", ") : "";
      return `
                <div class="bg-gray-900/80 rounded-2xl p-6 backdrop-blur-sm border border-gray-800">
                    <div class="flex flex-col md:flex-row gap-6">
                        <!-- Poster -->
                        <div class="w-48 shrink-0 aspect-[2/3] rounded-xl overflow-hidden bg-gray-800 shadow-lg mx-auto md:mx-0">
                            ${posterHtml}
                        </div>

                        <!-- Info -->
                        <div class="flex-1">
                            <h1 class="text-3xl font-bold text-white mb-3">${escapeHtml(details.title)} ${details.year ? `(${details.year})` : ""}</h1>

                            <!-- Rating & Duration -->
                            <div class="flex flex-wrap items-center gap-4 mb-4">
                                ${details.rating ? `<span class="flex items-center gap-1 bg-yellow-600/20 text-yellow-500 px-3 py-1.5 rounded-full text-sm font-bold border border-yellow-600/30">
                                        <i class="fa fa-star"></i> ${details.rating}/10
                                    </span>` : ""}
                                ${details.duration ? `<span class="flex items-center gap-1 text-gray-400 text-sm">
                                        <i class="fa fa-clock-o"></i> ${details.duration} min
                                    </span>` : ""}
                            </div>

                            <!-- Genres -->
                            <div class="flex flex-wrap gap-2 mb-4">
                                ${genresHtml}
                            </div>

                            <!-- Description -->
                            ${details.description ? `<p class="text-gray-300 text-sm leading-relaxed mb-4">${escapeHtml(details.description)}</p>` : ""}

                            <!-- Director -->
                            ${details.director ? `<div class="mb-3">
                                    <span class="text-gray-500 text-xs font-bold uppercase tracking-wider">Re\u017Eija:</span>
                                    <span class="ml-2 text-blue-400 text-sm">${escapeHtml(details.director)}</span>
                                </div>` : ""}

                            <!-- Actors -->
                            ${actorsHtml ? `<div>
                                    <span class="text-gray-500 text-xs font-bold uppercase tracking-wider">Glumci:</span>
                                    <div class="text-gray-300 text-sm mt-1.5 leading-relaxed">${actorsHtml}</div>
                                </div>` : ""}
                        </div>
                    </div>
                </div>
            `;
    };
    const renderPage = (title, playerHtml, contentHtml = "") => `
            <!DOCTYPE html><html lang="hr"><head>${commonHead}<title>${title}</title></head>
            <body class="text-white">
                <div class="video-section">
                    <div class="container mx-auto max-w-6xl">
                        <div class="relative w-full aspect-video bg-black lg:rounded-3xl overflow-hidden lg:border border-slate-800 lg:shadow-2xl">
                            ${playerHtml}
                        </div>
                    </div>
                </div>

                <div class="scroll-section">
                    <div class="container mx-auto max-w-6xl">
                        ${contentHtml}
                        ${navButtons}
                    </div>
                </div>

                <script>
                    window.addEventListener('load', () => {
                        const firstBtn = document.querySelector('.focusable');
                        if(firstBtn) firstBtn.focus();
                    });
                </script>
            </body></html>`;
    if (!isShow) {
      const iframe = await fetchMovieIframeOnlinesaprevodom(movieUrl);
      res.writeHead(200, { "Content-Type": "text/html" });
      if (!iframe) {
        return res.end(renderPage("Gre\u0161ka", `<div class="flex items-center justify-center h-full text-red-500 font-bold">Izvor nije prona\u0111en.</div>`));
      }
      const movieInfoHtml2 = buildMovieInfo(movieDetails);
      return res.end(renderPage("Movie Player", `<iframe src="${escapeHtml(iframe)}" class="absolute inset-0 w-full h-full" allowfullscreen></iframe>`, movieInfoHtml2));
    }
    let streamingData = JSON.parse(streamingMatch[1]);
    const organized = {};
    Object.keys(streamingData).forEach((key) => {
      const parts = key.match(/s(\d+)_(\d+)/);
      if (parts) {
        const s = parts[1], e = parts[2];
        if (!organized[s]) organized[s] = [];
        organized[s].push(e);
      }
    });
    const availableSeasons = Object.keys(organized).sort((a, b) => a - b);
    if (!requestedSeason || !organized[requestedSeason]) requestedSeason = availableSeasons[0];
    const episodesInSelectedSeason = organized[requestedSeason].sort((a, b) => a - b);
    if (!requestedEpisode || !episodesInSelectedSeason.includes(requestedEpisode)) {
      requestedEpisode = episodesInSelectedSeason[0];
    }
    const currentIframe = streamingData[`s${requestedSeason}_${requestedEpisode}`];
    const seasonTabs = `
            <div class="flex flex-wrap gap-3 mb-8">
                ${availableSeasons.map((s) => `
                    <a href="?url=${encodeURIComponent(movieUrl)}&season=${s}&episode=1" 
                       class="focusable px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest border-2 transition-all ${s === requestedSeason ? "bg-blue-600 border-blue-400 text-white" : "bg-slate-800/50 border-slate-700 text-slate-400"}">
                       Sezona ${s}
                    </a>
                `).join("")}
            </div>`;
    const episodeGrid = `
            <div class="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-3">
                ${episodesInSelectedSeason.map((e) => `
                    <a href="?url=${encodeURIComponent(movieUrl)}&season=${requestedSeason}&episode=${e}"
                       class="focusable p-5 text-center rounded-2xl border-2 font-black transition-all ${e === requestedEpisode ? "bg-blue-600 border-blue-400 text-white" : "bg-slate-800/50 border-slate-700 text-slate-400"}">
                       ${e}
                    </a>
                `).join("")}
            </div>`;
    const movieInfoHtml = buildMovieInfo(movieDetails);
    const tvContent = `
            <div class="space-y-6">
                ${movieInfoHtml}
                <div class="border-t border-gray-800 pt-6">
                    ${seasonTabs}
                    ${episodeGrid}
                </div>
            </div>
        `;
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end(renderPage(
      `S${requestedSeason} E${requestedEpisode}`,
      `<iframe src="${NEW_IFRAME_BASE}${currentIframe}" class="absolute inset-0 w-full h-full" allowfullscreen></iframe>`,
      tvContent
    ));
  } catch (err) {
    res.end("Fetch Error: " + err.message);
  }
}
async function scrapeOnlinesaprevodom(search, page) {
  const ONLINESAPREVODOM_BASE = b64d("aHR0cHM6Ly9vbmxpbmVzYXByZXZkb20ubmV0Lw==");
  const url2 = page === 1 ? `${ONLINESAPREVODOM_BASE}?s=${encodeURIComponent(search)}` : `${ONLINESAPREVODOM_BASE}page/${page}/?s=${encodeURIComponent(search)}`;
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
     "Referer": ONLINESAPREVODOM_BASE
  };
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url2, {
      headers,
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (!response.ok) {
    }
    const html = await response.text();
    const dom = JSDOM(html);
    const doc = dom.window.document;
    const items = [...doc.querySelectorAll("div.item")].map((item) => {
      const a = item.querySelector("a[rel='bookmark']");
      const img = item.querySelector("img.lazy") || item.querySelector("img[data-src]") || item.querySelector("img[src]");
      const titleElement = item.querySelector("h2.movie-title");
      const title = titleElement ? titleElement.textContent.trim() : null;
      let poster = null;
      if (img) {
        poster = img.getAttribute("data-src") || img.getAttribute("data-lazy-src") || img.getAttribute("data-original") || img.src;
      }
      return {
        title,
        poster,
        url: a?.href
      };
    });
    const validItems = items.filter((i) => i.title && i.poster && i.url);
    return validItems.map((item) => {
      const yearMatch = item.title ? item.title.match(/\((\d{4})\)/) : null;
      let imgUrl = item.poster;
      if (imgUrl) {
        imgUrl = `/image-proxy?url=${encodeURIComponent(imgUrl)}`;
      }
      return {
        href: item.url,
        img: imgUrl,
        titleHtml: item.title ? item.title.replace(/\(\d{4}\)/, "").trim() : "",
        year: yearMatch ? yearMatch[1] : "",
        source: "onlinesaprevodom"
      };
    });
  } catch (error) {
    clearTimeout(timeoutId);
    if (error.name === "AbortError") {
      console.error(`Fetch request for ${url2} timed out.`);
      return [];
    } else {
      console.error(`Error fetching or parsing ${url2}:`, error.message);
      return [];
    }
  }
}
async function handleSearchOnlinesaprevodom(req, res, urlObj) {
  const search = urlObj.searchParams.get("s") || "";
  const page = parseInt(urlObj.searchParams.get("page") || "1");
  try {
    const results = await scrapeOnlinesaprevodom(search, page);
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(renderHTMLOnlinesaprevodom(results, search, page));
  } catch (error) {
    console.error("Error in handleSearchOnlinesaprevodom:", error.message);
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("Internal Server Error");
  }
}
async function scrapeMovies(searchQuery = "", page = 1) {
  let searchUrl;
  const BALKANTEKA_BASE = b64d("aHR0cHM6Ly9iYWxrYW50ZWthLm5ldA==");
  if (page === 1) {
    searchUrl = `${BALKANTEKA_BASE}/${searchQuery ? "?s=" + encodeURIComponent(searchQuery) : ""}`;
  } else {
    searchUrl = `${BALKANTEKA_BASE}/page/${page}/${searchQuery ? "?s=" + encodeURIComponent(searchQuery) : ""}`;
  }
  try {
    const htmlBuf = await httpsGet(searchUrl, {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.5",
      "Connection": "keep-alive",
      "Upgrade-Insecure-Requests": "1"
    });
    const html = htmlBuf.toString("utf8");
    const movieRegex = /<div class="td_module_1 td_module_wrap td-animation-stack td-meta-info-hide td-cpt-post">[\s\S]*?<div class="td-module-thumb"><a href="(https:\/\/balkanteka\.net\/[^"]+)"[^>]*title="([^"]+)"[^>]*>[\s\S]*?<img class="entry-thumb"[^>]*src="[^"]*"[^>]*data-img-url="([^"]+)"[^>]*>[\s\S]*?<\/div>[\s\S]*?<h3 class="entry-title td-module-title"><a[^>]*title="[^"]*">([^<]*)<\/a>/g;
    const movies = [];
    let match;
    while ((match = movieRegex.exec(html)) !== null) {
      movies.push({
        title: match[4].trim(),
        imageUrl: match[3],
        link: match[1]
      });
    }
    if (movies.length === 0) {
      const altMovieRegex = /<div class="td-module-image">[\s\S]*?<div class="td-module-thumb"><a href="(https:\/\/balkanteka\.net\/[^"]+)"[^>]*title="([^"]+)"[^>]*>[\s\S]*?<img class="entry-thumb"[^>]*src="[^"]*"[^>]*data-img-url="([^"]+)"[^>]*>[\s\S]*?<\/div>[\s\S]*?<h3 class="entry-title td-module-title"><a[^>]*title="[^"]*">([^<]*)<\/a>/g;
      let altMatch;
      while ((altMatch = altMovieRegex.exec(html)) !== null) {
        movies.push({
          title: altMatch[4].trim(),
          imageUrl: altMatch[3],
          link: altMatch[1]
        });
      }
    }
    const totalPagesRegex = /<a href="[^"]*page\/(\d+)[^"]*" class="last"[^>]*title="[^"]*(\d+)[^"]*"[^>]*>/;
    const pageMatch = html.match(totalPagesRegex);
    const totalPages = pageMatch ? parseInt(pageMatch[1]) || parseInt(pageMatch[2]) : 1;
    return {
      movies,
      currentPage: page,
      totalPages,
      searchQuery
    };
  } catch (error) {
    console.error("Error scraping:", error);
    return { movies: [], currentPage: page, totalPages: 1, searchQuery };
  }
}
async function extractNetuUrl(movieUrl) {
  try {
    const htmlBuf = await httpsGet(movieUrl, {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.5"
    });
    const html = htmlBuf.toString("utf8");
    const hashScriptRegex = /hash\.php\?hash=([a-zA-Z0-9]+)/;
    const hashScriptMatch = html.match(hashScriptRegex);
    if (hashScriptMatch && hashScriptMatch[1]) {
      const hashValue = hashScriptMatch[1];
      if (hashValue) {
        const netuUrl = `${b64d("aHR0cHM6Ly9ocXEudG8vcGxheWVyL2VtYmVkX3BsYXllci5waHA=")}?vid=${hashValue}&autoplay=none`;
        return netuUrl;
      } else {
        return null;
      }
    } else {
      return null;
    }
  } catch (error) {
    console.error("Error extracting URL:", error);
  }
}
function generateHTML(moviesData, searchQuery, currentPage) {
  const { movies, totalPages } = moviesData;
  return `
<!DOCTYPE html>
<html lang="hr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>${searchQuery ? `Pretraga: ${searchQuery} - Balkanteka` : "Balkanteka"}</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
        body {
            font-family: 'Inter', sans-serif;
            background: #050505;
            color: #f1f5f9;
            min-height: 100vh;
            -webkit-tap-highlight-color: transparent;
        }
        :focus {
            outline: none !important;
            ring: 4px;
            border-color: #3b82f6 !important;
            background-color: #1e293b !important;
            transform: scale(1.03);
            z-index: 50;
        }

        .movie-card {
            transition: all 0.2s ease-out;
        }

        .movie-card:focus-within {
            transform: scale(1.05);
            box-shadow: 0 0 0 4px #3b82f6, 0 20px 25px -5px rgba(0, 0, 0, 0.5);
            z-index: 10;
        }

        .btn-animated { transition: all 0.2s ease; }

        input:focus {
            background: #1e293b !important;
            color: white !important;
        }

        .fade-in { animation: fadeIn 0.4s ease-out; }
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
        }

        .poster-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 12px;
            padding: 8px;
        }

        @media (min-width: 640px) { .poster-grid { grid-template-columns: repeat(3, 1fr); gap: 16px; } }
        @media (min-width: 1024px) { .poster-grid { grid-template-columns: repeat(5, 1fr); gap: 16px; } }
        @media (min-width: 1440px) { .poster-grid { grid-template-columns: repeat(6, 1fr); gap: 20px; } }
        @media (min-width: 1920px) { .poster-grid { grid-template-columns: repeat(7, 1fr); gap: 20px; } }
    </style>
</head>
<body class="p-4 sm:p-8">
    <div class="container mx-auto max-w-[1600px]">

        <div class="bg-slate-800 rounded-2xl shadow-2xl p-4 sm:p-8 mb-8 fade-in border border-slate-700">
            <div class="flex flex-col lg:flex-row items-center justify-between gap-6">
                <div class="flex flex-col sm:flex-row gap-4 w-full lg:w-2/3">
                    <form id="searchForm" class="flex-1 relative">
                        <div class="relative">
                            <i class="fas fa-search absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 text-xl"></i>
                            <input 
                                type="text" 
                                id="searchInput" 
                                placeholder="Pretra\u017Ei filmove..." 
                                value="${searchQuery.replace(/"/g, '"')}"
                                class="w-full pl-12 pr-4 py-4 text-lg bg-slate-900 border-2 border-slate-700 rounded-xl focus:outline-none transition-all"
                            >
                        </div>
                    </form>
                    <button type="submit" form="searchForm" class="btn-animated bg-blue-600 hover:bg-blue-500 text-white px-8 py-4 rounded-xl font-bold flex items-center justify-center gap-2">
                        <i class="fas fa-search"></i> Tra\u017Ei
                    </button>
                </div>
                <div class="flex gap-3 w-full lg:w-auto">
                    <button onclick="window.location.reload()" class="btn-animated bg-slate-700 hover:bg-slate-600 text-white px-5 py-4 rounded-xl font-semibold flex items-center justify-center gap-2">
                        <i class="fas fa-sync-alt"></i> Osve\u017Ei
                    </button>
                    <button onclick="window.location.href='/'" class="btn-animated bg-slate-900 hover:bg-black text-white px-5 py-4 rounded-xl font-semibold flex items-center justify-center gap-2 border border-slate-700">
                        <i class="fas fa-home"></i> Po\u010Detna
                    </button>
                </div>
            </div>
        </div>

        <div class="mb-8 fade-in px-2">
            <h2 class="text-2xl sm:text-3xl font-bold text-white flex items-center gap-3">
                ${searchQuery ? `<i class="fas fa-search text-blue-600"></i> Rezultati: ${searchQuery}` : '<i class="fas fa-fire text-orange-500"></i> Najnovije'}
            </h2>
        </div>

        <div id="moviesContainer" class="poster-grid">
            ${movies.length > 0 ? movies.map((movie) => `
                    <div class="movie-card bg-slate-800 rounded-xl overflow-hidden shadow-lg border border-slate-700 group">
                        <div class="relative aspect-[2/3] overflow-hidden">
                            <img 
                                src="/image-proxy?url=${encodeURIComponent(movie.imageUrl)}" 
                                alt="${escapeHtml(movie.title)}" 
                                class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 400 600%22><rect fill=%22%231e293b%22 width=%22400%22 height=%22600%22/><text x=%22200%22 y=%22300%22 text-anchor=%22middle%22 fill=%22%2394a3b8%22 font-family=%22sans-serif%22 font-size=%2224%22>Nema+Slike</text></svg>';">
                            >
                            <div class="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-transparent opacity-0 group-focus:opacity-100 transition-opacity"></div>
                        </div>
                        <div class="p-3">
                            <h3 class="text-lg font-bold text-white line-clamp-2 h-14 group-focus:text-white transition-colors">
                                ${movie.title}
                            </h3>
                            <a 
                                href="/balkanteka/watch?url=${encodeURIComponent(movie.link)}" 
                                class="btn-animated w-full bg-blue-600 hover:bg-blue-500 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2"
                            >
                                <i class="fas fa-play"></i> Gledaj
                            </a>
                        </div>
                    </div>
                `).join("") : `<div class="col-span-full text-center py-20 bg-slate-800 rounded-2xl border border-dashed border-slate-700">
                    <i class="fas fa-film text-6xl text-slate-600 mb-4"></i>
                    <h3 class="text-xl font-bold text-slate-400">Nije prona\u0111eno</h3>
                </div>`}
        </div>

        ${totalPages > 1 ? `
        <div class="flex flex-wrap justify-center items-center gap-3 mb-12 pb-10" id="paginationContainer">
            <a href="/balkanteka/search?s=${encodeURIComponent(searchQuery)}&page=${currentPage > 1 ? currentPage - 1 : 1}" 
               class="px-5 py-3 bg-slate-800 rounded-xl border border-slate-700 hover:bg-slate-700 focus:bg-blue-600 focus:text-white transition-all">
               <i class="fas fa-chevron-left"></i>
            </a>
            
            <span class="px-6 py-3 bg-slate-900 border border-slate-700 rounded-xl font-bold text-blue-600">
                ${currentPage} / ${totalPages}
            </span>
            
            <a href="/balkanteka/search?s=${encodeURIComponent(searchQuery)}&page=${currentPage < totalPages ? currentPage + 1 : totalPages}" 
               class="px-5 py-3 bg-slate-800 rounded-xl border border-slate-700 hover:bg-slate-700 focus:bg-blue-600 focus:text-white transition-all">
               <i class="fas fa-chevron-right"></i>
            </a>
        </div>
        ` : ""}
    </div>

    <script>
        document.getElementById('searchForm').addEventListener('submit', function(e) {
            e.preventDefault();
            const query = document.getElementById('searchInput').value.trim();
            if (query) {
                window.location.href = '/balkanteka/search?s=' + encodeURIComponent(query);
            }
        });

        window.scrollTo({ top: 0, behavior: 'smooth' });
    </script>
</body>
</html>`;
}
var VIDEOTEKA_BASE = b64d("aHR0cHM6Ly92aWRlb3Rla2EuaW5mby8=");
function findVideotekaEpisodeLink(html, season, episode) {
  const sNum = Number(season);
  const eNum = Number(episode);
  if (!Number.isFinite(sNum) || !Number.isFinite(eNum)) return null;
  const articleRegex = /<article[^>]*>[\s\S]*?<\/article>/gi;
  let artMatch;
  while ((artMatch = articleRegex.exec(html || "")) !== null) {
    const art = artMatch[0];
    const epMatch = art.match(/<span[^>]*class="[^"]*num-epi[^"]*"[^>]*>(\d+)x(\d+)<\/span>/i);
    if (!epMatch) continue;
    if (Number(epMatch[1]) !== sNum || Number(epMatch[2]) !== eNum) continue;
    const linkMatch = art.match(/<a[^>]*href=["'](https:\/\/videoteka\.info\/episode\/[^"']+)["'][^>]*class="lnk-blk"/i);
    if (linkMatch) return linkMatch[1];
  }
  return null;
}
async function scrapeVideoteka(searchQuery = "", page = 1) {
  const isHomepage = !searchQuery;
  const searchUrl = (isHomepage && page > 1)
    ? `${VIDEOTEKA_BASE}/page/${page}/?s=`
    : `${VIDEOTEKA_BASE}/?s=${encodeURIComponent(searchQuery)}`;

  let totalPages = 1;          // ← declared outside try
  const currentPage = page;    // ← optional, but cleaner

  try {
    const response = await fetch(searchUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "hr-HR,hr;q=0.9,en-US;q=0.8,en;q=0.7",
        "Referer": VIDEOTEKA_BASE + "/"
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for ${searchUrl}`);
    }

    const html = await response.text();
    const results = [];
    const seen = new Set();
    const articleRegex = /<li id="post-\d+"[^>]*>[\s\S]*?<article[^>]*>[\s\S]*?<\/article>[\s\S]*?<\/li>/gi;
    let match;

    while ((match = articleRegex.exec(html)) !== null) {
      const block = match[0];
      const titleMatch = block.match(/<h2[^>]*class="entry-title"[^>]*>([\s\S]*?)<\/h2>/i);
      const linkMatch = block.match(/<a[^>]*href=["'](https:\/\/videoteka\.info\/(?:movies|series)\/[^"']+)["'][^>]*class="lnk-blk"/i);
      const imgMatch = block.match(/<img[^>]*src=["']([^"']+)["']/i);
      const isSeries = /(?:^|\s)series(?:\s|$)/i.test(block) || /\/series\//.test(linkMatch ? linkMatch[1] : "");
      if (!titleMatch || !linkMatch) continue;

      const title = titleMatch[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();
      const link = linkMatch[1];
      if (seen.has(link)) continue;
      seen.add(link);

      results.push({
        title,
        link,
        imageUrl: imgMatch ? (imgMatch[1].startsWith("//") ? "https:" + imgMatch[1] : imgMatch[1]) : "",
        type: isSeries ? "series" : "movie"
      });
    }

    const pageLinks = [...html.matchAll(/page\/(\d+)\/\?/gi)].map(m => parseInt(m[1], 10));
    totalPages = pageLinks.length > 0 ? Math.max(...pageLinks) : 1;

    return { movies: results, currentPage, totalPages, searchQuery };
  } catch (error) {
    console.error("Error scraping videoteka:", error);
    return { movies: [], currentPage, totalPages, searchQuery }; // totalPages now in scope
  }
}
function generateVideotekaHTML(moviesData, searchQuery, currentPage) {
  const { movies, totalPages } = moviesData;
  return `
<!DOCTYPE html>
<html lang="hr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>${searchQuery ? `Pretraga: ${searchQuery} - Videoteka` : "Videoteka"}</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
        body {
            font-family: 'Inter', sans-serif;
            background: #050505;
            color: #f1f5f9;
            min-height: 100vh;
            -webkit-tap-highlight-color: transparent;
        }
        :focus {
            outline: none !important;
            ring: 4px;
            border-color: #03c1ef !important;
            background-color: #1e293b !important;
            transform: scale(1.03);
            z-index: 50;
        }

        .movie-card {
            transition: all 0.2s ease-out;
        }

        .movie-card:focus-within {
            transform: scale(1.05);
            box-shadow: 0 0 0 4px #03c1ef, 0 20px 25px -5px rgba(0, 0, 0, 0.5);
            z-index: 10;
        }

        .btn-animated { transition: all 0.2s ease; }

        input:focus {
            background: #1e293b !important;
            color: white !important;
        }

        .fade-in { animation: fadeIn 0.4s ease-out; }
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
        }

        .poster-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 12px;
            padding: 8px;
        }

        @media (min-width: 640px) { .poster-grid { grid-template-columns: repeat(3, 1fr); gap: 16px; } }
        @media (min-width: 1024px) { .poster-grid { grid-template-columns: repeat(5, 1fr); gap: 16px; } }
        @media (min-width: 1440px) { .poster-grid { grid-template-columns: repeat(6, 1fr); gap: 20px; } }
        @media (min-width: 1920px) { .poster-grid { grid-template-columns: repeat(7, 1fr); gap: 20px; } }
    </style>
</head>
<body class="p-4 sm:p-8">
    <div class="container mx-auto max-w-[1600px]">

        <div class="bg-slate-800 rounded-2xl shadow-2xl p-4 sm:p-8 mb-8 fade-in border border-slate-700">
            <div class="flex flex-col lg:flex-row items-center justify-between gap-6">
                <div class="flex flex-col sm:flex-row gap-4 w-full lg:w-2/3">
                    <form id="searchForm" class="flex-1 relative">
                        <div class="relative">
                            <i class="fas fa-search absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 text-xl"></i>
                            <input 
                                type="text" 
                                id="searchInput" 
                                placeholder="Tra\u017Ei filmove i serije..." 
                                value="${escapeHtml(searchQuery)}"
                                class="w-full pl-12 pr-4 py-4 text-lg bg-slate-900 border-2 border-slate-700 rounded-xl focus:outline-none transition-all"
                            >
                        </div>
                    </form>
                    <button type="submit" form="searchForm" class="btn-animated bg-blue-600 hover:bg-blue-500 text-white px-8 py-4 rounded-xl font-bold flex items-center justify-center gap-2">
                        <i class="fas fa-search"></i> Tra\u017Ei
                    </button>
                </div>
                <div class="flex gap-3 w-full lg:w-auto">
                    <button onclick="window.location.reload()" class="btn-animated bg-slate-700 hover:bg-slate-600 text-white px-5 py-4 rounded-xl font-semibold flex items-center justify-center gap-2">
                        <i class="fas fa-sync-alt"></i> Osve\u017Ei
                    </button>
                    <button onclick="window.location.href='/'" class="btn-animated bg-slate-900 hover:bg-black text-white px-5 py-4 rounded-xl font-semibold flex items-center justify-center gap-2 border border-slate-700">
                        <i class="fas fa-home"></i> Po\u010Detna
                    </button>
                </div>
            </div>
        </div>

        <div class="mb-8 fade-in px-2">
            <h2 class="text-2xl sm:text-3xl font-bold text-white flex items-center gap-3">
                ${searchQuery ? `<i class="fas fa-search text-blue-600"></i> Rezultati: ${searchQuery}` : '<i class="fas fa-fire text-orange-500"></i> Najnovije'}
            </h2>
        </div>

        <div id="moviesContainer" class="poster-grid">
            ${movies.length > 0 ? movies.map((movie) => {
        const typeLabel = movie.type === "series" ? '<span class="text-xs bg-blue-600/20 text-blue-600 px-2 py-1 rounded">Serija</span>' : '<span class="text-xs bg-gray/50 text-gray-light px-2 py-1 rounded">Film</span>';
        return `<div class="movie-card bg-slate-800 rounded-xl overflow-hidden shadow-lg border border-slate-700 group">
                        <div class="relative aspect-[2/3] overflow-hidden">
                            <img src="/image-proxy?url=${encodeURIComponent(movie.imageUrl)}" alt="${escapeHtml(movie.title)}" class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 400 600%22><rect fill=%22%231e293b%22 width=%22400%22 height=%22600%22/><text x=%22200%22 y=%22300%22 text-anchor=%22middle%22 fill=%22%2394a3b8%22 font-family=%22sans-serif%22 font-size=%2224%22>Nema+Slike</text></svg>';">
                        </div>
                        <div class="p-3">
                            <div class="flex justify-between items-start mb-2">
                                <h3 class="text-lg font-bold text-white line-clamp-2 h-14 group-focus:text-white transition-colors">${escapeHtml(movie.title)}</h3>
                                ${typeLabel}
                            </div>
                            <a href="/videoteka/watch?url=${encodeURIComponent(movie.link)}" class="btn-animated w-full bg-blue-600 hover:bg-blue-500 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2"><i class="fas fa-play"></i> Gledaj</a>
                        </div>
                    </div>
                `}).join("") : `<div class="col-span-full text-center py-20 bg-slate-800 rounded-2xl border border-dashed border-slate-700"><i class="fas fa-film text-6xl text-slate-600 mb-4"></i><h3 class="text-xl font-bold text-slate-400">Nije prona\u0111eno</h3></div>`}
        </div>

        ${totalPages > 1 ? `
        <div class="flex flex-wrap justify-center items-center gap-3 mb-12 pb-10" id="paginationContainer">
            <a href="/videoteka/search?s=${encodeURIComponent(searchQuery)}&page=${currentPage > 1 ? currentPage - 1 : 1}" class="px-5 py-3 bg-slate-800 rounded-xl border border-slate-700 hover:bg-slate-700 focus:bg-blue-600 focus:text-white transition-all"><i class="fas fa-chevron-left"></i></a>
            <span class="px-6 py-3 bg-slate-900 border border-slate-700 rounded-xl font-bold text-blue-600">${currentPage} / ${totalPages}</span>
            <a href="/videoteka/search?s=${encodeURIComponent(searchQuery)}&page=${currentPage < totalPages ? currentPage + 1 : totalPages}" class="px-5 py-3 bg-slate-800 rounded-xl border border-slate-700 hover:bg-slate-700 focus:bg-blue-600 focus:text-white transition-all"><i class="fas fa-chevron-right"></i></a>
        </div>
        ` : ""}
    </div>

    <script>
        document.getElementById('searchForm').addEventListener('submit', function(e) {
            e.preventDefault();
            const query = document.getElementById('searchInput').value.trim();
            if (query) {
                window.location.href = '/videoteka/search?s=' + encodeURIComponent(query);
            }
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    </script>
</body>
</html>`;
}
function generateWatchHTML(netuUrl) {
  return `
<!DOCTYPE html>
<html lang="hr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Gledaj Film</title>
    <style>
        * { box-sizing: border-box; }
        
        body {
            margin: 0;
            padding: 20px;
            font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            background-color: #0f172a; /* Slate-900 */
            color: #f1f5f9;
            display: flex;
            justify-content: center;
            align-items: flex-start;
            min-height: 100vh;
        }

        .container {
            width: 100%;
            max-width: 900px;
            margin: 0 auto;
        }

        .controls {
            display: flex;
            gap: 15px;
            margin-bottom: 20px;
        }

        .back-link, .refresh-btn {
            padding: 12px 24px;
            background-color: #1e293b; /* Slate-800 */
            color: white;
            text-decoration: none;
            border-radius: 8px;
            border: 2px solid transparent;
            cursor: pointer;
            font-size: 16px;
            font-weight: bold;
            flex: 1;
            text-align: center;
            transition: all 0.2s ease;
            outline: none;
        }

        .back-link:focus, .refresh-btn:focus {
            background-color: #3b82f6; 
            border-color: white;
            transform: scale(1.05);
            box-shadow: 0 0 20px rgba(59, 130, 246, 0.5);
        }

        .player-container {
            position: relative;
            width: 100%;
            padding-bottom: 56.25%; 
            background: #000;
            border-radius: 12px;
            overflow: hidden;
            box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            border: 1px solid #334155;
        }

        .player-container iframe {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            border: none;
        }

        @media (max-width: 600px) {
            body { padding: 10px; }
            .controls { gap: 8px; }
            .back-link, .refresh-btn {
                padding: 10px 5px;
                font-size: 14px;
            }
        }
        
        @media (orientation: landscape) and (max-height: 500px) {
            .container { max-width: 100%; }
            .controls { margin-bottom: 10px; }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="controls">
            <a href="/balkanteka" class="back-link" id="defaultFocus">\u2190 Nazad</a>
            <button class="refresh-btn" onclick="location.reload()">\u{1F504} Osvje\u017Ei</button>
        </div>
        
        <div class="player-container">
            <iframe 
                src="/player?url=${netuUrl.replace(/"/g, '"')}" 
                allowfullscreen 
                tabindex="0">
            </iframe>
        </div>
    </div>

    <script>
        // Auto-focus the back button so the remote is ready immediately
        window.onload = function() {
            document.getElementById('defaultFocus').focus();
        };
    </script>
</body>
</html>`;
}
async function scrapeFilmoviplex(query = "", page = 1) {
   const targetUrl = `${BASE_URL}/${page > 1 ? `page/${page}/` : ""}?s=${encodeURIComponent(query)}&all=all&orderby=all`;
  const resp = await fetch(targetUrl, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      "Referer": b64d("aHR0cHM6Ly93d3cuZ29vZ2xlLmNvbS8=")
    }
  });
  const html = await resp.text();
  const results = [];
  const articleRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = articleRegex.exec(html)) !== null) {
    const li = m[1];
    const linkMatch = li.match(/<a[^>]*title=["']([^"']*)["'][^>]*href=["']([^"']*)["']/i);
    const imgMatch = li.match(/<img[^>]*src=["']([^"']*)["']/i);
    const ratingMatch = li.match(/video-label-imdb[^>]*>\s*([0-9.]+)/i);
    if (linkMatch) {
      let imgUrl = imgMatch ? imgMatch[1] : "";
      if (imgUrl) {
        imgUrl = `/image-proxy?url=${encodeURIComponent(imgUrl)}`;
      }
      const yearMatch = linkMatch[1].match(/\((\d{4})\)/);
      const year = yearMatch ? yearMatch[1] : "";
      results.push({
        href: linkMatch[2],
        img: imgUrl,
        titleHtml: linkMatch[1].replace(/\(\d{4}\)/, "").trim(),
        year,
        rating: ratingMatch ? ratingMatch[1] : "",
        source: "filmoviplex"
      });
    }
  }
  return results;
}
async function scrapeGledajDomace(query = "", page = 1) {
  const url2 = page === 1 ? `${BASE_URL_GLEDAJ}/?s=${encodeURIComponent(query)}` : `${BASE_URL_GLEDAJ}/page/${page}/?s=${encodeURIComponent(query)}`;
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Referer": `${BASE_URL_GLEDAJ}/`
  };
  try {
    const htmlBuf = await httpsGet(url2, headers);
    const html = htmlBuf.toString("utf8");
    const dom = JSDOM(html);
    const doc = dom.window.document;
    const items = [];
    let articles = doc.querySelectorAll("article.mv");
    if (articles.length === 0) {
      articles = doc.querySelectorAll("article");
    }
    if (articles.length === 0) {
      articles = doc.querySelectorAll(".movie-item, .post-item, .film-item, .result-item");
    }
    for (const article of articles) {
      const linkEl = article.querySelector("a.lnk-blk") || article.querySelector("a[href]");
      const imgEl = article.querySelector("img");
      const titleEl = article.querySelector("h2.title") || article.querySelector("h2") || article.querySelector("h3");
      const yearEl = article.querySelector(".op7");
      const typeEl = article.querySelector(".tp");
      if (!linkEl || !titleEl) continue;
      const href = linkEl.getAttribute("href");
      const title = titleEl.textContent.trim();
      const year = yearEl ? yearEl.textContent.trim() : "";
      const type = typeEl ? typeEl.textContent.trim() : "Film";
      let imgUrl = "";
      if (imgEl) {
        imgUrl = imgEl.src || imgEl.getAttribute("src") || "";
        if (imgUrl && !imgUrl.startsWith("http")) {
          try { imgUrl = new URL(imgUrl, `${BASE_URL_GLEDAJ}/`).href; } catch {}
        }
      }
      if (imgUrl) {
        imgUrl = `/image-proxy?url=${encodeURIComponent(imgUrl)}`;
      }
      items.push({
        href,
        img: imgUrl,
        titleHtml: title,
        year,
        type,
        source: "gledajdomace"
      });
    }
    const nextPagePath = `/page/${page + 1}/`;
    const links = doc.querySelectorAll("a");
    let hasNextPage = false;
    for (const link of links) {
      try {
        if (link.href && link.href.includes(nextPagePath)) {
          hasNextPage = true;
          break;
        }
      } catch (e) {
        continue;
      }
    }
    return { items, hasNextPage };
  } catch (error) {
    console.error(`Error scraping gledajdomace:`, error.message);
    return { items: [], hasNextPage: false };
  }
}
function buildWatchErrorMarkup(message) {
  return `<!DOCTYPE html>
<html lang="hr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Gledaj Film</title>
    <style>
        body { margin: 0; background-color: #0f172a; color: #f1f5f9; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; }
        .wrap { width: 100%; max-width: 900px; padding: 20px; box-sizing: border-box; }
        .controls { display: flex; gap: 15px; margin-bottom: 20px; }
        .back-link, .refresh-btn { padding: 12px 24px; background-color: #1e293b; color: white; text-decoration: none; border-radius: 8px; border: 2px solid transparent; cursor: pointer; font-size: 16px; font-weight: bold; flex: 1; text-align: center; transition: all 0.2s ease; outline: none; font-family: inherit; }
        .back-link:focus, .refresh-btn:focus { background-color: #3b82f6; border-color: white; transform: scale(1.05); box-shadow: 0 0 20px rgba(59, 130, 246, 0.5); }
        p { color: #f87171; font-size: 1.1rem; text-align: center; }
    </style>
</head>
<body>
    <div class="wrap">
        <div class="controls">
            <a href="/balkanteka" class="back-link" id="bt-back" tabindex="0">\u2190 Nazad</a>
            <button class="refresh-btn" onclick="location.reload()" tabindex="0">\u{1F504} Osvje\u017Ei</button>
        </div>
        <p>${escapeHtml(message || "Failed to resolve media")}</p>
    </div>
    <script>window.addEventListener('load', () => { const b = document.getElementById('bt-back'); if (b) b.focus(); });</script>
</body>
</html>`;
}
function generateIframePlayerMarkup(iframeUrl, season = "", episode = "") {
  return `<!DOCTYPE html>
<html lang="hr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Gledaj Film</title>
    <style>
        body, html { background-color: #0f172a; color: #f1f5f9; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; height: auto; min-height: 100vh; overflow-y: auto; }
        .page { width: 100%; max-width: 900px; margin: 0 auto; padding: 20px; box-sizing: border-box; }
        .controls { display: flex; gap: 15px; margin-bottom: 20px; }
        .back-link, .refresh-btn { padding: 12px 24px; background-color: #1e293b; color: white; text-decoration: none; border-radius: 8px; border: 2px solid transparent; cursor: pointer; font-size: 16px; font-weight: bold; flex: 1; text-align: center; transition: all 0.2s ease; outline: none; font-family: inherit; }
        .back-link:focus, .refresh-btn:focus { background-color: #3b82f6; border-color: white; transform: scale(1.05); box-shadow: 0 0 20px rgba(59, 130, 246, 0.5); }
        .player-frame { position: relative; width: 100%; height: min(62vh, 620px); background: #000; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5); border: 1px solid #334155; }
        @media (max-width: 600px) { .page { padding: 10px; } .controls { gap: 8px; } .back-link, .refresh-btn { padding: 10px 5px; font-size: 14px; } .player-frame { height: 56.25vw; } }
    </style>
</head>
<body>
    <div class="page">
        <div class="controls">
            <a href="javascript:history.back()" class="back-link" id="vt-back" tabindex="0">\u2190 Nazad</a>
            <button class="refresh-btn" onclick="location.reload()" tabindex="0">\u{1F504} Osvje\u017Ei</button>
        </div>
        <div class="player-frame">
            <iframe src="${escapeHtml(iframeUrl)}" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture" style="width:100%;height:100%;border:0;"></iframe>
        </div>
    </div>
    <script>window.addEventListener('load', () => { const b = document.getElementById('vt-back'); if (b) b.focus(); });</script>
</body>
</html>`;
}
async function findIframeInPage(url2) {
  try {
    const buf = await httpsGet(url2, { "User-Agent": ABYSS_UA });
    const text = buf.toString("utf8");
    const urls = collectIframeUrls(text, url2);
    return urls.find((u) => isAbyssUrl(u)) || urls[0] || null;
  } catch (e) {
    return null;
  }
}
function findStaticFile(name) {
  const direct = path.join(__dirname, name);
  if (fs.existsSync(direct)) return direct;
  return path.join(__dirname, "public", name);
}
var wwwDir = fs.existsSync(path.join(__dirname, "www")) ? path.join(__dirname, "www") : path.join(__dirname, "public", "www");
function serveFile(res, filePath) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500);
      res.end("Server Error");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = {
      ".html": "text/html",
      ".js": "application/javascript",
      ".css": "text/css",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".svg": "image/svg+xml",
      ".ico": "image/x-icon"
    }[ext] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": mime,
      "Cache-Control": "no-cache"
    });
    res.end(content);
  });
}
var server = http.createServer(async (req, res) => {
  try {
    const protocol = req.headers["x-forwarded-proto"] || (req.socket.encrypted ? "https" : "http");
    const host = req.headers.host;
    const urlObj = new URL(req.url, `${protocol}://${host}`);
    applyCorsHeaders(res);
    if (req.method === "OPTIONS") {
      applyCorsHeaders(res);
      res.statusCode = 200;
      res.end();
      return;
    }
    if (urlObj.pathname === "/hls_proxy") {
      await handleHlsProxy(req, res, urlObj);
      return;
    }
    if (urlObj.pathname === "/video_proxy" || urlObj.pathname === "/mp4_proxy") {
      await handleVideoProxy(req, res, urlObj);
      return;
    }
    if (urlObj.pathname === "/sub") {
      await handleAbyssSubtitleProxy(req, res, urlObj);
      return;
    }
    if (urlObj.pathname === "/player") {
      if (req.method === "GET") {
        await handlePlayerGet(req, res, urlObj);
        return;
      }
    }
    if (urlObj.pathname === "/player/solve") {
      if (req.method === "POST") {
        await handlePlayerSolvePost(req, res);
        return;
      }
    }
    if (req.method !== "GET") {
      res.statusCode = 405;
      res.setHeader("allow", "GET");
      res.end("Method Not Allowed");
      return;
    }
    if (urlObj.pathname === "/watch") {
      await handleWatchOnlinesaprevodom(req, res, urlObj);
      return;
    }
    if (urlObj.pathname === "/filmoviplex") {
      await handleSearch(req, res, urlObj);
      return;
    }
    if (urlObj.pathname === "/filmoviplex/watch") {
      await handleWatch(req, res, urlObj);
      return;
    }
    if (urlObj.pathname === "/gledajonline") {
      await handleSearchGledaj(req, res, urlObj);
      return;
    }
    if (urlObj.pathname === "/gledajonline/watch") {
      await handleWatchGledaj(req, res, urlObj);
      return;
    }
    if (urlObj.pathname === "/jwplayer.js") {
      const filePath2 = findStaticFile("jwplayer.js");
      fs.readFile(filePath2, (err, data) => {
        if (err) {
          res.statusCode = err.code === "ENOENT" ? 404 : 500;
          res.setHeader("content-type", "text/plain; charset=utf-8");
          res.end(err.code === "ENOENT" ? "jwplayer.js not found" : `Error reading jwplayer.js: ${err.message}`);
          return;
        }
        res.statusCode = 200;
        res.setHeader("content-type", "application/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
        res.setHeader("Surrogate-Control", "no-store");
        res.end(data);
      });
      return;
    }
    if (urlObj.pathname === "/favicon.ico") {
      const filePath2 = findStaticFile("favicon.ico");
      fs.readFile(filePath2, (err, data) => {
        if (err) {
          res.statusCode = err.code === "ENOENT" ? 404 : 500;
          res.setHeader("content-type", "text/plain; charset=utf-8");
          res.end(err.code === "ENOENT" ? "favicon.ico not found" : `Error reading favicon.ico: ${err.message}`);
          return;
        }
        res.statusCode = 200;
        res.setHeader("content-type", "image/x-icon; charset=utf-8");
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
        res.setHeader("Surrogate-Control", "no-store");
        res.end(data);
      });
      return;
    }
    if (urlObj.pathname === "/netflix.css") {
      const filePath2 = findStaticFile("netflix.css");
      fs.readFile(filePath2, (err, data) => {
        if (err) {
          res.statusCode = err.code === "ENOENT" ? 404 : 500;
          res.setHeader("content-type", "text/css; charset=utf-8");
          res.end(err.code === "ENOENT" ? "netflix.css not found" : `Error reading netflix.css: ${err.message}`);
          return;
        }
        res.statusCode = 200;
        res.setHeader("content-type", "text/css; charset=utf-8");
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
        res.setHeader("Surrogate-Control", "no-store");
        res.end(data);
      });
      return;
    }
    if (urlObj.pathname === "/test") {
      const testMovies = [
        { title: "Test Movie 1 (2024)", imageUrl: "/image-proxy?url=https%3A%2F%2Fexample.com%2Ftest1.jpg", link: "https://example.com/movie1" },
        { title: "Test Movie 2 (2023)", imageUrl: "/image-proxy?url=https%3A%2F%2Fexample.com%2Ftest2.jpg", link: "https://example.com/movie2" },
        { title: "Test Series S1 (2022)", imageUrl: "/image-proxy?url=https%3A%2F%2Fexample.com%2Ftest3.jpg", link: "https://example.com/series1" }
      ];
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(generateHTML({ movies: testMovies, totalPages: 1 }, "test", 1));
      return;
    }
    if (urlObj.pathname === "/image-proxy") {
      await handleImageProxy(req, res, urlObj);
      return;
    }
    if (urlObj.pathname === "/balkanteka" || urlObj.pathname === "/balkanteka/search") {
      const searchQuery = urlObj.searchParams.get("s") || "";
      const page = parseInt(urlObj.searchParams.get("page") || "1");
      try {
        const movies = await scrapeMovies(searchQuery, page);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(generateHTML(movies, searchQuery, page));
      } catch (error) {
        console.error("Scraping error:", error);
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(`Error scraping movies: ${error.message}`);
      }
      return;
    }
    if (urlObj.pathname === "/balkanteka/watch") {
      const movieUrl = urlObj.searchParams.get("url");
      if (!movieUrl) {
        res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Missing URL parameter");
        return;
      }
      try {
        let htmlResponse = "";
        if (isAbyssUrl(movieUrl)) {
          const resolved = await resolveAbyssEmbed(req, movieUrl, movieUrl, "", "", { chrome: true });
          htmlResponse = resolved.playerEmbed || buildWatchErrorMarkup(resolved.errorMessage || "Failed to resolve media");
        } else {
          const netuUrl = await extractNetuUrl(movieUrl);
          if (netuUrl) {
            htmlResponse = generateWatchHTML(netuUrl);
          } else {
            const iframeUrl = await findIframeInPage(movieUrl);
            if (iframeUrl && isAbyssUrl(iframeUrl)) {
              const resolved = await resolveAbyssEmbed(req, iframeUrl, movieUrl, "", "", { chrome: true });
              htmlResponse = resolved.playerEmbed || buildWatchErrorMarkup(resolved.errorMessage || "Failed to resolve media");
            } else if (iframeUrl) {
              const byse = new Byse();
              const hlsStreamUrl = await byse.getMediaUrl(iframeUrl, movieUrl);
              if (hlsStreamUrl) {
                const originHeader = byse.lastTargetRef ? new URL(byse.lastTargetRef).origin : new URL(iframeUrl).origin;
                const headerBundle = [
                  `Referer=${byse.lastTargetRef || iframeUrl}`,
                  `Origin=${originHeader}`,
                  `User-Agent=${byse.userAgent}`
                ];
                const parent = new URL(movieUrl).hostname || "";
                const parentHost = parent.startsWith("www.") ? parent.slice(4) : parent;
                headerBundle.push(`X-Embed-Origin=${parentHost}`);
                headerBundle.push(`X-Embed-Referer=${movieUrl}`);
                headerBundle.push(`X-Embed-Parent=${iframeUrl}`);
                const headerBundleStr = headerBundle.join("|");
                const origin = getServerOrigin(req);
                const proxyUrl = `${origin.endsWith("/") ? origin : origin + "/"}hls_proxy`;
                const encodedHeaders = headerBundle ? Buffer.from(headerBundleStr, "utf8").toString("base64") : "";
                let hlsUrl = `${proxyUrl}?url=${encodeURIComponent(hlsStreamUrl)}`;
                if (encodedHeaders) {
                  hlsUrl += `&data=${encodeURIComponent(encodedHeaders)}`;
                }
                htmlResponse = buildHlsPlayerMarkup(hlsUrl, movieUrl, "", "", { chrome: true });
              } else {
                htmlResponse = buildWatchErrorMarkup("Failed to resolve media");
              }
            } else {
              htmlResponse = buildWatchErrorMarkup("Embed iframe not found.");
            }
          }
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(htmlResponse);
      } catch (error) {
        console.error("Error extracting video:", error);
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(`Error extracting video: ${error.message}`);
      }
      return;
    }
    if (urlObj.pathname === "/balkanteka/api/search") {
      const searchQuery = urlObj.searchParams.get("s") || "";
      const page = parseInt(urlObj.searchParams.get("page") || "1");
      try {
        const movies = await scrapeMovies(searchQuery, page);
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(movies));
      } catch (error) {
        console.error("Scraping error:", error);
        res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "Error scraping movies", details: error.message }));
      }
      return;
    }
    if (urlObj.pathname === "/videoteka" || urlObj.pathname === "/videoteka/search") {
      const searchQuery = urlObj.searchParams.get("s") || "";
      const page = parseInt(urlObj.searchParams.get("page") || "1");
      try {
        const movies = await scrapeVideoteka(searchQuery, page);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(generateVideotekaHTML(movies, searchQuery, page));
      } catch (error) {
        console.error("Videoteka scraping error:", error);
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(`Error scraping videoteka: ${error.message}`);
      }
      return;
    }
    if (urlObj.pathname === "/videoteka/watch") {
      const movieUrl = urlObj.searchParams.get("url");
      const seasonParam = urlObj.searchParams.get("season") || "";
      const episodeParam = urlObj.searchParams.get("episode") || "";
      if (!movieUrl) {
        res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Missing URL parameter");
        return;
      }
      try {
        const pageHtml = await fetchHtml(movieUrl);
        const seasons = parseVideotekaSeasons(pageHtml || "");
        const isSeries = seasons && Object.keys(seasons).length > 0;
        if (isSeries && (!seasonParam || !episodeParam)) {
          const seasonNumbers = Object.keys(seasons).map(Number).sort((a, b) => a - b);
          const selectedSeason = seasonParam ? parseInt(seasonParam, 10) : (seasonNumbers[0] || 1);
          const selectedEpisode = episodeParam ? parseInt(episodeParam, 10) : 1;
          let seasonHtml = pageHtml || "";
          if (seasonParam && parseInt(seasonParam, 10) !== seasonNumbers[0]) {
            const postIdMatch = pageHtml.match(/postid-(\d+)/);
            const nonceMatch = pageHtml.match(/"nonce":"([^"]+)"/);
            const postId = postIdMatch ? postIdMatch[1] : "";
            const nonce = nonceMatch ? nonceMatch[1] : "";
            if (postId && nonce) {
              //console.log(`[VT AJAX] Fetching season ${seasonParam}, postId=${postId}, nonce=${nonce}`);
              try {
                const ajaxBuf = await httpsGet(b64d("aHR0cHM6Ly92aWRlb3Rla2EuaW5mby93cC1hZG1pbi9hZG1pbi1hamF4LnBocA=="), {
                  "User-Agent": UA,
                  "Content-Type": "application/x-www-form-urlencoded",
                  "X-WP-Nonce": nonce,
                  "Referer": movieUrl
                }, "POST", `action=action_select_season&season=${seasonParam}&post=${postId}&_wpnonce=${nonce}`);
                if (ajaxBuf) {
                  const ajaxHtml = ajaxBuf.toString("utf8");
                  //console.log(`[VT AJAX] Got ${ajaxHtml.length} bytes, has 2x1: ${ajaxHtml.includes('2x1')}, has num-epi: ${(ajaxHtml.match(/num-epi/g) || []).length}`);
                  const ajaxSeasons = parseVideotekaSeasons(ajaxHtml || "");
                  //console.log(`[VT AJAX] Parsed seasons:`, Object.keys(ajaxSeasons || {}));
                  if (ajaxSeasons && ajaxSeasons[selectedSeason]) {
                    seasons[selectedSeason] = ajaxSeasons[selectedSeason];
                    seasonHtml = ajaxHtml;
                    //console.log(`[VT AJAX] Set season ${selectedSeason} with ${Object.keys(ajaxSeasons[selectedSeason] || {}).length} episodes`);
                  } else {
                    //console.log(`[VT AJAX] Season ${selectedSeason} not found in parsed seasons`);
                  }
                } else {
                  //console.log(`[VT AJAX] ajaxBuf is empty`);
                }
              } catch (err) {
                console.error("Failed to fetch season via AJAX:", err.message);
              }
            }
          }
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(generateVideotekaSeriesWatchPage({
            upstreamUrl: movieUrl,
            seasons,
            selectedSeason,
            selectedEpisode,
            movieDetails: extractMovieDetails(pageHtml || "", movieUrl)
          }));
          return;
        }
        let targetUrl = movieUrl;
        let episodeHtml = pageHtml || "";
        const movieDetails = await extractMovieDetails(pageHtml || episodeHtml || "", targetUrl);
        if (seasonParam && episodeParam) {
          const epLink = findVideotekaEpisodeLink(pageHtml, seasonParam, episodeParam);
          if (!epLink) {
            // Episode link not found on main page (e.g., season 2 loaded via AJAX).
            // Fetch season-specific page via AJAX to find the episode link.
            const postIdMatch = pageHtml.match(/postid-(\d+)/);
            const nonceMatch = pageHtml.match(/"nonce":"([^"]+)"/);
            const postId = postIdMatch ? postIdMatch[1] : "";
            const nonce = nonceMatch ? nonceMatch[1] : "";
            if (postId && nonce) {
              try {
                const ajaxBuf = await httpsGet(b64d("aHR0cHM6Ly92aWRlb3Rla2EuaW5mby93cC1hZG1pbi9hZG1pbi1hamF4LnBocA=="), {
                  "User-Agent": UA,
                  "Content-Type": "application/x-www-form-urlencoded",
                  "X-WP-Nonce": nonce,
                  "Referer": movieUrl
                }, "POST", `action=action_select_season&season=${seasonParam}&post=${postId}&_wpnonce=${nonce}`);
                if (ajaxBuf) {
                  const ajaxHtml = ajaxBuf.toString("utf8");
                  const epLink2 = findVideotekaEpisodeLink(ajaxHtml, seasonParam, episodeParam);
                  if (epLink2) {
                    targetUrl = epLink2;
                    episodeHtml = await fetchHtml(epLink2) || "";
                  }
                }
              } catch (err) {
                console.error("Failed to fetch season via AJAX:", err.message);
              }
            }
          } else {
            targetUrl = epLink;
            episodeHtml = await fetchHtml(epLink) || "";
          }
        }
        // Make sure the selected season has its episode list (non-first seasons are only available via AJAX)
        if (isSeries && seasonParam) {
          const selN = parseInt(seasonParam, 10);
          if (!seasons[selN] || Object.keys(seasons[selN]).length === 0) {
            const eps = await fetchVideotekaSeasonEpisodes(pageHtml, movieUrl, selN);
            if (eps) seasons[selN] = eps;
          }
        }
        // Always render series watch page with details; if season+episode specified, show player inline
        if ((seasonParam && episodeParam) || !isSeries) {
          // Try to resolve media URL for this episode / movie
          const iframeUrls = collectIframeUrls(episodeHtml || "", targetUrl);
          const n1mwqUrls = iframeUrls.filter((u) => isN1mwqUrl(u) || isVideotekaWrapperUrl(u));
          const ordered = [
            ...n1mwqUrls.filter((u) => isVideotekaWrapperUrl(u)),
            ...n1mwqUrls.filter((u) => isByseResolvableUrl(u) && !isVideotekaWrapperUrl(u))
          ];
          const realUrls = [];
          let hlsUrl = null;
          for (const candidate of ordered) {
            const realUrl = await unwrapGledajIframeUrl(candidate, targetUrl);
            if (realUrl && !realUrls.includes(realUrl)) realUrls.push(realUrl);
            if (!isByseResolvableUrl(realUrl)) continue;
            const byse = new Byse();
            const hlsStreamUrl = await byse.getMediaUrl(realUrl, targetUrl);
            if (!hlsStreamUrl) continue;
            const originHeader = byse.lastTargetRef ? new URL(byse.lastTargetRef).origin : new URL(realUrl).origin;
            const headerBundle = [
              `Referer=${byse.lastTargetRef || realUrl}`,
              `Origin=${originHeader}`,
              `User-Agent=${byse.userAgent}`
            ];
            if (targetUrl) {
              const parent = new URL(targetUrl).hostname || "";
              const parentHost = parent.startsWith("www.") ? parent.slice(4) : parent;
              headerBundle.push(`X-Embed-Origin=${parentHost}`);
              headerBundle.push(`X-Embed-Referer=${targetUrl}`);
            }
            headerBundle.push(`X-Embed-Parent=${realUrl}`);
            const headerBundleStr = headerBundle.join("|");
            const origin = getServerOrigin(req);
            const proxyUrl = `${origin.endsWith("/") ? origin : origin + "/"}hls_proxy`;
            const encodedHeaders = Buffer.from(headerBundleStr, "utf8").toString("base64");
            hlsUrl = `${proxyUrl}?url=${encodeURIComponent(hlsStreamUrl)}`;
            if (encodedHeaders) {
              hlsUrl += `&data=${encodeURIComponent(encodedHeaders)}`;
            }
            break;
          }
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          const playerEmbedHtml = hlsUrl ? buildHlsPlayerMarkup(hlsUrl, targetUrl, seasonParam, episodeParam, { chrome: true, movieDetails }) : null;
          const failMessage = hlsUrl ? null : "Video iframe not found or could not be resolved.";
          if (!isSeries) {
            res.end(renderWatchPage({
              upstreamUrl: movieUrl,
              isSeries: false,
              iframeUrl: null,
              playerEmbed: playerEmbedHtml,
              message: failMessage,
              movieDetails: extractMovieDetails(pageHtml || "", movieUrl)
            }));
            return;
          }
          res.end(generateVideotekaSeriesWatchPage({
            upstreamUrl: movieUrl,
            seasons,
            selectedSeason: parseInt(seasonParam, 10),
            selectedEpisode: parseInt(episodeParam, 10),
            movieDetails: extractMovieDetails(pageHtml || "", movieUrl),
            playerEmbed: playerEmbedHtml,
            message: failMessage
          }));
          return;
        }
      } catch (error) {
        console.error("Error extracting videoteka video:", error);
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(`Error extracting video: ${error.message}`);
      }
      return;
    }
    let safePath = urlObj.pathname.replace(/^\/+/, "");
    let filePath = path.join(wwwDir, safePath || "index.html");
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(wwwDir, "index.html");
    }
    serveFile(res, filePath);
  } catch (err) {
    res.statusCode = 500;
    res.end(`Error: ${err.message}`);
  }
});
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running:`);
  console.log(`- Local: http://localhost:${PORT}`);
});
