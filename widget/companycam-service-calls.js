// CompanyCam Service Calls — Scriptable widget
// Shows Service Call jobs from:
// the private CompanyCam-Widget-Data repo (service-calls.json)
// This list is a snapshot. It does not update itself until that file is republished.
// Tap a job to open its open tasks in Scriptable.

// Paste your CompanyCam-Widget-Data token between the quotes below:
const MY_TOKEN = "PASTE_TOKEN_HERE"

const FEED_URL = "https://api.github.com/repos/ericvaknin/CompanyCam-Widget-Data/contents/service-calls.json"
const CACHE_NAME = "companycam-jobs-cache.json"

const COLORS = {
  bg: new Color("#0E0E10"),
  title: Color.white(),
  meta: new Color("#8E8E93"),
  name: Color.white(),
  error: new Color("#FF9F0A")
}

const TOKEN_KEY = "widgetDataToken"

async function getToken() {
  const own = MY_TOKEN.replace(/\s+/g, "")
  if (own && own !== "PASTE_TOKEN_HERE") return own
  let saved = null
  try { if (Keychain.contains(TOKEN_KEY)) saved = Keychain.get(TOKEN_KEY) } catch (e) {}
  if (saved) return saved
  if (!config.runsInApp) return null
  const a = new Alert()
  a.title = "GitHub token"
  a.message = "Copy your Widget-Data token first (from Notes), then tap Use Copied Token. It is saved on this phone only."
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

async function loadJobs() {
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
      throw new Error("GitHub said " + code + ". The token was rejected or can't see Widget-Data. Run again and paste the token.")
    }
    const json = JSON.parse(raw)
    if (!json || !Array.isArray(json.jobs)) {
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

function rowLimit(family) {
  if (family === "small") return 4
  if (family === "large") return 10
  if (family === "extraLarge") return 20
  if (family === "medium") return 4
  return 20
}

function openLabel(job) {
  if (job == null || job.open == null || job.open === "") return ""
  return String(job.open)
}

function isWaiting(job) {
  const status = String((job && job.status) || "").toLowerCase()
  return status.indexOf("waiting for us") !== -1
}

function rowSubtitle(job) {
  const parts = []
  if (isWaiting(job)) parts.push("Waiting")
  const countText = openLabel(job)
  if (countText) parts.push(countText + " open")
  return parts.join("  ·  ")
}

function jobKey(job) {
  if (!job) return ""
  const url = String(job.url || "")
  const m = url.match(/\/projects\/(\d+)/)
  if (m) return m[1]
  return url
}

function scriptableJobUrl(job) {
  const key = jobKey(job)
  if (!key) return ""
  return "scriptable:///run/" + encodeURIComponent(Script.name()) + "?job=" + encodeURIComponent(key)
}

function findJob(jobs, raw) {
  if (!jobs || !raw) return null
  const key = String(raw)
  for (const job of jobs) {
    if (jobKey(job) === key) return job
    if (job.url && String(job.url) === key) return job
  }
  return null
}

function itemLabel(item) {
  if (item == null) return ""
  if (typeof item === "string") return item
  return String(item.name || item.text || item.title || "")
}

function itemAssignee(item) {
  if (item == null || typeof item === "string") return ""
  return String(item.assignee || "").trim()
}

function makeWidget(data, fromCache, family) {
  const widget = new ListWidget()
  widget.backgroundColor = COLORS.bg
  const isSmall = family === "small"
  widget.setPadding(8, 10, 8, 10)

  const header = widget.addStack()
  header.layoutHorizontally()
  header.centerAlignContent()

  const title = header.addText("Service Calls")
  title.font = Font.boldSystemFont(20)
  title.textColor = COLORS.title
  header.addSpacer()

  let metaText = data && data.updated ? String(data.updated) : ""
  if (fromCache && metaText) {
    metaText = metaText + " · cached"
  } else if (!data) {
    metaText = "Unavailable"
  }
  if (metaText) {
    const meta = header.addText(metaText)
    meta.font = Font.systemFont(12)
    meta.textColor = COLORS.meta
  }

  widget.addSpacer(8)

  const jobs = data && Array.isArray(data.jobs) ? data.jobs : []
  const shown = jobs.slice(0, rowLimit(family))

  if (shown.length === 0) {
    const msg = widget.addText(
      data ? "No jobs." : "Couldn't load jobs."
    )
    msg.font = Font.systemFont(12)
    msg.textColor = COLORS.error
    msg.lineLimit = 3
    return widget
  }

  const nameFont = Font.semiboldSystemFont(isSmall ? 20 : 22)
  const countFont = Font.semiboldSystemFont(isSmall ? 16 : 18)
  shown.forEach((job, i) => {
    if (i > 0) {
      widget.addSpacer(isSmall ? 6 : 8)
    }
    const row = widget.addStack()
    row.layoutHorizontally()
    row.centerAlignContent()
    row.url = scriptableJobUrl(job)

    const name = row.addText(job.name || "Untitled")
    name.font = nameFont
    name.textColor = COLORS.name
    name.lineLimit = 1
    name.minimumScaleFactor = 0.8

    const waiting = isWaiting(job)
    const countText = openLabel(job)
    if (waiting || countText) {
      row.addSpacer()
    }
    if (waiting) {
      const tag = row.addText("Waiting")
      tag.font = Font.systemFont(isSmall ? 12 : 13)
      tag.textColor = COLORS.meta
      tag.lineLimit = 1
    }
    if (countText) {
      if (waiting) row.addSpacer(6)
      const count = row.addText(countText)
      count.font = countFont
      count.textColor = COLORS.meta
      count.lineLimit = 1
    }
  })

  if (isSmall && shown[0]) {
    widget.url = scriptableJobUrl(shown[0])
  }

  widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000)
  return widget
}

async function showJobDetail(job, data, fromCache) {
  const table = new UITable()
  table.showSeparators = true
  let goBack = false

  const back = new UITableRow()
  back.dismissOnSelect = true
  back.height = 44
  const backCell = back.addText("All jobs")
  backCell.titleColor = Color.blue()
  back.onSelect = () => { goBack = true }
  table.addRow(back)

  const header = new UITableRow()
  header.isHeader = true
  const statusLabel = isWaiting(job) ? "Waiting for us" : ""
  if (statusLabel) {
    header.addText(job.name || "Untitled", statusLabel)
  } else {
    header.addText(job.name || "Untitled")
  }
  table.addRow(header)

  const open = new UITableRow()
  open.dismissOnSelect = false
  open.height = 44
  const openCell = open.addText("Open in CompanyCam")
  openCell.titleColor = Color.blue()
  open.onSelect = () => { if (job.url) Safari.open(job.url) }
  table.addRow(open)

  const items = Array.isArray(job.items) ? job.items : []
  if (items.length === 0) {
    const empty = new UITableRow()
    empty.dismissOnSelect = false
    empty.addText("No open tasks in this snapshot.")
    table.addRow(empty)
  } else {
    for (const item of items) {
      const row = new UITableRow()
      row.dismissOnSelect = false
      const label = itemLabel(item)
      const assignee = itemAssignee(item)
      if (assignee) {
        row.height = 52
        const cell = row.addText(label, assignee)
        cell.titleFont = Font.systemFont(16)
        cell.subtitleFont = Font.systemFont(12)
        cell.subtitleColor = Color.gray()
      } else {
        row.height = 44
        const cell = row.addText(label)
        cell.titleFont = Font.systemFont(16)
      }
      table.addRow(row)
    }
  }

  await table.present()
  if (goBack) {
    await showTable(data, fromCache)
  }
}

async function showTable(data, fromCache) {
  const table = new UITable()
  table.showSeparators = true
  const jobs = data && Array.isArray(data.jobs) ? data.jobs : []

  const header = new UITableRow()
  header.isHeader = true
  let heading = "Jobs"
  if (data && data.updated) {
    heading = "Jobs  ·  " + data.updated + (fromCache ? "  (cached)" : "")
  } else if (!data) {
    heading = "Jobs  ·  couldn't load"
  }
  header.addText(heading)
  table.addRow(header)

  if (jobs.length === 0) {
    const empty = new UITableRow()
    empty.addText(data ? "No jobs." : "Couldn't load jobs. Check your internet and try again.")
    table.addRow(empty)
  }

  for (const job of jobs) {
    const row = new UITableRow()
    row.dismissOnSelect = true
    row.height = 44
    const subtitle = rowSubtitle(job)
    const cell = row.addText(job.name || "Untitled", subtitle)
    cell.titleFont = Font.semiboldSystemFont(16)
    cell.subtitleFont = Font.systemFont(12)
    cell.subtitleColor = Color.gray()
    table.addRow(row)
  }

  let selected = null
  table.onSelect = (index) => {
    selected = jobs[index - 1] || null
  }

  await table.present()
  if (selected) {
    await showJobDetail(selected, data, fromCache)
  }
}

const { data, fromCache } = await loadJobs()

if (config.runsInWidget) {
  Script.setWidget(makeWidget(data, fromCache, config.widgetFamily))
} else {
  const jobParam = (args.queryParameters && args.queryParameters.job) || ""
  const selected = jobParam ? findJob(data && data.jobs, jobParam) : null
  if (jobParam && selected) {
    await showJobDetail(selected, data, fromCache)
  } else {
    if (jobParam && !selected) {
      await showMsg("Job not found", "That job isn't in the jobs list anymore.")
    }
    await showTable(data, fromCache)
  }
}

Script.complete()
