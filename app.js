// IDX Macro & Commodity Brief — Ramp-inspired renderer with Sector Rotation chart & Stock Detail Drawer

let marketData = null;
let activeSector = "All";
let sortKey = "change_1m_pct";
let sortAsc = false;

const $ = (id) => document.getElementById(id);

function renderSparkline(points, isUp, width = 84, height = 24, strokeWidth = 1.7) {
  if (!points || points.length < 2) return "";
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points
    .map((v, i) => {
      const x = ((i / (points.length - 1)) * (width - 4) + 2).toFixed(1);
      const y = (height - 3 - ((v - min) / span) * (height - 6)).toFixed(1);
      return `${x},${y}`;
    })
    .join(" ");
  const color = isUp ? "#15803d" : "#b91c1c";
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none">
    <polyline points="${coords}" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function fmtNum(val, unit = "") {
  if (val == null) return "—";
  if (unit === "IDR" || unit === "pts") {
    return val.toLocaleString("id-ID", { maximumFractionDigits: unit === "IDR" ? 0 : 2 });
  }
  return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtPct(v) {
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function calcVolatility(points) {
  if (!points || points.length < 3) return 0;
  const rets = [];
  for (let i = 1; i < points.length; i++) {
    if (points[i - 1]) rets.push((points[i] - points[i - 1]) / points[i - 1]);
  }
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, r) => a + (r - mean) ** 2, 0) / rets.length;
  return Math.sqrt(variance) * 100;
}

function renderMacro(macro) {
  $("macroGrid").innerHTML = macro
    .map((m) => {
      const c1d = m.change_1d_pct >= 0 ? "pos" : "neg";
      const c1m = m.change_1m_pct >= 0 ? "pos" : "neg";
      const prefix = m.unit === "IDR" ? "Rp " : m.unit.startsWith("USD") ? "$" : "";
      return `
        <div class="macro-cell">
          <div class="macro-label">${m.label}</div>
          <div class="macro-price">${prefix}${fmtNum(m.price, m.unit)}</div>
          <div class="macro-delta">
            <span class="${c1d}">1D ${fmtPct(m.change_1d_pct)}</span>
            <span class="${c1m}">1M ${fmtPct(m.change_1m_pct)}</span>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderBrief(brief) {
  if (!brief) return;
  $("regimeBadge").textContent = brief.regime || "Market";
  $("briefSummary").textContent = brief.summary || "";
  $("briefBullets").innerHTML = (brief.bullets || []).map((b) => `<li>${b}</li>`).join("");
}

function renderSectorBars(stocks) {
  const groups = {};
  stocks.forEach((s) => {
    if (!groups[s.sector]) groups[s.sector] = [];
    groups[s.sector].push(s.change_1m_pct);
  });
  const rows = Object.entries(groups)
    .map(([sector, vals]) => ({
      sector,
      avg: vals.reduce((a, b) => a + b, 0) / vals.length,
    }))
    .sort((a, b) => b.avg - a.avg);

  const maxAbs = Math.max(...rows.map((r) => Math.abs(r.avg)), 1);
  $("sectorBars").innerHTML = rows
    .map((r) => {
      const pctWidth = Math.max(8, (Math.abs(r.avg) / maxAbs) * 100);
      const cls = r.avg >= 0 ? "pos" : "neg";
      const fill = r.avg >= 0 ? "#15803d" : "#b91c1c";
      return `
        <div class="sbar-row">
          <span class="sbar-name">${r.sector}</span>
          <span class="sbar-val ${cls}">${fmtPct(r.avg)}</span>
          <div class="sbar-track"><div class="sbar-fill" style="width:${pctWidth}%;background:${fill};"></div></div>
        </div>
      `;
    })
    .join("");
}

function renderSectorChips(stocks) {
  const sectors = ["All", ...Array.from(new Set(stocks.map((s) => s.sector)))];
  $("sectorChips").innerHTML = sectors
    .map((sec) => `<button class="chip ${sec === activeSector ? "active" : ""}" data-sec="${sec}">${sec}</button>`)
    .join("");
  document.querySelectorAll("#sectorChips .chip").forEach((btn) => {
    btn.onclick = () => {
      activeSector = btn.dataset.sec;
      renderSectorChips(stocks);
      renderStocks();
    };
  });
}

function openDrawer(stock) {
  const code = stock.symbol.replace(".JK", "");
  const c1d = stock.change_1d_pct >= 0 ? "pos" : "neg";
  const c1m = stock.change_1m_pct >= 0 ? "pos" : "neg";
  const high = stock.high_1m || stock.price;
  const low = stock.low_1m || stock.price;
  const rangePos = high > low ? Math.min(100, Math.max(0, ((stock.price - low) / (high - low)) * 100)) : 50;
  const fromHigh = high ? ((stock.price - high) / high) * 100 : 0;
  const vol = calcVolatility(stock.sparkline);

  $("stockDrawer").innerHTML = `
    <div class="drawer-top">
      <div>
        <div class="drawer-ticker">${code}</div>
        <div class="drawer-name">${stock.name} · ${stock.sector}</div>
      </div>
      <button class="close-btn" id="closeDrawerBtn">Close</button>
    </div>

    <div>
      <div class="drawer-price">Rp ${Math.round(stock.price).toLocaleString("id-ID")}</div>
      <div class="mono" style="font-size:0.84rem;margin-top:4px;display:flex;gap:14px;">
        <span class="${c1d}">1D ${fmtPct(stock.change_1d_pct)}</span>
        <span class="${c1m}">1M ${fmtPct(stock.change_1m_pct)}</span>
      </div>
    </div>

    <div style="background:var(--stone);border:1px solid var(--line);border-radius:8px;padding:14px;">
      <div style="font-size:0.74rem;color:var(--muted);margin-bottom:8px;">30-Day Price Trend</div>
      ${renderSparkline(stock.sparkline, stock.change_1m_pct >= 0, 340, 86, 2.2)}
    </div>

    <div>
      <div style="display:flex;justify-content:space-between;font-size:0.74rem;color:var(--muted);">
        <span>30D Low: Rp ${Math.round(low).toLocaleString("id-ID")}</span>
        <span>30D High: Rp ${Math.round(high).toLocaleString("id-ID")}</span>
      </div>
      <div class="range-bar"><div class="range-pin" style="left:${rangePos.toFixed(1)}%;"></div></div>
    </div>

    <div class="drawer-metrics">
      <div>
        <div class="dm-k">Distance from 30D High</div>
        <div class="dm-v ${fromHigh >= -2 ? "pos" : "neg"}">${fmtPct(fromHigh)}</div>
      </div>
      <div>
        <div class="dm-k">Daily Volatility (20D)</div>
        <div class="dm-v">${vol.toFixed(2)}%</div>
      </div>
      <div>
        <div class="dm-k">Range Position</div>
        <div class="dm-v">${rangePos.toFixed(0)}th pct</div>
      </div>
      <div>
        <div class="dm-k">Exchange</div>
        <div class="dm-v">IDX (Jakarta)</div>
      </div>
    </div>

    <a class="tv-btn" href="https://www.tradingview.com/chart/?symbol=IDX%3A${code}" target="_blank" rel="noopener">
      Open ${code} on TradingView →
    </a>
  `;

  $("drawerBackdrop").classList.add("open");
  $("stockDrawer").classList.add("open");
  $("stockDrawer").setAttribute("aria-hidden", "false");
  $("closeDrawerBtn").onclick = closeDrawer;
}

function closeDrawer() {
  $("drawerBackdrop").classList.remove("open");
  $("stockDrawer").classList.remove("open");
  $("stockDrawer").setAttribute("aria-hidden", "true");
}

function renderStocks() {
  if (!marketData) return;
  const q = ($("stockSearch").value || "").trim().toLowerCase();
  const rows = marketData.stocks
    .filter((s) => {
      const matchSec = activeSector === "All" || s.sector === activeSector;
      const matchQ = !q || s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
      return matchSec && matchQ;
    })
    .sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "string") return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      return sortAsc ? av - bv : bv - av;
    });

  $("stockBody").innerHTML = rows
    .map((s) => {
      const code = s.symbol.replace(".JK", "");
      const c1d = s.change_1d_pct >= 0 ? "pos" : "neg";
      const c1m = s.change_1m_pct >= 0 ? "pos" : "neg";
      return `
        <tr data-sym="${s.symbol}">
          <td>
            <div class="ticker">${code}</div>
            <div class="co-name">${s.name}</div>
          </td>
          <td><span class="sector-text">${s.sector}</span></td>
          <td class="mono">Rp ${Math.round(s.price).toLocaleString("id-ID")}</td>
          <td class="mono ${c1d}">${fmtPct(s.change_1d_pct)}</td>
          <td class="mono ${c1m}">${fmtPct(s.change_1m_pct)}</td>
          <td>${renderSparkline(s.sparkline, s.change_1m_pct >= 0)}</td>
        </tr>
      `;
    })
    .join("");

  document.querySelectorAll("#stockBody tr").forEach((tr) => {
    tr.onclick = () => {
      const st = marketData.stocks.find((x) => x.symbol === tr.dataset.sym);
      if (st) openDrawer(st);
    };
  });
}

function renderNews(headlines) {
  $("newsList").innerHTML = (headlines || [])
    .slice(0, 7)
    .map(
      (h) => `
      <a class="news-item" href="${h.url}" target="_blank" rel="noopener">
        <div class="news-title">${h.title}</div>
        <div class="news-meta">${h.source} · ${(h.pub_date || "").slice(5, 16)}</div>
      </a>`
    )
    .join("");
}

async function init() {
  try {
    const res = await fetch("data/market_data.json", { cache: "no-store" });
    marketData = await res.json();
    $("updatedAt").textContent = `Updated ${marketData.updated_at_wib || "Today"}`;
    renderMacro(marketData.macro || []);
    renderBrief(marketData.ai_brief);
    renderSectorBars(marketData.stocks || []);
    renderSectorChips(marketData.stocks || []);
    renderStocks();
    renderNews(marketData.headlines || []);
  } catch (_) {
    $("briefSummary").textContent = "Unable to load market_data.json.";
  }
}

document.querySelectorAll("th[data-sort]").forEach((th) => {
  th.addEventListener("click", () => {
    const key = th.dataset.sort;
    if (sortKey === key) sortAsc = !sortAsc;
    else {
      sortKey = key;
      sortAsc = key === "symbol";
    }
    renderStocks();
  });
});

$("stockSearch").addEventListener("input", renderStocks);
$("drawerBackdrop").addEventListener("click", closeDrawer);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });

init();
