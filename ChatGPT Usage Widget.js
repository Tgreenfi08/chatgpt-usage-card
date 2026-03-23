// Variables used by Scriptable.
// icon-color: deep-gray; icon-glyph: chart-bar;

/*
ChatGPT Usage Widget
- Designed for Scriptable on iPhone/iPad/macOS
- Loads ChatGPT Codex usage page in a hidden WebView and scrapes the 3 usage rows
- Renders a compact adaptive widget that follows light/dark mode
*/

const USAGE_URL = "https://chatgpt.com/codex/settings/usage";
const DEFAULT_REFRESH_MINUTES = 15;
const FALLBACK_ITEMS = [
  { label: "Primary", percent: 0, detail: "—", usedText: "0%" },
  { label: "Secondary", percent: 0, detail: "—", usedText: "0%" },
  { label: "Tertiary", percent: 0, detail: "—", usedText: "0%" },
];

const configInput = parseWidgetParameter(args.widgetParameter);
const cache = useFileManager();
const cacheFile = cache.joinPath(cache.cacheDirectory(), "chatgpt-usage-widget.json");

const widget = await createWidget();
Script.setWidget(widget);
widget.refreshAfterDate = new Date(Date.now() + configInput.refreshMinutes * 60 * 1000);
Script.complete();

async function createWidget() {
  let payload;
  try {
    payload = await fetchUsage();
    cache.writeString(cacheFile, JSON.stringify(payload, null, 2));
  } catch (error) {
    payload = readCachedPayload();
    if (!payload) {
      payload = {
        fetchedAt: new Date().toISOString(),
        items: FALLBACK_ITEMS,
        source: "fallback",
        error: String(error),
      };
    }
  }

  return buildWidget(payload);
}

async function fetchUsage() {
  const web = new WebView();
  await web.loadURL(USAGE_URL);
  await delay(2500);

  const scraper = `
    (() => {
      const normalize = (s) => (s || "").replace(/\\s+/g, " ").trim();
      const percentFromText = (s) => {
        const m = String(s || "").match(/(\\d{1,3})(?:\\.\\d+)?\\s*%/);
        return m ? Math.max(0, Math.min(100, Number(m[1]))) : null;
      };

      const progressEls = Array.from(document.querySelectorAll('[role="progressbar"], progress, div[aria-valuenow]'));
      const progressRows = progressEls.map((el) => {
        const row = el.closest('div, li, section') || el.parentElement;
        const text = normalize(row ? row.innerText : el.innerText);
        const aria = normalize(el.getAttribute('aria-label') || '');
        const ariaNow = el.getAttribute('aria-valuenow');
        const percent = percentFromText(text) ?? percentFromText(aria) ?? (ariaNow != null ? Number(ariaNow) : null);
        const lines = text.split(/\\n+/).map(normalize).filter(Boolean);
        const label = lines.find(x => !/%/.test(x) && x.length < 40) || lines[0] || 'Usage';
        return { label, text, percent };
      }).filter(r => r.percent !== null);

      let items = progressRows.slice(0, 3);

      if (items.length < 3) {
        const blocks = Array.from(document.querySelectorAll('div, li, section'));
        const candidates = [];
        for (const block of blocks) {
          const text = normalize(block.innerText);
          if (!text || !/%/.test(text)) continue;
          const percent = percentFromText(text);
          if (percent === null) continue;
          const lines = text.split(/\\n+/).map(normalize).filter(Boolean);
          if (lines.length > 8) continue;
          const label = lines.find(x => !/%/.test(x) && x.length < 40) || lines[0] || 'Usage';
          candidates.push({ label, text, percent });
        }
        const deduped = [];
        const seen = new Set();
        for (const c of candidates) {
          const key = c.label + '|' + c.percent + '|' + c.text;
          if (seen.has(key)) continue;
          seen.add(key);
          deduped.push(c);
        }
        items = deduped.slice(0, 3);
      }

      items = items.map(item => {
        const text = normalize(item.text);
        const lines = text.split(/\\n+/).map(normalize).filter(Boolean);
        const usedTextMatch = text.match(/\\d{1,3}(?:\\.\\d+)?\\s*%/);
        const usedText = usedTextMatch ? usedTextMatch[0] : (String(item.percent) + '%');
        const detail = lines.find(x => x !== item.label && x !== usedText) || '';
        return {
          label: item.label,
          percent: item.percent,
          usedText,
          detail,
          raw: text,
        };
      });

      const pageText = normalize(document.body ? document.body.innerText : '');
      const loginNeeded = /log in|sign up|continue with|welcome back/i.test(pageText) && items.length === 0;

      return {
        title: document.title,
        items,
        loginNeeded,
        url: location.href,
        sampledAt: new Date().toISOString(),
      };
    })();
  `;

  const result = await web.evaluateJavaScript(scraper, true);

  if (!result || result.loginNeeded) {
    throw new Error("ChatGPT login required in Scriptable WebView/Safari session.");
  }

  if (!result.items || result.items.length === 0) {
    throw new Error("Could not find usage bars on the ChatGPT usage page.");
  }

  return {
    fetchedAt: new Date().toISOString(),
    source: "live",
    title: result.title || "ChatGPT Usage",
    items: normalizeItems(result.items),
  };
}

function normalizeItems(items) {
  return items.slice(0, 3).map((item, index) => ({
    label: cleanLabel(item.label, index),
    percent: clampPercent(item.percent),
    usedText: item.usedText || (String(clampPercent(item.percent)) + "%"),
    detail: item.detail || "",
  }));
}

function cleanLabel(label, index) {
  const cleaned = String(label || "").replace(/\s+/g, " ").trim();
  if (cleaned) return cleaned;
  return `Usage ${index + 1}`;
}

function clampPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function buildWidget(payload) {
  const w = new ListWidget();
  w.setPadding(14, 14, 14, 14);
  w.backgroundColor = Color.dynamic(new Color("#FFFFFF"), new Color("#111111"));

  const textPrimary = Color.dynamic(new Color("#111111"), new Color("#F5F5F5"));
  const textSecondary = Color.dynamic(new Color("#666666"), new Color("#9D9D9D"));
  const track = Color.dynamic(new Color("#EAEAEA"), new Color("#2A2A2A"));
  const fillColors = [
    Color.dynamic(new Color("#10A37F"), new Color("#34D3A2")),
    Color.dynamic(new Color("#3B82F6"), new Color("#60A5FA")),
    Color.dynamic(new Color("#A855F7"), new Color("#C084FC")),
  ];

  const header = w.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  const title = header.addText("ChatGPT Usage");
  title.textColor = textPrimary;
  title.font = Font.semiboldSystemFont(14);

  header.addSpacer();

  const stamp = header.addText(relativeTime(payload.fetchedAt));
  stamp.textColor = textSecondary;
  stamp.font = Font.systemFont(10);

  w.addSpacer(10);

  const items = (payload.items && payload.items.length ? payload.items : FALLBACK_ITEMS).slice(0, 3);
  items.forEach((item, index) => {
    addUsageRow(w, item, fillColors[index] || fillColors[0], track, textPrimary, textSecondary);
    if (index < items.length - 1) w.addSpacer(8);
  });

  if (payload.source !== "live") {
    w.addSpacer();
    const footer = w.addText(payload.error ? "Using cached data" : "Waiting for first sync");
    footer.textColor = textSecondary;
    footer.font = Font.systemFont(9);
  }

  w.url = USAGE_URL;
  return w;
}

function addUsageRow(widget, item, fill, track, textPrimary, textSecondary) {
  const row = widget.addStack();
  row.layoutVertically();

  const top = row.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();

  const left = top.addText(item.label);
  left.textColor = textPrimary;
  left.font = Font.mediumSystemFont(12);
  left.lineLimit = 1;

  top.addSpacer();

  const right = top.addText(item.usedText || (String(item.percent) + "%"));
  right.textColor = textPrimary;
  right.font = Font.semiboldSystemFont(12);

  row.addSpacer(4);
  row.addImage(makeBar(item.percent, fill, track)).imageSize = new Size(0, 8);

  if (item.detail) {
    row.addSpacer(3);
    const detail = row.addText(item.detail);
    detail.textColor = textSecondary;
    detail.font = Font.systemFont(10);
    detail.lineLimit = 1;
  }
}

function makeBar(percent, fillColor, trackColor) {
  const width = 240;
  const height = 8;
  const radius = 4;
  const ctx = new DrawContext();
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  ctx.size = new Size(width, height);

  const trackPath = new Path();
  trackPath.addRoundedRect(new Rect(0, 0, width, height), radius, radius);
  ctx.setFillColor(trackColor);
  ctx.addPath(trackPath);
  ctx.fillPath();

  const fillWidth = Math.max(radius * 2, Math.round((clampPercent(percent) / 100) * width));
  const clipped = clampPercent(percent) === 0 ? 0 : Math.min(width, fillWidth);
  if (clipped > 0) {
    const fillPath = new Path();
    fillPath.addRoundedRect(new Rect(0, 0, clipped, height), radius, radius);
    ctx.setFillColor(fillColor);
    ctx.addPath(fillPath);
    ctx.fillPath();
  }

  return ctx.getImage();
}

function relativeTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (diff < 1) return "now";
  if (diff < 60) return `${diff}m`;
  const hrs = Math.round(diff / 60);
  return `${hrs}h`;
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function readCachedPayload() {
  try {
    if (!cache.fileExists(cacheFile)) return null;
    return JSON.parse(cache.readString(cacheFile));
  } catch {
    return null;
  }
}

function useFileManager() {
  return FileManager.local();
}

function parseWidgetParameter(input) {
  const out = { refreshMinutes: DEFAULT_REFRESH_MINUTES };
  const value = String(input || "").trim();
  if (!value) return out;

  const pairs = value.split(/[;,]/).map(x => x.trim()).filter(Boolean);
  for (const pair of pairs) {
    const [key, raw] = pair.split("=").map(x => x.trim());
    if (!key || !raw) continue;
    if (key === "refresh") {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= 5) out.refreshMinutes = Math.round(n);
    }
  }
  return out;
}
