# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/xinxOK/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/xinxOK/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar (model radar-2): a pre-token protocol radar that ranks every rankable protocol in the sealed DefiLlama snapshot by implied launch value, each with a costed farm plan, in a static offline dashboard.

## The model

Implied value is fitted from the market's own record, not from a hand-kept list of names:

```
size value = 10 ^ (a + b x log10(TVL))          a, b fitted on the snapshot
implied    = round(size value x growth x maturity)
growth     = 1 + clamp(change_7d, -80, 200) / 100 x 0.5
maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age unknown: 365 days)
```

The size curve is a least-squares fit of log10(market cap) on log10(TVL) over the 119 live-token peers (market cap above zero, exchanges excluded), fitted from the snapshot at run time. Every term had to earn its place in two held-out tests (peers split by slug parity, fit on one half, predict the other; median |log10 error| against market cap):

| Term | Error, both halves | Baseline | Verdict |
| --- | --- | --- | --- |
| Fitted size curve | 0.569 / 0.525 | 0.699 / 0.675 (flat 0.25x) | Kept |
| Peer-median multiple per category | 0.879 / 0.781 | 0.699 / 0.675 | Rejected |
| Category token rate as launch odds | 0.226 / 0.256 | 0.210 / 0.247 (global rate) | Rejected |

Launch odds (a category's token rate shrunk toward the global rate) are shown per row as a signal, never multiplied into the value.

## Coverage

- **198 rows ranked**: the whole 40-protocol watchlist plus every rankable pre-token protocol below the floor. No TVL cap: the board is the whole rankable set.
- **416 live-token protocols** in the Live lane with their market caps: they already trade, so the market's own value is shown, never a model's.
- **144 protocols set aside** by the integrity strip (exchanges, bridges, liquid staking/restaking, versioned names, wrapped/staked products of tokens that already trade), each shown with its reason.
- All **758** protocols in the snapshot are accounted for; none is silently dropped.

## The dashboard

A static page (no network, no framework): a sortable, filterable board (search, category, chain, minimum TVL, watchlist-only), a detail view for every protocol with the value breakdown and its 7-step farm plan, a model sandbox that re-ranks the board live, and the methodology with the held-out tests. Each farm plan is costed: chain-aware gas, capital tier, hold days, total cash cost and hours, and a verdict step.

## Run it

Node 22 or later, standard library only, no install, no network:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Run it twice: the two runs write byte-identical output.

To see the dashboard, open `out/dashboard/index.html` in a browser (it reads `out/data.js` beside it). Screenshots in `screenshots/` are the dashboard rendered at 1440x800: the board, a protocol's detail view, and the watchlist-only filtered view.

## Files

- `main.ts` — entrypoint: reads the snapshot, writes the board, data, dashboard, screenshots and dossier
- `lib/model.ts` — the radar-2 model, the integrity strip, the farm plans, the held-out tests
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`)
- `screenshots/` — the board, the detail view, the filtered view

Implied value is the model's claim about what a launch would be worth if a protocol's record stayed as the snapshot shows it — not a prediction that a token will launch, and not financial advice. A protocol records no token, never that it has none.

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards
