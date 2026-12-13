/** Brand colours as hex, for places CSS variables can't reach (manifest, generated icons). */
export const BRAND_HEX = "#0084d1";
export const BACKGROUND_HEX = "#f9fcfe";

/**
 * The billing app icon: a white receipt on the brand blue.
 * `maskable` adds the safe-zone padding Android needs when it crops icons to a circle.
 */
export function AppIconArt({ size, maskable = false }: { size: number; maskable?: boolean }) {
  const glyph = Math.round(size * (maskable ? 0.46 : 0.58));
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: BRAND_HEX, borderRadius: maskable ? 0 : Math.round(size * 0.22) }}>
      <svg width={glyph} height={glyph} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
        <path d="M14 8H8" />
        <path d="M16 12H8" />
        <path d="M13 16H8" />
      </svg>
    </div>
  );
}
