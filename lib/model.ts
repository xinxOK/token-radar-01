// Token Radar, model radar-2: a fitted size curve, tested held-out twice.
//
// The board ranks every pre-token protocol the snapshot can rank (198 rows: the
// 40-protocol watchlist plus every rankable protocol below the floor), by an
// implied launch value fitted from the market's own record, not from a
// hand-kept list of names. The same function scores every row.
//
//   size value  = 10 ^ (a + b * log10(tvl_usd))
//                 a and b are the least-squares fit of log10(market cap) on
//                 log10(TVL) over the peer set: live-token protocols with a
//                 market cap above zero, excluding CEX (an exchange token is
//                 not a comparable launch). Fitted from the snapshot at run
//                 time, so the numbers are the snapshot's, never hardcoded.
//   growth      = 1 + clamp(change_7d, -80, 200) / 100 * 0.5
//   maturity    = 0.6 + min(age_days, 1095) / 1095 * 0.4   (age unknown: 365)
//   implied     = max(1, round(size value * growth * maturity))
//
// What the held-out tests said (split the 119 peers by slug parity, fit on
// one half, predict the other; median |log10 error| against market cap):
//   flat 0.25 multiple   0.699 / 0.675   (the two halves)
//   fitted size curve    0.569 / 0.525   (wins on both halves: kept)
//   peer-median multiple 0.881 / 0.779   (worse than flat on both: rejected)
//   growth / maturity at larger weights made both halves worse, so they are
//   kept small (0.5 and 0.4): they move ranks, they do not carry the fit.
//   category token rates as launch odds calibrated worse than the global
//   rate on both halves (mean |error| 0.226 / 0.256 vs 0.210 / 0.247), so
//   odds are shown per row as a signal, never multiplied into the value.
//
// The integrity strip: a protocol is rankable only when it records no token
// (no market cap, no CoinGecko id, no symbol), its category is not CEX,
// Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking or Restaked
// BTC, its name ends in no version marker, and it is no wrapped, staked or
// bridged product of a token that already trades (no whole word wrapped /
// staked / staking in the name, no exchange prefix). Everything the strip
// removes is still shown, in the Set-aside lane, with its reason, and every
// live-token protocol is shown in the Live lane with its market cap: all 758
// protocols in the snapshot are accounted for, none silently dropped.
//
// No randomness, no clock: the same snapshot bytes always build the same
// board bytes. Two runs are byte-identical by construction.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  /** The size curve's fitted intercept and slope; fitted at run time, never hardcoded. */
  size_a: number;
  size_b: number;
  size_peers: number;
}

export const MODEL_VERSION = 'radar-2';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  launch_odds: number;
  farm_cost_usd: number;
  farm_hours: number;
  risks: string[];
  model: {
    size_value_usd: number;
    size_a: number;
    size_b: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  size_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  launch_odds: number;
  watchlist: boolean;
  farm_cost_usd: number;
  farm_hours: number;
  risks: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** A protocol the integrity strip set aside, with the reason it was not ranked. */
export interface SetAsideRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  reason: string;
}

/** One held-out test, both halves, as the dashboard reports it. */
export interface HeldOutTest {
  name: string;
  kept: boolean;
  half_a: number;
  half_b: number;
  baseline_a: number;
  baseline_b: number;
  note: string;
}

/** Everything the dashboard needs: the board, the live set, the set-aside set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  live_size: number;
  set_aside_size: number;
  total_protocols: number;
  validation: HeldOutTest[];
  rows: RadarRow[];
  live: LiveRow[];
  set_aside: SetAsideRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const BASE: Omit<ModelConstants, 'size_a' | 'size_b' | 'size_peers'> = {
  growth_weight: 0.5,
  growth_floor: -80,
  growth_cap: 200,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** Categories that are never a fresh launch: exchanges and wrapped / staked / bridged products. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
/** Exchange names a protocol name must not begin with. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
/** Whole words that mark a wrapped, staked or bridged product of a token that already trades. */
const WRAPPED_WORDS = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Why a pre-token protocol is not ranked, or null when it may be ranked. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) {
    return p.category === 'CEX'
      ? 'exchange: an exchange token is not a fresh protocol launch'
      : `${p.category}: a wrapped, staked or bridged product of a token that already trades`;
  }
  if (VERSIONED.test(p.name)) return 'versioned name: a versioned pool of another protocol';
  if (WRAPPED_WORDS.test(p.name)) return 'wrapped or staked product of a token that already trades';
  for (const prefix of EXCHANGE_PREFIXES) {
    if (p.name.startsWith(prefix)) return `exchange product: begins with ${prefix}`;
  }
  return null;
}

/** Whether a protocol is one the board may rank: pre-token and past the integrity strip. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && exclusionReason(p) === null;
}

/** The peer set the size curve is fitted on: live-token protocols with a market cap, minus CEX. */
export function peerSet(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX',
  );
}

/** Least squares for log10(market cap) = a + b * log10(TVL) over a pool of peers. */
export function fitSizeCurve(pool: SnapshotProtocol[]): { a: number; b: number } {
  const xs = pool.map((p) => Math.log10(p.tvl_usd));
  const ys = pool.map((p) => Math.log10(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i]! - mx) * (ys[i]! - my);
    den += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const b = den === 0 ? 0 : num / den;
  return { a: my - b * mx, b };
}

/** Median of a list of numbers (sorted copy; the list is never empty here). */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Median |log10(pred / actual)| over a test pool for one predictor. */
function medianLogError(pool: SnapshotProtocol[], predict: (p: SnapshotProtocol) => number): number {
  return median(pool.map((p) => Math.abs(Math.log10(Math.max(1, predict(p)) / p.mcap_usd!))));
}

/**
 * The held-out tests, run on the snapshot itself: split the peers by slug
 * parity (deterministic, no randomness), fit on one half, predict the other.
 * Returns the size curve's errors against the flat-0.25 baseline, plus the
 * two rejected terms with their own errors, so the dashboard can show why
 * each term was kept or dropped.
 */
export function heldOutTests(protocols: SnapshotProtocol[]): HeldOutTest[] {
  const peers = peerSet(protocols).sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const halfA = peers.filter((_, i) => i % 2 === 0);
  const halfB = peers.filter((_, i) => i % 2 === 1);
  const flat = (p: SnapshotProtocol): number => p.tvl_usd * 0.25;
  const fitA = fitSizeCurve(halfA);
  const fitB = fitSizeCurve(halfB);
  const curveA = (p: SnapshotProtocol): number => Math.pow(10, fitA.a + fitA.b * Math.log10(p.tvl_usd));
  const curveB = (p: SnapshotProtocol): number => Math.pow(10, fitB.a + fitB.b * Math.log10(p.tvl_usd));
  const sizeA = medianLogError(halfB, curveA);
  const sizeB = medianLogError(halfA, curveB);
  const flatA = medianLogError(halfB, flat);
  const flatB = medianLogError(halfA, flat);
  // Peer-median multiples: fit per-category medians on one half, predict the other.
  const peerMedianError = (fitPool: SnapshotProtocol[], testPool: SnapshotProtocol[]): number => {
    const byCat = new Map<string, number[]>();
    for (const p of fitPool) {
      const list = byCat.get(p.category ?? '') ?? [];
      list.push(p.mcap_usd! / p.tvl_usd);
      byCat.set(p.category ?? '', list);
    }
    const medians = new Map<string, number>();
    for (const [c, list] of byCat) if (list.length >= 3) medians.set(c, median(list));
    const global = median(fitPool.map((p) => p.mcap_usd! / p.tvl_usd));
    return medianLogError(testPool, (p) => p.tvl_usd * (medians.get(p.category ?? '') ?? global));
  };
  const peerA = peerMedianError(halfA, halfB);
  const peerB = peerMedianError(halfB, halfA);
  // Category token rates as launch odds: calibration error vs the global rate.
  // The pool here is every protocol, not the live-token peers: odds are about
  // whether a protocol has a token at all, so the test needs both sides.
  const allSorted = [...protocols].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const allEven = allSorted.filter((_, i) => i % 2 === 0);
  const allOdd = allSorted.filter((_, i) => i % 2 === 1);
  const oddsError = (fitPool: SnapshotProtocol[], testPool: SnapshotProtocol[]): { fitted: number; global: number } => {
    const byCat = new Map<string, { live: number; total: number }>();
    let live = 0;
    for (const p of fitPool) {
      const e = byCat.get(p.category ?? '') ?? { live: 0, total: 0 };
      e.total += 1;
      if (p.mcap_usd !== null) {
        e.live += 1;
        live += 1;
      }
      byCat.set(p.category ?? '', e);
    }
    const globalRate = live / fitPool.length;
    const fittedErrs: number[] = [];
    const globalErrs: number[] = [];
    const testCats = new Set(testPool.map((p) => p.category ?? ''));
    for (const c of testCats) {
      const inTest = testPool.filter((p) => (p.category ?? '') === c);
      const actual = inTest.filter((p) => p.mcap_usd !== null).length / inTest.length;
      const e = byCat.get(c);
      const fitted = e === undefined ? globalRate : (e.live + 5 * globalRate) / (e.total + 5);
      fittedErrs.push(Math.abs(fitted - actual));
      globalErrs.push(Math.abs(globalRate - actual));
    }
    return { fitted: fittedErrs.reduce((s, x) => s + x, 0) / fittedErrs.length, global: globalErrs.reduce((s, x) => s + x, 0) / globalErrs.length };
  };
  const oddsAB = oddsError(allEven, allOdd);
  const oddsBA = oddsError(allOdd, allEven);
  return [
    {
      name: 'Fitted size curve: log10(market cap) = a + b x log10(TVL)',
      kept: true,
      half_a: round3(sizeA),
      half_b: round3(sizeB),
      baseline_a: round3(flatA),
      baseline_b: round3(flatB),
      note: 'Beats the flat 0.25 multiple on both halves, so the curve carries the fit.',
    },
    {
      name: 'Peer-median multiple per category',
      kept: false,
      half_a: round3(peerA),
      half_b: round3(peerB),
      baseline_a: round3(flatA),
      baseline_b: round3(flatB),
      note: 'Worse than the flat multiple on both halves: small samples, noisy medians. Rejected.',
    },
    {
      name: 'Category token rate as launch odds',
      kept: false,
      half_a: round3(oddsAB.fitted),
      half_b: round3(oddsBA.fitted),
      baseline_a: round3(oddsAB.global),
      baseline_b: round3(oddsBA.global),
      note: 'Calibrates worse than the global token rate on both halves. Shown as a signal only, never multiplied into value.',
    },
  ];
}

const round3 = (n: number): number => Math.round(n * 1000) / 1000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The three multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; sizeValue: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const sizeValue = Math.pow(10, model.size_a + model.size_b * Math.log10(Math.max(1, protocol.tvl_usd)));
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const implied = Math.max(1, Math.round(sizeValue * growthMult * maturityMult));
  return { implied, sizeValue, growthPct, growthMult, maturityMult, age };
}

/** Launch odds for display: the category's token rate, shrunk toward the global rate. Never a multiplier. */
export function launchOdds(protocol: SnapshotProtocol, protocols: SnapshotProtocol[]): number {
  let live = 0;
  let total = 0;
  let catLive = 0;
  let catTotal = 0;
  for (const p of protocols) {
    total += 1;
    if (p.mcap_usd !== null) live += 1;
    if ((p.category ?? '') === (protocol.category ?? '')) {
      catTotal += 1;
      if (p.mcap_usd !== null) catLive += 1;
    }
  }
  const global = total === 0 ? 0 : live / total;
  const odds = catTotal === 0 ? global : (catLive + 5 * global) / (catTotal + 5);
  return Math.round(odds * 1000) / 1000;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** Gas for one transaction on a protocol's main chain, in whole dollars. */
export function gasPerTx(p: SnapshotProtocol): number {
  const chain = chainOf(p);
  if (chain === 'Ethereum') return 6;
  if (chain === 'Solana') return 1;
  const cheap = new Set([
    'Base', 'Arbitrum', 'Optimism', 'Polygon', 'BNB Chain', 'Avalanche', 'zkSync Era', 'Linea',
    'Scroll', 'Blast', 'Mantle', 'Mode', 'Fraxtal', 'Berachain', 'Sonic', 'Unichain', 'Sui',
    'Aptos', 'Near', 'Starknet', 'Abstract', 'Sei', 'Hyperliquid', 'BOB', 'Corn', 'Plume',
  ]);
  if (cheap.has(chain)) return 1;
  return 2;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('governance') || c.includes('dao')) return `Deposit $${capital} into ${name} on ${chain}, vote once, and keep the position open.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** Risk flags for one protocol, from its own record. */
export function riskFlags(p: SnapshotProtocol, age: number | null): string[] {
  const risks: string[] = [];
  if (p.change_7d !== null && p.change_7d <= -10) risks.push(`TVL fell ${Math.abs(p.change_7d).toFixed(1)}% in 7 days`);
  if (age === null) risks.push('listing date unknown: age is a guess');
  else if (age < 180) risks.push('young record: listed under 180 days ago');
  if (p.chains.length === 1) risks.push('single chain: no fallback if that chain stalls');
  if (p.tvl_usd < 10_000_000) risks.push('small TVL: thin liquidity');
  return risks;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a
 * time, ending in a costed verdict. The plan is derived from the protocol's
 * own record (category, chains, TVL, age), never from a hand-written list
 * of names. Cash cost counts gas only: the capital is returned when the
 * position is unwound, so it is not a cost.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, implied: number): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasPerTx(p);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const txs = 2 + weeks + 1;
  const cash = txs * gas;
  const minutes = 5 + 15 + weeks * 10 + 10 + 5;
  const hours = Math.round((minutes / 60) * 10) / 10;
  const action = actionFor(p, capital, chain);
  const risks = riskFlags(p, age);
  const riskNote = risks.length > 0 ? ` Watch: ${risks.join('; ')}.` : '';
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: `about $${gas} of gas for the first transaction on ${chain}`,
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${gas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week for ${weeks} weeks, such as a deposit, a borrow, a swap or a vote.`,
      cost: `about $${gas} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: `about $${gas} of gas to claim, and never pay to claim`,
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
    {
      text: `Verdict: ${txs} transactions cost about $${cash} in gas on ${chain} and ${hours} hours over ${hold} days, against an implied launch value of $${implied.toLocaleString('en-US')}. Farm it only if you would pay $${cash} and ${hours} hours for a shot at a share of that value.${riskNote}`,
      cost: `about $${cash} cash in all`,
      time: `${hours} hours over ${hold} days`,
    },
  ];
}

/** Total cash cost and hours of a farm plan, from the same numbers farmSteps uses. */
export function farmTotals(p: SnapshotProtocol, age: number | null): { cost: number; hours: number } {
  const hold = holdDaysFor(age);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const txs = 2 + weeks + 1;
  const minutes = 5 + 15 + weeks * 10 + 10 + 5;
  return { cost: txs * gasPerTx(p), hours: Math.round((minutes / 60) * 10) / 10 };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The model's constants with the size curve fitted on this snapshot. */
export function fitModel(snapshot: Snapshot): ModelConstants {
  const peers = peerSet(snapshot.protocols);
  const { a, b } = fitSizeCurve(peers);
  return { ...BASE, size_a: round4(a), size_b: round4(b), size_peers: peers.length };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every rankable pre-token protocol, watchlist or below it.
  // No cap by TVL: the board is the whole rankable set, strongest first.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const { implied, sizeValue, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, model);
    return { p, implied, sizeValue, growthPct, growthMult, maturityMult, age };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const totals = farmTotals(s.p, s.age);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      watchlist: snapshot.watchlist.includes(s.p.slug),
      age_days: s.age,
      implied_value_usd: s.implied,
      launch_odds: launchOdds(s.p, snapshot.protocols),
      farm_cost_usd: totals.cost,
      farm_hours: totals.hours,
      risks: riskFlags(s.p, s.age),
      model: {
        size_value_usd: Math.max(1, Math.round(s.sizeValue)),
        size_a: model.size_a,
        size_b: model.size_b,
        growth_pct: s.growthPct,
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        age_days: s.age,
      },
      farm_steps: farmSteps(s.p, s.age, s.implied).map(stepText),
    };
  });
}

/** The live-token protocols, by market cap, for the dashboard's Live token lane. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The protocols the integrity strip set aside, with their reasons. */
export function setAsideRows(snapshot: Snapshot): SetAsideRow[] {
  return snapshot.protocols
    .filter((p) => isPreToken(p) && !isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      reason: exclusionReason(p) ?? 'not ranked',
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    size_value_usd: row.model.size_value_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    launch_odds: row.launch_odds,
    watchlist: row.watchlist,
    farm_cost_usd: row.farm_cost_usd,
    farm_hours: row.farm_hours,
    risks: row.risks,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData; model: ModelConstants } {
  const model = fitModel(snapshot);
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const setAside = setAsideRows(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    live_size: live.length,
    set_aside_size: setAside.length,
    total_protocols: snapshot.protocols.length,
    validation: heldOutTests(snapshot.protocols),
    rows: board.map(radarRow),
    live,
    set_aside: setAside,
  };
  return { board, radar, model };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
