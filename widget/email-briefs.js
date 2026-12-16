// Email Briefs — Scriptable widget
// Shows Donna's latest Gmail inbox summary from:
// the private Email-Widget-Data repo (briefs.json)
// This is a snapshot. It does not update itself until that file is republished.
// Each refresh replaces whatever was shown before (one morning brief,
// nightly brief, or update — never stacked together).
//
// The top line is the brief title and time (for example
// "Morning brief · Mon 7:00 AM"). Section headings in the
// feed, including per-account labels, are not shown; only
// bullets are listed. Filler lines such as "Nothing new
// overnight" are omitted when other sections have real items.
//
// Sizes: small, medium, large, and extraLargePortrait (and
// systemExtraLargePortrait) show the latest brief. extraLarge (and
// systemExtraLarge) uses a wider layout with a higher bullet limit.
// Unrecognized families fall back to large.
//
// Taps: the title row opens Spark (readdle-spark://). The body, and
// the rest of the widget, opens Scriptable and runs this script,
// which shows the entire brief uncut in a scrollable view. Small
// widgets allow only one tap target, so the whole small widget
// opens the full brief. Body text size adapts: a short brief gets
// larger text that fills the widget; a packed brief keeps the original
// compact layout (up to 6 bullets on medium, each up to 2 lines,
// shrinking to fit).
//
// Email links: a bullet in briefs.json may be a string, or an object
// {"text": "...", "links": [{"label": "...", "url": "readdle-spark://bl=..."}]}.
// In the full-brief view, tapping a card with one link opens that email
// in Spark; a card with several links shows an in-page picker first
// (drawn in the page itself, so it reopens every time after Cancel or a
// tap outside it). The widget
// itself and the card layout look exactly the same either way.

// Leave MY_TOKEN blank. The GitHub token is stored in the Scriptable
// Keychain (emailBriefsToken) the first time the script runs in the app.
const MY_TOKEN = ""

const OWNER = "ericvaknin"
const REPO = "Email-Widget-Data"
const FEED_FILE = "briefs.json"
const FEED_URL = "https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/" + FEED_FILE
const CACHE_NAME = "email-briefs-cache.json"
const TOKEN_KEY = "emailBriefsToken"
const SPARK_URL = "readdle-spark://"  // tapping the title opens Spark

const COLORS = {
  bg: new Color("#0E0E10"),
  title: Color.white(),
  meta: new Color("#8E8E93"),
  heading: Color.white(),
  body: new Color("#EBEBF5"),
  error: new Color("#FF9F0A")
}

async function getToken() {
  const own = MY_TOKEN.replace(/\s+/g, "")
  if (own && own !== "PASTE_TOKEN_HERE") return own
  let saved = null
  try { if (Keychain.contains(TOKEN_KEY)) saved = Keychain.get(TOKEN_KEY) } catch (e) {}
  if (saved) return saved
  if (!config.runsInApp) return null
  const a = new Alert()
  a.title = "GitHub token"
  a.message = "Copy your Email-Widget-Data token first (from Notes), then tap Use Copied Token. It is saved on this phone only."
  a.addAction("Use Copied Token")
  a.addCancelAction("Cancel")
  if ((await a.presentAlert()) === -1) return null
  const t = String(Pasteboard.pasteString() || "").replace(/\s+/g, "")
  if (!t || t.length < 20) {
    await showMsg("No token found", "Your clipboard doesn't have the token. Copy it from Notes and run again.")
    return null
  }
  try { Keychain.set(TOKEN_KEY, t) } catch (e) { await showMsg("Could not save token", String(e)) }
  return t
}

async function showMsg(title, msg) {
  if (!config.runsInApp) return
  const b = new Alert()
  b.title = title
  b.message = msg
  b.addAction("OK")
  await b.presentAlert()
}

function isValidFeed(json) {
  return !!(json && Array.isArray(json.briefs))
}

async function loadBriefs() {
  const fm = FileManager.local()
  const cachePath = fm.joinPath(fm.documentsDirectory(), CACHE_NAME)
  let data = null
  let fromCache = false
  try {
    const token = await getToken()
    if (!token) throw new Error("No token")
    const req = new Request(FEED_URL + "?t=" + Date.now())
    req.headers = { "Authorization": "Bearer " + token, "Accept": "application/vnd.github.raw+json" }
    req.timeoutInterval = 8
    const raw = await req.loadString()
    const code = req.response ? req.response.statusCode : 0
    if (code === 401 || code === 403 || code === 404) {
      try { Keychain.remove(TOKEN_KEY) } catch (e) {}
      throw new Error("GitHub said " + code + ". The token was rejected or can't see Email-Widget-Data. Run again and paste the token.")
    }
    const json = JSON.parse(raw)
    if (!isValidFeed(json)) {
      throw new Error("Bad data (status " + code + ")")
    }
    data = json
    fm.writeString(cachePath, JSON.stringify(json))
  } catch (e) {
    const cached = fm.fileExists(cachePath)
    // When a saved copy exists, the full-brief view notes it instead
    // of interrupting with an alert.
    if (!cached) await showMsg("Couldn't load fresh data", String(e && e.message ? e.message : e))
    if (fm.fileExists(cachePath)) {
      try {
        data = JSON.parse(fm.readString(cachePath))
        fromCache = true
      } catch (e2) {
        data = null
      }
    }
  }
  return { data, fromCache }
}

function isWideFamily(family) {
  return family === "extraLarge" || family === "systemExtraLarge"
}

function isTallFamily(family) {
  return family === "extraLargePortrait" || family === "systemExtraLargePortrait"
}

function isSingleTapFamily(family) {
  // Small (and the lock-screen accessory sizes) allow only one tap
  // target for the whole widget, so they open the full brief.
  return family === "small" || String(family || "").indexOf("accessory") === 0
}

function fullBriefURL() {
  // Opens Scriptable and runs this same script, whatever it is named.
  // Running it in the app shows the entire brief.
  let name = "Email Briefs"
  try { if (Script.name()) name = Script.name() } catch (e) {}
  return "scriptable:///run/" + encodeURIComponent(name)
}

function bulletLimit(family) {
  if (family === "small") return 3
  if (family === "medium") return 6
  if (family === "large") return 10
  if (isWideFamily(family)) return 12
  if (isTallFamily(family)) return 16
  return 10
}

function bulletLineLimit(family) {
  if (family === "small") return 2
  if (family === "medium") return 2
  return 3
}

function parseBriefTime(value, now) {
  const m = String(value || "").trim().match(/^(?:(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+)?(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!m) return null
  const weekdays = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
  let hour = parseInt(m[2], 10) % 12
  if (String(m[4]).toUpperCase() === "PM") hour += 12
  const minute = parseInt(m[3], 10)
  const candidate = new Date(now.getTime())
  candidate.setHours(hour, minute, 0, 0)
  if (m[1]) {
    const target = weekdays.indexOf(m[1].slice(0, 3).toLowerCase())
    let guard = 0
    while (candidate.getDay() !== target && guard < 8) {
      candidate.setDate(candidate.getDate() - 1)
      guard++
    }
    if (candidate.getDay() !== target) return null
    if (candidate > now) candidate.setDate(candidate.getDate() - 7)
  } else if (candidate > now) {
    candidate.setDate(candidate.getDate() - 1)
  }
  return candidate
}

function pickLatestBrief(data) {
  const list = data && Array.isArray(data.briefs) ? data.briefs : []
  if (list.length === 0) return null
  if (list.length === 1) return list[0]
  const now = new Date()
  let best = list[0]
  let bestTime = parseBriefTime(best && best.time, now)
  for (let i = 1; i < list.length; i++) {
    const t = parseBriefTime(list[i] && list[i].time, now)
    if (t && (!bestTime || t > bestTime)) {
      best = list[i]
      bestTime = t
    }
  }
  return best
}

function isFillerBullet(text) {
  const t = String(text || "").trim().toLowerCase().replace(/[.…]+$/, "")
  return (
    t === "nothing new" ||
    t === "nothing new overnight" ||
    t === "nothing to report" ||
    t === "no new mail" ||
    t === "no new email" ||
    t === "no new emails" ||
    t === "no new messages" ||
    t === "no new mail overnight" ||
    t === "no new emails overnight" ||
    t === "no new messages overnight"
  )
}

function bulletText(item) {
  if (item && typeof item === "object") return String(item.text || "")
  return String(item == null ? "" : item)
}

function bulletLinks(item) {
  // Only well-formed Spark email links are kept.
  if (!item || typeof item !== "object" || !Array.isArray(item.links)) return []
  const out = []
  for (const link of item.links) {
    if (!link || typeof link !== "object") continue
    const url = String(link.url || "").trim()
    if (url.indexOf("readdle-spark://bl=") !== 0) continue
    const label = String(link.label || "").trim()
    out.push({ label: label || "Email " + (out.length + 1), url })
  }
  return out
}

function collectBullets(brief) {
  // Headings (including per-account labels) are ignored. Filler
  // bullets such as "Nothing new overnight" are dropped when any
  // section has a real item, so older feeds still render compactly.
  const sections = Array.isArray(brief && brief.sections) ? brief.sections : []
  const real = []
  const filler = []
  for (const section of sections) {
    const bullets = section && Array.isArray(section.bullets) ? section.bullets : []
    for (const item of bullets) {
      const text = bulletText(item)
      if (!text.trim()) continue
      if (isFillerBullet(text)) filler.push(text)
      else real.push(text)
    }
  }
  return real.length ? real : filler
}

function briefTitleLine(brief) {
  return (brief.title || "Brief") + (brief.time ? " · " + brief.time : "")
}

function addPlaceholder(parent, message, family) {
  const msg = parent.addText(message)
  msg.font = Font.systemFont(family === "small" ? 11 : 12)
  msg.textColor = COLORS.error
  msg.lineLimit = 3
  msg.minimumScaleFactor = 0.8
}

// Approximate widget size in points for this phone, used only to
// estimate how big the body text can be. Text still shrinks to fit
// (minimumScaleFactor), so an estimate that is a bit off is safe.
function widgetSize(family) {
  let sw = 393, sh = 852
  try { const d = Device.screenSize(); sw = Math.min(d.width, d.height); sh = Math.max(d.width, d.height) } catch (e) {}
  const k = sw / 393
  const w = Math.round(338 * k)
  if (family === "small") return { w: Math.round(158 * k), h: Math.round(158 * k) }
  if (family === "medium") return { w, h: Math.round(158 * k) }
  if (family === "large") return { w, h: Math.round(354 * k) }
  if (isWideFamily(family)) return { w: Math.round(w * 2.1), h: Math.round(354 * k) }
  if (isTallFamily(family)) return { w, h: Math.round(sh * 0.72) }
  return { w, h: Math.round(354 * k) }
}

// Picks the body font size. A short brief gets larger text that fills
// the widget height; a packed brief falls back to the original compact
// size (12pt on medium, 11pt on small, each item up to 2 lines on
// medium, shrinking to 75% to fit everything at a glance).
function pickBodyLayout(bullets, family, titleSize, pad) {
  const isSmall = family === "small"
  const baseSize = isSmall ? 11 : 12
  const baseLines = bulletLineLimit(family)
  const maxSize = isSmall ? 15 : (family === "medium" ? 18 : 20)
  const size = widgetSize(family)
  const availW = size.w - pad * 2
  const availH = size.h - pad * 2 - titleSize * 1.25 - (isSmall ? 3 : 5)
  const items = bullets.slice(0, bulletLimit(family))
  if (!items.length) return { font: baseSize, lineLimit: baseLines }
  for (let f = maxSize; f > baseSize; f--) {
    const charsPerLine = Math.max(8, Math.floor(availW / (f * 0.52)))
    const lineH = f * 1.22
    let total = 0
    let maxNeeded = 1
    for (const item of items) {
      const len = String(item).length + 2
      const needed = Math.max(1, Math.ceil(len / charsPerLine))
      maxNeeded = Math.max(maxNeeded, needed)
      total += needed
    }
    if (total * lineH <= availH) {
      // Fits uncut at this size, so let each item use the lines it needs.
      return { font: f, lineLimit: Math.max(baseLines, maxNeeded) }
    }
  }
  return { font: baseSize, lineLimit: baseLines }
}

function addBrief(parent, brief, family) {
  if (!brief) {
    addPlaceholder(parent, "No brief yet.", family)
    return
  }

  const isSmall = family === "small"
  const titleSize = isSmall ? 15 : 20
  const maxBullets = bulletLimit(family)
  const pad = family === "small" ? 8 : (isWideFamily(family) || isTallFamily(family) ? 12 : 10)

  // The title row is its own tap target (Spark) on medium and larger.
  const titleRow = parent.addStack()
  titleRow.layoutHorizontally()
  titleRow.centerAlignContent()
  if (!isSingleTapFamily(family)) titleRow.url = SPARK_URL
  // Brief title on the left, date and time pushed to the right.
  const heading = titleRow.addText(brief.title || "Brief")
  heading.font = Font.boldSystemFont(titleSize)
  heading.textColor = COLORS.title
  heading.lineLimit = 1
  heading.minimumScaleFactor = 0.8
  titleRow.addSpacer()
  if (brief.time) {
    const when = titleRow.addText(brief.time)
    when.font = Font.boldSystemFont(titleSize)
    when.textColor = COLORS.title
    when.lineLimit = 1
    when.minimumScaleFactor = 0.6
    when.rightAlignText()
  }

  // Everything below the title opens the full brief in Scriptable.
  const body = parent.addStack()
  body.layoutVertically()
  if (!isSingleTapFamily(family)) body.url = fullBriefURL()

  const bullets = collectBullets(brief)
  const layout = pickBodyLayout(bullets, family, titleSize, pad)
  let used = 0
  if (bullets.length) body.addSpacer(isSmall ? 3 : 5)
  for (const item of bullets) {
    if (used >= maxBullets) break
    if (used > 0 && layout.font > 13) body.addSpacer(Math.round(layout.font * 0.25))
    const line = body.addText("• " + String(item))
    line.font = Font.systemFont(layout.font)
    line.textColor = COLORS.body
    line.lineLimit = layout.lineLimit
    line.minimumScaleFactor = 0.75
    used++
  }

  if (used === 0) {
    body.addSpacer(4)
    addPlaceholder(body, "No items in this brief.", family)
  }
}

function makeWidget(data, fromCache, family) {
  const widget = new ListWidget()
  widget.backgroundColor = COLORS.bg
  // Tapping anywhere that isn't the title opens the full brief in
  // Scriptable. Small widgets have one tap target, so they do too.
  widget.url = fullBriefURL()
  const pad = family === "small" ? 8 : (isWideFamily(family) || isTallFamily(family) ? 12 : 10)
  widget.setPadding(pad, pad, pad, pad)

  if (!data) {
    addPlaceholder(widget, "Couldn't load briefs.", family)
    widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000)
    return widget
  }

  const brief = pickLatestBrief(data)
  if (!brief) {
    addPlaceholder(widget, "No briefs yet.", family)
    widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000)
    return widget
  }

  addBrief(widget, brief, family)

  widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000)
  return widget
}

function escapeHTML(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

// Links for each linked card in the full-brief view, keyed by card index.
let cardLinks = {}

function fullBriefHTML(data, fromCache) {
  cardLinks = {}
  let cardIndex = 0
  const brief = pickLatestBrief(data)
  let title = "Email Briefs"
  let meta = []
  let content = ""

  if (!data) {
    content = '<p class="empty">Couldn\'t load briefs. Check your internet connection and the saved GitHub token, then run the script again.</p>'
  } else if (!brief) {
    content = '<p class="empty">No briefs yet.</p>'
  } else {
    title = brief.title || "Brief"
    if (brief.time) meta.push(escapeHTML(brief.time))
    if (data.updated) meta.push("Updated " + escapeHTML(data.updated))
    if (fromCache) meta.push("saved copy (couldn't refresh)")
    const sections = Array.isArray(brief.sections) ? brief.sections : []
    for (const section of sections) {
      const heading = String((section && section.heading) || "").trim()
      const bullets = section && Array.isArray(section.bullets) ? section.bullets : []
      const items = bullets.filter(b => bulletText(b).trim())
      if (heading) content += "<h2>" + escapeHTML(heading) + "</h2>"
      if (items.length) {
        content += "<ul>" + items.map(b => {
          const i = cardIndex++
          const links = bulletLinks(b)
          const html = "<li" + (links.length ? ' onclick="openCard(' + i + ')"' : "") + ">" + escapeHTML(bulletText(b)) + "</li>"
          if (links.length) cardLinks[i] = links
          return html
        }).join("") + "</ul>"
      }
    }
    if (!content) content = '<p class="empty">No items in this brief.</p>'
  }

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
  :root { color-scheme: light dark; --bg:#ffffff; --fg:#111113; --muted:#6e6e73; --card:#f2f2f7; --accent:#0a66ff; }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#0e0e10; --fg:#ebebf5; --muted:#8e8e93; --card:#1c1c1f; --accent:#4c9bff; }
  }
  body { margin:0; padding:20px 18px 40px; background:var(--bg); color:var(--fg);
         font: -apple-system-body; font-family:-apple-system, system-ui, sans-serif;
         -webkit-text-size-adjust:100%; }
  h1 { font-size:26px; line-height:1.2; margin:0 0 4px; font-weight:700; }
  .meta { color:var(--muted); font-size:15px; margin:0 0 18px; }
  h2 { font-size:17px; margin:20px 0 6px; }
  ul { list-style:none; margin:0; padding:0; }
  li { background:var(--card); border-radius:12px; padding:12px 14px; margin:0 0 10px;
       font-size:17px; line-height:1.45; overflow-wrap:anywhere; }
  li::before { content:"\\2022"; margin-right:8px; color:var(--muted); }
  .empty { color:var(--muted); font-size:17px; }
  #sheet { position:fixed; inset:0; display:none; background:rgba(0,0,0,0.4); align-items:flex-end; z-index:10; }
  #sheet.open { display:flex; }
  #sheet .panel { width:100%; box-sizing:border-box; padding:10px 10px calc(14px + env(safe-area-inset-bottom)); }
  #sheet .group { background:var(--bg); border-radius:14px; overflow:hidden; margin-bottom:8px; }
  #sheet .ttl { text-align:center; color:var(--muted); font-size:13px; padding:12px; }
  #sheet button { display:block; width:100%; border:0; border-top:1px solid rgba(128,128,128,0.25); background:var(--bg);
                  color:var(--accent); font-size:18px; padding:15px 12px; font-family:inherit; }
  #sheet .cancel { border:0; border-radius:14px; font-weight:600; }
  a.spark { display:block; text-align:center; margin-top:22px; padding:14px; border-radius:12px;
            background:var(--accent); color:#fff; text-decoration:none; font-size:17px; font-weight:600; }
</style>
</head>
<body>
  <h1>${escapeHTML(title)}</h1>
  ${meta.length ? '<p class="meta">' + meta.join(" &middot; ") + "</p>" : ""}
  ${content}
  <a class="spark" href="${SPARK_URL}">Open Spark</a>
  <div id="sheet" onclick="if (event.target === this) closeSheet()">
    <div class="panel">
      <div class="group"><div class="ttl">Open email in Spark</div><div id="opts"></div></div>
      <button class="cancel" onclick="closeSheet()">Cancel</button>
    </div>
  </div>
<script>
  var CARDS = ${JSON.stringify(cardLinks).replace(/</g, "\\u003c")};
  function go(url) { closeSheet(); location.href = url; }
  function closeSheet() { document.getElementById("sheet").className = ""; }
  function openCard(i) {
    var links = CARDS[i] || [];
    if (!links.length) return;
    if (links.length === 1) { go(links[0].url); return; }
    var box = document.getElementById("opts");
    box.innerHTML = "";
    links.forEach(function (l) {
      var b = document.createElement("button");
      b.textContent = l.label;
      b.onclick = function () { go(l.url); };
      box.appendChild(b);
    });
    document.getElementById("sheet").className = "open";
  }
</script>
</body>
</html>`
}

async function showFullBrief(data, fromCache) {
  const view = new WebView()
  view.shouldAllowRequest = (request) => {
    const url = String((request && request.url) || "")
    if (url.indexOf("readdle-spark:") === 0) {
      // Email links (bl=...) open that email; the button opens Spark.
      Safari.open(url.indexOf("readdle-spark://bl=") === 0 ? url : SPARK_URL)
      return false
    }
    return true
  }
  await view.loadHTML(fullBriefHTML(data, fromCache))
  await view.present(true)
}

const { data, fromCache } = await loadBriefs()

if (config.runsInWidget) {
  Script.setWidget(makeWidget(data, fromCache, config.widgetFamily))
} else {
  await showFullBrief(data, fromCache)
}

Script.complete()
