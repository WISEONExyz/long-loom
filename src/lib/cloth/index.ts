import { buildSpec } from "./spec";
import { readToken } from "./reading";
import { renderCard, renderCloth } from "./render";
import type { TokenMetrics } from "./types";

export * from "./types";
export { buildSpec, readToken, renderCard, renderCloth };

/** One call: metrics → spec, reading, cloth SVG and share-card SVG. Deterministic per token per day. */
export function weave(m: TokenMetrics, dateKey = new Date().toISOString().slice(0, 10)) {
  const spec = buildSpec(m, dateKey);
  const reading = readToken(m);
  return { spec, reading, cloth: renderCloth(spec), card: renderCard(m, spec, reading) };
}
