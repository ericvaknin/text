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
// opens the full brief. When the body can't show everything, a
// "Tap for full brief" hint appears at the bottom.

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
const HINT_FONT_SIZE = 11
const HINT_TEXT = "Tap for full brief"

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

function titleFontSize(family) {
  return family === "small" ? 15 : 20
}

function bodyFontSize(family) {
  return family === "small" ? 11 : 12
}

function maxLinesPerBullet(family) {
  if (family === "small") return 3
  if (family === "medium") return 3
  return 6
}

function contentMetrics(family) {
  // Approximate widget size in points (conservative, so the hint is
  // never pushed off the bottom) and usable width for the text.
  const small = family === "small"
  const pad = widgetPadding(family)
  let h = 155
  let w = 329
  if (isWideFamily(family)) {
    h = 345
    w = 715
  } else if (isTallFamily(family)) {
    h = 530 // full-page 4x6
  } else if (family === "large") {
    h = 345
  } else if (small) {
    w = 155
  }
  const titleLine = Math.ceil(titleFontSize(family) * 1.25)
  const bodyLine = Math.ceil(bodyFontSize(family) * 1.3)
  const titleGap = small ? 3 : 5
  const bulletGap = 3
  const hintLine = Math.ceil(HINT_FONT_SIZE * 1.3) + 3
  return {
    width: w - 2 * pad,
    linesNoHint: Math.floor((h - 2 * pad - titleLine - titleGap) / bodyLine),
    linesWithHint: Math.floor((h - 2 * pad - titleLine - titleGap - hintLine) / bodyLine),
    bulletGapLines: bulletGap / bodyLine
  }
}

function widgetPadding(family) {
  return family === "small" ? 8 : (isWideFamily(family) || isTallFamily(family) ? 12 : 10)
}

function charsPerLine(family) {
  // Average character width for the system font is about 0.52em;
  // a slightly larger value keeps the estimate conservative.
  const m = contentMetrics(family)
  const bulletIndent = bodyFontSize(family) * 0.9
  return Math.max(12, Math.floor((m.width - bulletIndent) / (bodyFontSize(family) * 0.56)))
}

function estimateLines(text, perLine) {
  const words = String(text).split(/\s+/).filter(Boolean)
  let lines = 1
  let col = 0
  for (const word of words) {
    const len = word.length
    if (col === 0) {
      col = len
    } else if (col + 1 + len <= perLine) {
      col += 1 + len
    } else {
      lines++
      col = len
    }
    while (col > perLine) {
      lines++
      col -= perLine
    }
  }
  return lines
}

function planBody(bullets, family) {
  // Picks how many lines each bullet may use so the body shows as
  // much as fits, and decides whether the "Tap for full brief" hint
  // is needed. Returns { shown: [{ text, lineLimit }], truncated }.
  const m = contentMetrics(family)
  const perLine = charsPerLine(family)
  const cap = maxLinesPerBullet(family)
  const need = bullets.map(b => Math.min(cap, estimateLines("\u2022 " + b, perLine)))
  const fullNeed = bullets.map(b => estimateLines("\u2022 " + b, perLine))

  function fit(budget) {
    const shown = []
    let used = 0
    for (let i = 0; i < bullets.length; i++) {
      const gap = shown.length ? m.bulletGapLines : 0
      const avail = Math.floor(budget - used - gap)
      if (avail < 1) break
      const give = Math.min(need[i], avail)
      shown.push({ text: String(bullets[i]), lineLimit: give })
      used += give + gap
    }
    let truncated = shown.length < bullets.length
    for (let i = 0; i < shown.length; i++) {
      if (shown[i].lineLimit < fullNeed[i]) truncated = true
    }
    return { shown, truncated }
  }

  const first = fit(m.linesNoHint)
  if (!first.truncated) return first
  const second = fit(m.linesWithHint)
  second.truncated = true
  return second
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
      const text = String(item)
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

function addTitle(widget, text, family) {
  // The title row is its own tap target (Spark) on medium and larger.
  const row = widget.addStack()
  row.layoutHorizontally()
  row.centerAlignContent()
  if (!isSingleTapFamily(family)) row.url = SPARK_URL
  const heading = row.addText(text)
  heading.font = Font.boldSystemFont(titleFontSize(family))
  heading.textColor = COLORS.title
  heading.lineLimit = 1
  heading.minimumScaleFactor = 0.8
  row.addSpacer()
  return row
}

function addBrief(widget, brief, family) {
  const isSmall = family === "small"
  const bodySize = bodyFontSize(family)

  addTitle(widget, briefTitleLine(brief), family)

  // Everything below the title opens the full brief in Scriptable.
  const body = widget.addStack()
  body.layoutVertically()
  const fullURL = fullBriefURL()
  if (!isSingleTapFamily(family)) body.url = fullURL

  const bullets = collectBullets(brief)
  body.addSpacer(isSmall ? 3 : 5)
  if (!bullets.length) {
    addPlaceholder(body, "No items in this brief.", family)
    return
  }

  const plan = planBody(bullets, family)
  plan.shown.forEach((item, i) => {
    if (i > 0) body.addSpacer(3)
    const line = body.addText("\u2022 " + item.text)
    line.font = Font.systemFont(bodySize)
    line.textColor = COLORS.body
    line.lineLimit = item.lineLimit
    line.minimumScaleFactor = 0.85
  })

  if (plan.truncated) {
    body.addSpacer()
    const hintRow = body.addStack()
    hintRow.layoutHorizontally()
    hintRow.addSpacer()
    const hint = hintRow.addText(HINT_TEXT + " \u203a")
    hint.font = Font.mediumSystemFont(HINT_FONT_SIZE)
    hint.textColor = COLORS.meta
    hint.lineLimit = 1
  }
}

function makeWidget(data, fromCache, family) {
  const widget = new ListWidget()
  widget.backgroundColor = COLORS.bg
  // Tapping anywhere that isn't the title opens the full brief in
  // Scriptable. Small widgets have one tap target, so they do too.
  widget.url = fullBriefURL()
  const pad = widgetPadding(family)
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

function fullBriefHTML(data, fromCache) {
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
      const items = bullets.map(b => String(b)).filter(b => b.trim())
      if (heading) content += "<h2>" + escapeHTML(heading) + "</h2>"
      if (items.length) {
        content += "<ul>" + items.map(b => "<li>" + escapeHTML(b) + "</li>").join("") + "</ul>"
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
  a.spark { display:block; text-align:center; margin-top:22px; padding:14px; border-radius:12px;
            background:var(--accent); color:#fff; text-decoration:none; font-size:17px; font-weight:600; }
</style>
</head>
<body>
  <h1>${escapeHTML(title)}</h1>
  ${meta.length ? '<p class="meta">' + meta.join(" &middot; ") + "</p>" : ""}
  ${content}
  <a class="spark" href="${SPARK_URL}">Open Spark</a>
</body>
</html>`
}

async function showFullBrief(data, fromCache) {
  const view = new WebView()
  view.shouldAllowRequest = (request) => {
    const url = String((request && request.url) || "")
    if (url.indexOf("readdle-spark:") === 0) {
      Safari.open(SPARK_URL)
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
