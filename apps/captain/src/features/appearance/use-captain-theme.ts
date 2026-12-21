import { useLayoutEffect, useState } from "react";

const captainThemeKey = "outlett-captain-theme";

function prefersCaptainDark() {
  try {
    return window.localStorage.getItem(captainThemeKey) === "dark";
  } catch {
    return false;
  }
}

export function useCaptainTheme() {
  const [dark, setDark] = useState(prefersCaptainDark);

  useLayoutEffect(() => {
    if (!dark) return;
    const root = document.documentElement;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const themeColor = meta?.content;
    root.dataset.theme = "dark";
    if (meta) meta.content = getComputedStyle(root).getPropertyValue("--background").trim();
    return () => {
      delete root.dataset.theme;
      if (meta && themeColor !== undefined) meta.content = themeColor;
    };
  }, [dark]);

  function changeTheme(next: boolean) {
    setDark(next);
    try {
      window.localStorage.setItem(captainThemeKey, next ? "dark" : "light");
    } catch {
      // The theme still applies for this session if storage is unavailable.
    }
  }

  return { dark, changeTheme };
}
