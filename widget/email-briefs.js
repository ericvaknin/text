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

// Paste your Email-Widget-Data token between the quotes below:
const MY_TOKEN = "PASTE_TOKEN_HERE"

const OWNER = "ericvaknin"
const REPO = "Email-Widget-Data"
const FEED_FILE = "briefs.json"
const FEED_URL = "https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/" + FEED_FILE
const CACHE_NAME = "email-briefs-cache.json"
const TOKEN_KEY = "emailBriefsToken"
const TAP_URL = "readdle-spark://"  // tapping the widget opens Spark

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
    await showMsg("Couldn't load fresh data", String(e && e.message ? e.message : e))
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

function addBrief(parent, brief, family) {
  if (!brief) {
    addPlaceholder(parent, "No brief yet.", family)
    return
  }

  const isSmall = family === "small"
  const titleSize = isSmall ? 15 : 20
  const bodySize = isSmall ? 11 : 12
  const maxBullets = bulletLimit(family)
  const lineLimit = bulletLineLimit(family)

  const heading = parent.addText(briefTitleLine(brief))
  heading.font = Font.boldSystemFont(titleSize)
  heading.textColor = COLORS.title
  heading.lineLimit = 1
  heading.minimumScaleFactor = 0.8

  const bullets = collectBullets(brief)
  let used = 0
  if (bullets.length) parent.addSpacer(isSmall ? 3 : 5)
  for (const item of bullets) {
    if (used >= maxBullets) break
    const line = parent.addText("• " + String(item))
    line.font = Font.systemFont(bodySize)
    line.textColor = COLORS.body
    line.lineLimit = lineLimit
    line.minimumScaleFactor = 0.75
    used++
  }

  if (used === 0) {
    parent.addSpacer(4)
    addPlaceholder(parent, "No items in this brief.", family)
  }
}

function makeWidget(data, fromCache, family) {
  const widget = new ListWidget()
  widget.backgroundColor = COLORS.bg
  widget.url = TAP_URL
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

async function showTable(data, fromCache) {
  const table = new UITable()
  table.showSeparators = true
  const brief = pickLatestBrief(data)

  const header = new UITableRow()
  header.isHeader = true
  let heading
  if (!data) {
    heading = "Couldn't load briefs"
  } else if (!brief) {
    heading = "No briefs yet"
  } else {
    heading = briefTitleLine(brief)
    if (fromCache) heading += "  (cached)"
  }
  header.addText(heading)
  table.addRow(header)

  if (!data) {
    const empty = new UITableRow()
    empty.addText("Couldn't load briefs. Check your internet and try again.")
    table.addRow(empty)
  } else if (!brief) {
    const empty = new UITableRow()
    empty.addText("No briefs yet.")
    table.addRow(empty)
  } else {
    const bullets = collectBullets(brief)
    if (bullets.length === 0) {
      const empty = new UITableRow()
      empty.addText("No items in this brief.")
      table.addRow(empty)
    }
    for (const item of bullets) {
      const row = new UITableRow()
      row.height = 44
      const cell = row.addText("• " + String(item))
      cell.titleFont = Font.systemFont(14)
      table.addRow(row)
    }
  }

  await table.present()
}

const { data, fromCache } = await loadBriefs()

if (config.runsInWidget) {
  Script.setWidget(makeWidget(data, fromCache, config.widgetFamily))
} else {
  await showTable(data, fromCache)
}

Script.complete()
