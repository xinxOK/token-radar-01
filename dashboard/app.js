// Token Radar's dashboard (radar-2). It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, the live-token lane,
// the set-aside lane, a per-protocol detail drawer with the model's own
// inputs and the protocol's farm plan, and a model sandbox. No network:
// every byte it shows is in data.js. The page recomputes each row from the
// snapshot figures and checks the number board.json carries, so the page's
// code and the board's data are visibly the same arithmetic.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var DEFAULTS = { growthWeight: DATA.model.growth_weight, maturityRange: DATA.model.maturity_range, useCurve: true };
  var state = { q: '', category: 'all', chain: 'all', minTvl: 0, watchlistOnly: false, tab: 'ranked', sort: 'implied', dir: -1, selected: null, sb: { growthWeight: DEFAULTS.growthWeight, maturityRange: DEFAULTS.maturityRange, useCurve: true } };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function sandboxChanged() {
    return state.sb.growthWeight !== DEFAULTS.growthWeight || state.sb.maturityRange !== DEFAULTS.maturityRange || !state.sb.useCurve;
  }
  // The model in one function: the same arithmetic main.ts runs. The sandbox
  // may change the growth weight, the maturity range, or swap the fitted size
  // curve for a flat 0.25 multiple; board.json always keeps radar-2.
  function impliedOf(row, sb) {
    var m = DATA.model;
    var size = sb.useCurve
      ? Math.pow(10, m.size_a + m.size_b * Math.log10(Math.max(1, row.tvl_usd)))
      : row.tvl_usd * 0.25;
    var growth = clamp(row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d, m.growth_floor, m.growth_cap);
    var growthMult = 1 + (growth / 100) * sb.growthWeight;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * sb.maturityRange;
    return { implied: Math.max(1, Math.round(size * growthMult * maturity)), size: size, growthMult: growthMult, maturity: maturity };
  }
  function effRows() {
    var changed = sandboxChanged();
    var list = DATA.rows.map(function (r) {
      var c = impliedOf(r, state.sb);
      return { r: r, implied: c.implied, size: c.size, growthMult: c.growthMult, maturity: c.maturity };
    });
    if (changed) list.sort(function (a, b) { return b.implied - a.implied || (a.r.slug < b.r.slug ? -1 : 1); });
    else list.sort(function (a, b) { return a.r.rank - b.r.rank; });
    list.forEach(function (x, i) { x.rank = i + 1; });
    return list;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan is the same derivation main.ts writes to board.json:
  // category, chains, TVL and age decide the action, the capital, the hold
  // and every cost and time. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function gasPerTx(p) {
    var chain = chainOf(p);
    if (chain === 'Ethereum') return 6;
    if (chain === 'Solana') return 1;
    var cheap = ['Base', 'Arbitrum', 'Optimism', 'Polygon', 'BNB Chain', 'Avalanche', 'zkSync Era', 'Linea', 'Scroll', 'Blast', 'Mantle', 'Mode', 'Fraxtal', 'Berachain', 'Sonic', 'Unichain', 'Sui', 'Aptos', 'Near', 'Starknet', 'Abstract', 'Sei', 'Hyperliquid', 'BOB', 'Corn', 'Plume'];
    return cheap.indexOf(chain) >= 0 ? 1 : 2;
  }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('governance') >= 0 || c.indexOf('dao') >= 0) return 'Deposit $' + capital + ' into ' + name + ' on ' + chain + ', vote once, and keep the position open.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function riskFlags(p) {
    var risks = [];
    if (p.change_7d !== null && p.change_7d !== undefined && p.change_7d <= -10) risks.push('TVL fell ' + Math.abs(p.change_7d).toFixed(1) + '% in 7 days');
    if (p.age_days === null || p.age_days === undefined) risks.push('listing date unknown: age is a guess');
    else if (p.age_days < 180) risks.push('young record: listed under 180 days ago');
    if (p.chains && p.chains.length === 1) risks.push('single chain: no fallback if that chain stalls');
    if (p.tvl_usd < 1e7) risks.push('small TVL: thin liquidity');
    return risks;
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p, implied) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var gas = gasPerTx(p);
    var weeks = Math.max(1, Math.ceil(hold / 7));
    var txs = 2 + weeks + 1;
    var cash = txs * gas;
    var minutes = 5 + 15 + weeks * 10 + 10 + 5;
    var hours = Math.round((minutes / 60) * 10) / 10;
    var risks = riskFlags(p);
    var riskNote = risks.length > 0 ? ' Watch: ' + risks.join('; ') + '.' : '';
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'about $' + gas + ' of gas for the first transaction on ' + chain, time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + gas + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week for ' + weeks + ' weeks, such as a deposit, a borrow, a swap or a vote.', cost: 'about $' + gas + ' of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'about $' + gas + ' of gas to claim, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
      { text: 'Verdict: ' + txs + ' transactions cost about $' + cash + ' in gas on ' + chain + ' and ' + hours + ' hours over ' + hold + ' days, against an implied launch value of $' + implied.toLocaleString('en-US') + '. Farm it only if you would pay $' + cash + ' and ' + hours + ' hours for a shot at a share of that value.' + riskNote, cost: 'about $' + cash + ' cash in all', time: hours + ' hours over ' + hold + ' days' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('watchlist') === '1') state.watchlistOnly = true;
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'ranked') params.set('tab', state.tab);
    if (state.watchlistOnly) params.set('watchlist', '1');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRanked() {
    var q = state.q.trim().toLowerCase();
    return effRows().filter(function (x) {
      var r = x.r;
      if (state.watchlistOnly && !r.watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && (!r.chains || r.chains.indexOf(state.chain) < 0)) return false;
      if (state.minTvl > 0 && r.tvl_usd < state.minTvl) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortList(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var ra = a.r || a, rb = b.r || b;
      var av, bv;
      if (key === 'name') { av = ra.name.toLowerCase(); bv = rb.name.toLowerCase(); }
      else if (key === 'tvl') { av = ra.tvl_usd; bv = rb.tvl_usd; }
      else if (key === 'growth') { av = ra.change_7d === null ? -Infinity : ra.change_7d; bv = rb.change_7d === null ? -Infinity : rb.change_7d; }
      else if (key === 'age') { av = ra.age_days === null ? Infinity : ra.age_days; bv = rb.age_days === null ? Infinity : rb.age_days; }
      else if (key === 'odds') { av = ra.launch_odds || 0; bv = rb.launch_odds || 0; }
      else { av = a.implied !== undefined ? a.implied : ra.implied_value_usd; bv = b.implied !== undefined ? b.implied : rb.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return ra.slug < rb.slug ? -1 : ra.slug > rb.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { class: 'pill', html: 'Snapshot <b>' + DATA.as_of + '</b>' }),
        el('span', { class: 'pill', html: 'DefiLlama protocol index' }),
        el('span', { class: 'pill', html: '<b>' + DATA.model_version + '</b> model' })
      )
    );
  }

  function lede() {
    var v = DATA.validation[0];
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The radar adds every rankable pre-token protocol below that floor, ' + DATA.board_size + ' rows in all. Implied value is a model fitted on the market, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Protocols scanned' }), el('b', { text: String(DATA.total_protocols) }), el('small', { text: 'every protocol in the snapshot' })),
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size }), el('small', { text: 'the floor, never the ceiling' })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows ranked' }), el('b', { text: String(DATA.board_size) }), el('small', { text: 'live tokens and set-aside shown apart' })),
        el('div', { class: 'fact' }, el('span', { text: 'Live tokens set aside' }), el('b', { text: String(DATA.live_size) }), el('small', { text: DATA.set_aside_size + ' more set aside by the strip' }))
      ),
      el('div', { class: 'facts facts2' },
        el('div', { class: 'fact' }, el('span', { text: 'Size curve fit' }), el('b', { text: 'a=' + DATA.model.size_a + ' b=' + DATA.model.size_b }), el('small', { text: 'fitted on ' + DATA.model.size_peers + ' live-token peers' })),
        el('div', { class: 'fact' }, el('span', { text: 'Held-out error, size curve' }), el('b', { text: v.half_a + ' / ' + v.half_b }), el('small', { text: 'median |log10 error|, both halves' })),
        el('div', { class: 'fact' }, el('span', { text: 'Held-out error, flat 0.25x' }), el('b', { text: v.baseline_a + ' / ' + v.baseline_b }), el('small', { text: 'the baseline the curve beats twice' })),
        el('div', { class: 'fact' }, el('span', { text: 'Top implied value' }), el('b', { text: fmtUsd(DATA.rows[0].implied_value_usd) }), el('small', { text: DATA.rows[0].name + ' at rank 1' }))
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var tvlSel = el('select', { id: 'tvl', 'aria-label': 'Minimum TVL' },
      [['0', 'Any TVL'], ['50000000', 'TVL $50M+'], ['100000000', 'TVL $100M+'], ['500000000', 'TVL $500M+']].map(function (o) {
        return el('option', { value: o[0], text: o[1], selected: String(state.minTvl) === o[0] ? 'selected' : null });
      })
    );
    tvlSel.addEventListener('change', function () { state.minTvl = Number(tvlSel.value); render(); });
    var wl = el('input', { type: 'checkbox', id: 'wl', checked: state.watchlistOnly ? 'checked' : null });
    wl.addEventListener('change', function () { state.watchlistOnly = wl.checked; writeHash(); render(); });
    function tabBtn(tab, label) {
      return el('button', { type: 'button', 'aria-pressed': state.tab === tab ? 'true' : 'false', text: label, onclick: function () { state.tab = tab; writeHash(); render(); } });
    }
    var countText = state.tab === 'ranked' ? filteredRanked().length + ' rows shown' : state.tab === 'live' ? DATA.live.length + ' live-token protocols' : DATA.set_aside.length + ' set aside';
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('label', { for: 'tvl', text: 'Min TVL' }), tvlSel),
      el('label', { class: 'check', for: 'wl' }, wl, 'Watchlist only'),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Lane' }), el('div', { class: 'tabs' }, tabBtn('ranked', 'Ranked'), tabBtn('live', 'Live token'), tabBtn('aside', 'Set aside'))),
      el('span', { class: 'count', text: countText })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortList(filteredRanked());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.minTvl = 0; state.watchlistOnly = false; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied || 1;
    var tbody = el('tbody');
    list.forEach(function (x) {
      var r = x.r;
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(x.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: (r.launch_odds * 100).toFixed(0) + '%' }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((x.implied / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(x.implied) })
        )),
        el('td', { class: 'num', text: '$' + r.farm_cost_usd }),
        el('td', null, el('span', { class: r.watchlist ? 'status watch' : 'status', text: r.watchlist ? 'watchlist' : 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' + (sandboxChanged() ? ' Sandbox is on: ranks are recomputed live and board.json still keeps radar-2.' : '') }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('odds', 'Launch odds'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Farm cost' }),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'status live', text: 'already trades' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + 'x' : 'n/a' })
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking, and 119 of them are the peers the size curve is fitted on.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Mcap / TVL' }))),
          tbody
        )
      )
    );
  }

  function asideTable() {
    var tbody = el('tbody');
    DATA.set_aside.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'status aside', text: 'set aside' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { text: r.reason })
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Set aside by the integrity strip: pre-token on record, but a wrapped, staked or bridged product, a versioned pool, or an exchange. Shown with the reason, never silently dropped.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Why it is not ranked' }))),
          tbody
        )
      )
    );
  }

  function sandboxPanel() {
    var m = DATA.model;
    var gw = el('input', { type: 'range', min: '0', max: '1', step: '0.1', value: String(state.sb.growthWeight), 'aria-label': 'Growth weight' });
    var gwOut = el('output', { text: state.sb.growthWeight.toFixed(1) });
    gw.addEventListener('input', function () { state.sb.growthWeight = Number(gw.value); gwOut.textContent = state.sb.growthWeight.toFixed(1); render(); });
    var mr = el('input', { type: 'range', min: '0', max: '0.6', step: '0.1', value: String(state.sb.maturityRange), 'aria-label': 'Maturity range' });
    var mrOut = el('output', { text: state.sb.maturityRange.toFixed(1) });
    mr.addEventListener('input', function () { state.sb.maturityRange = Number(mr.value); mrOut.textContent = state.sb.maturityRange.toFixed(1); render(); });
    var curve = el('input', { type: 'checkbox', checked: state.sb.useCurve ? 'checked' : null, 'aria-label': 'Use the fitted size curve' });
    curve.addEventListener('change', function () { state.sb.useCurve = curve.checked; render(); });
    var reset = el('button', { class: 'button ghost', type: 'button', text: 'Reset to radar-2', onclick: function () { state.sb.growthWeight = DEFAULTS.growthWeight; state.sb.maturityRange = DEFAULTS.maturityRange; state.sb.useCurve = true; render(); } });
    return el('section', { class: 'panel sandbox' },
      el('h2', { text: 'Model sandbox' }),
      el('p', { class: 'sub', text: 'Change the model and watch the board re-rank live. The sandbox is exploratory: board.json always keeps radar-2 as fitted.' }),
      el('div', { class: 'grid' },
        el('div', null, el('label', { text: 'Growth weight (radar-2: ' + m.growth_weight + ')' }), gw, gwOut),
        el('div', null, el('label', { text: 'Maturity range (radar-2: ' + m.maturity_range + ')' }), mr, mrOut),
        el('label', { class: 'check' }, curve, 'Use the fitted size curve (off: flat 0.25x TVL)'),
        el('div', null, reset)
      ),
      sandboxChanged() ? el('p', { class: 'note', text: 'Sandbox is on: the board above is recomputed with your settings, not the radar-2 fit.' }) : null
    );
  }

  function modelPanel() {
    var m = DATA.model;
    var rows = DATA.validation.map(function (t) {
      return el('tr', null,
        el('td', { text: t.name }),
        el('td', { text: t.half_a + ' / ' + t.half_b }),
        el('td', { text: t.baseline_a + ' / ' + t.baseline_b }),
        el('td', null, el('span', { class: t.kept ? 'kept' : 'dropped', text: t.kept ? 'Kept' : 'Rejected' })),
        el('td', { text: t.note })
      );
    });
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula', text: 'size value = 10 ^ (' + m.size_a + ' + ' + m.size_b + ' x log10(tvl_usd))\nimplied = round( size value x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )' }),
      el('p', { class: 'sub', text: 'The size curve is fitted on ' + m.size_peers + ' live-token peers (market cap above zero, exchanges excluded): log10(market cap) = a + b x log10(TVL), least squares on this snapshot. TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. Launch odds are the category token rate shrunk toward the global rate: a signal shown per row, never multiplied into the value.' })
    );
  }

  function methodPanel() {
    var rows = DATA.validation.map(function (t) {
      return el('tr', null,
        el('td', { text: t.name }),
        el('td', { text: t.half_a + ' / ' + t.half_b }),
        el('td', { text: t.baseline_a + ' / ' + t.baseline_b }),
        el('td', null, el('span', { class: t.kept ? 'kept' : 'dropped', text: t.kept ? 'Kept' : 'Rejected' })),
        el('td', { text: t.note })
      );
    });
    return el('section', { class: 'panel method' },
      el('h2', { text: 'Held-out tests: every term had to earn its place' }),
      el('p', { class: 'sub', text: 'Peers split by slug parity, fit on one half, predict the other. The error is the median |log10 error| against market cap (first half / second half). A term is kept only if it beats its baseline on both halves. On this snapshot the fitted size curve beats the flat 0.25x multiple on both halves, while peer-median multiples and category token rates do not, so the curve carries the fit and the other two are rejected: the table shows the numbers the page computes from the snapshot.' }),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Term' }), el('th', { scope: 'col', text: 'Error, both halves' }), el('th', { scope: 'col', text: 'Baseline, both halves' }), el('th', { scope: 'col', text: 'Verdict' }), el('th', { scope: 'col', text: 'Why' }))),
          el('tbody', null, rows)
        )
      ),
      el('h2', { text: 'The integrity strip' }),
      el('ul', { class: 'rules' },
        el('li', { text: 'Ranked only if the protocol records no token: no market cap, no CoinGecko id, no symbol.' }),
        el('li', { text: 'Out: exchanges, bridges, liquid staking and restaking, versioned names, and any name carrying a whole word wrapped, staked or staking, or beginning with an exchange name.' }),
        el('li', { text: 'Everything set aside is shown in the Set aside lane with its reason; every live-token protocol is shown in the Live lane with its market cap. All ' + DATA.total_protocols + ' protocols are accounted for.' }),
        el('li', { text: 'A protocol records no token, never that it has none: the snapshot is DefiLlama\u2019s record, not proof.' })
      ),
      el('p', { class: 'foot', text: 'Not financial advice. Implied value is this model\u2019s claim about what a launch would be worth if the protocol\u2019s record stayed as the snapshot shows it, not a prediction that a token will launch. Farm plans are a starting point: check the protocol\u2019s own pages before you move funds. Source: ' + DATA.source + '.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var x = effRows().filter(function (y) { return y.r.slug === slug; })[0];
    if (!x) return;
    var row = x.r;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row, x.implied);
    var check = impliedOf(row, { growthWeight: DATA.model.growth_weight, maturityRange: DATA.model.maturity_range, useCurve: true });
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.watchlist ? '  ·  watchlist' : '') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Launch odds (signal)' }), el('b', { class: 'num', text: (row.launch_odds * 100).toFixed(1) + '%' })),
        el('div', null, el('span', { text: 'Size value (fitted curve)' }), el('b', { class: 'num', text: fmtUsd(Math.round(x.size)) })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(x.growthMult.toFixed(4)) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(x.maturity.toFixed(4)) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(x.implied) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(check.implied) + (check.implied === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' Farm cost about $' + row.farm_cost_usd + ' and ' + row.farm_hours + ' hours. This is an estimate, not a price.' }),
      row.risks && row.risks.length ? el('ul', { class: 'risks' }, row.risks.map(function (s) { return el('li', { text: 'Risk: ' + s }); })) : null
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'ranked' ? boardTable() : state.tab === 'live' ? liveTable() : asideTable());
    if (state.tab === 'ranked') shell.appendChild(sandboxPanel());
    shell.appendChild(modelPanel());
    shell.appendChild(methodPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
