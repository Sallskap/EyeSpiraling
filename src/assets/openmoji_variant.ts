/** Builds OpenMoji's transparent black line-art variant from the official color SVG. */
export function openMojiLineArtSvg(svg: string): string | null {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0];
  const start = /<g\b[^>]*\bid=["']line["'][^>]*>/i.exec(svg);
  if (!root || !start || start.index === undefined) return null;
  const tokens = /<\/?g\b[^>]*>/gi;
  tokens.lastIndex = start.index;
  let depth = 0;
  let token: RegExpExecArray | null;
  while ((token = tokens.exec(svg))) {
    if (/^<\//.test(token[0])) depth -= 1;
    else if (!/\/>$/.test(token[0])) depth += 1;
    if (depth === 0) return `${root}${svg.slice(start.index, tokens.lastIndex)}</svg>`;
  }
  return null;
}
