// 阅读偏好：字号与亮/深色。这些不是敏感数据，放 localStorage 即可。

export interface ReaderPrefs {
  fontSize: number;
  theme: "light" | "dark";
}

const KEY = "ft_demo_reader_prefs";
export const FONT_MIN = 14;
export const FONT_MAX = 22;

function defaultTheme(): "light" | "dark" {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function loadReaderPrefs(): ReaderPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReaderPrefs>;
      return {
        fontSize: clampFont(Number(parsed.fontSize) || 17),
        theme: parsed.theme === "dark" ? "dark" : "light",
      };
    }
  } catch {
    // 解析失败退回默认值
  }
  return { fontSize: 17, theme: defaultTheme() };
}

export function saveReaderPrefs(prefs: ReaderPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // 写入失败只影响下次打开
  }
}

export function clampFont(size: number): number {
  return Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(size)));
}

export function applyTheme(theme: "light" | "dark"): void {
  document.documentElement.setAttribute("data-theme", theme);
}
