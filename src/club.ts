// Generated club marks. Crests are trademarks, so the atlas draws its own initials.
const SKIP = /^(fc|cf|sc|ac|afc|de|da|do|la|del|the|1\.|05|07|04)$/i;

/** "Manchester United" gives MU, "Arsenal" gives ARS, "PSV Eindhoven" gives PSV. */
export function monogram(name: string): string {
  const plain = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)|[.']/g, "");
  const words = plain.split(/[\s&-]+/).filter((w) => w && !SKIP.test(w));
  if (/^[A-Z]{2,4}$/.test(words[0])) return words[0];
  return (words.length > 1 ? words.map((w) => w[0]).join("").slice(0, 3) : (words[0] ?? plain).slice(0, 3)).toUpperCase();
}

/** Dark or white lettering. The switch point keeps white on red, as on real shirts, at 3:1 or better for large text. */
export function ink(hex = "#9AA5A0"): string {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.28 ? "#0B1020" : "#FFFFFF";
}
