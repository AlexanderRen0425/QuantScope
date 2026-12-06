/** API client & formatting helpers */

export async function apiGet(path) {
  const res = await fetch(path);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `请求失败 (${res.status})`);
  }
  return data;
}

export async function apiPost(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `请求失败 (${res.status})`);
  }
  return data;
}

export function fmtPrice(v, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return "--";
  const n = Number(v);
  if (Math.abs(n) >= 1000) return n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n.toFixed(digits);
}

export function fmtPct(v) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return "--";
  const n = Number(v);
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
}

export function fmtAmountYi(amount) {
  if (!amount || Number.isNaN(Number(amount))) return "--";
  const n = Number(amount);
  if (Math.abs(n) >= 1e8) return `${(n / 1e8).toFixed(2)} 亿`;
  if (Math.abs(n) >= 1e4) return `${(n / 1e4).toFixed(1)} 万`;
  return n.toFixed(0);
}

export function pctClass(v) {
  const n = Number(v || 0);
  if (n > 0) return "text-up";
  if (n < 0) return "text-down";
  return "text-flat";
}

export function pillClass(v) {
  const n = Number(v || 0);
  if (n > 0) return "pill pill-up";
  if (n < 0) return "pill pill-down";
  return "pill pill-neutral";
}

export function getUpDownColors(colorMode, theme) {
  const dark = theme === "dark";
  const red = dark ? "#f87171" : "#dc2626";
  const green = dark ? "#4ade80" : "#16a34a";
  return colorMode === "us"
    ? { up: green, down: red }
    : { up: red, down: green };
}

export function sourceLabel(src) {
  if (!src) return { text: "未知", cls: "pill-neutral" };
  if (["live", "sina", "tencent", "sina+tencent"].includes(src)) {
    return { text: "实时行情源", cls: "pill-accent" };
  }
  if (src === "stale_cache" || src === "derived") {
    return { text: "缓存/衍生数据", cls: "pill-warn" };
  }
  return { text: "兜底缓存(延迟)", cls: "pill-warn" };
}
