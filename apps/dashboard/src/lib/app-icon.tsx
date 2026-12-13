/** Brand colours as hex, for places CSS variables can't reach (manifest, generated icons). */
export const BRAND_HEX = "#0084d1";
export const BACKGROUND_HEX = "#f9fcfe";

/**
 * The app icon: the sidebar's white warehouse mark on the brand blue.
 * `maskable` adds the safe-zone padding Android needs when it crops icons to a circle.
 */
export function AppIconArt({ size, maskable = false }: { size: number; maskable?: boolean }) {
  const glyph = Math.round(size * (maskable ? 0.46 : 0.58));
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: BRAND_HEX, borderRadius: maskable ? 0 : Math.round(size * 0.22) }}>
      <svg width={glyph} height={glyph} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11" />
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z" />
        <path d="M6 13h12" />
        <path d="M6 17h12" />
      </svg>
    </div>
  );
}
