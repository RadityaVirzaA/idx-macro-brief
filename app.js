// IDX Macro & Commodity Brief — Client-side renderer with SVG sparklines, sector filters & sorting

let marketData = null;
let activeSector = "All";
let sortKey = "change_1m_pct";
let sortAsc = false;

const $ = (id) => document.getElementById(id);

function renderSparkline(points, isUp, width = 92, height = 26) {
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
  const color = isUp ? "#34d399" : "#f87171";
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none">
    <polyline points="${coords}" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function fmtNum(val, unit = "") {
  if (val === null || val === undefined) return "-";
  if (unit === "IDR" || unit === "pts") {
    return val.toLocaleString("id-ID", { maximumFractionDigits: unit === "IDR" ? 0 : 2 });
  }
  return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtPct(v) {
  const sign = v >= 0 ? "+" : "";
  return `${sign}${v.toFixed(2)}%`;
}

function renderMacro(macro) {
  $("macroGrid").innerHTML = macro
    .map((m) => {
      const cls1d = m.change_1d_pct >= 0 ? "pos" : "neg";
      const cls1m = m.change_1m_pct >= 0 ? "pos" : "neg";
      const prefix = m.unit === "IDR" ? "Rp " : m.unit.startsWith("USD") ? "$" : "";
      return `
        <div class="macro-card">
          <div class="macro-top">
            <span class="macro-label">${m.label}</span>
            <span class="macro-tag">${m.group}</span>
          </div>
          <div class="macro-price">${prefix}${fmtNum(m.price, m.unit)}</div>
          <div class="macro-chg">
            <span class="${cls1d}">1D ${fmtPct(m.change_1d_pct)}</span>
            <span class="${cls1m}">1M ${fmtPct(m.change_1m_pct)}</span>
          </div>
          <div>${renderSparkline(m.sparkline, m.change_1m_pct >= 0, 150, 28)}</div>
        </div>
      `;
    })
    .join("");
}

function renderBrief(brief) {
  if (!brief) return;
  $("regimeBadge").textContent = `${brief.regime} • ${brief.mode}`;
  $("briefSummary").textContent = brief.summary || "";
  $("briefBullets").innerHTML = (brief.bullets || []).map((b) => `<li>${b}</li>`).join("");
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

function renderStocks() {
  if (!marketData) return;
  const q = ($("stockSearch").value || "").trim().toLowerCase();
  let rows = marketData.stocks.filter((s) => {
    const matchSec = activeSector === "All" || s.sector === activeSector;
    const matchQ = !q || s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
    return matchSec && matchQ;
  });

  rows.sort((a, b) => {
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
        <tr>
          <td>
            <div class="ticker">${code}</div>
            <div class="co-name">${s.name}</div>
          </td>
          <td><span class="sector-pill">${s.sector}</span></td>
          <td>Rp ${Math.round(s.price).toLocaleString("id-ID")}</td>
          <td class="${c1d}" style="font-family:'JetBrains Mono',monospace;">${fmtPct(s.change_1d_pct)}</td>
          <td class="${c1m}" style="font-family:'JetBrains Mono',monospace;">${fmtPct(s.change_1m_pct)}</td>
          <td>${renderSparkline(s.sparkline, s.change_1m_pct >= 0)}</td>
        </tr>
      `;
    })
    .join("");
}

function renderNews(headlines) {
  $("newsList").innerHTML = (headlines || [])
    .map(
      (h) => `
      <a class="news-item" href="${h.url}" target="_blank" rel="noopener">
        <div class="news-title">${h.title}</div>
        <div class="news-meta">${h.source} • ${(h.pub_date || "").slice(0, 16)}</div>
      </a>`
    )
    .join("");
}

async function init() {
  try {
    const res = await fetch("data/market_data.json", { cache: "no-store" });
    marketData = await res.json();
    $("updatedAt").textContent = marketData.updated_at_wib || "Today";
    renderMacro(marketData.macro || []);
    renderBrief(marketData.ai_brief);
    renderSectorChips(marketData.stocks || []);
    renderStocks();
    renderNews(marketData.headlines || []);
  } catch (err) {
    $("briefSummary").textContent = "Failed to load market_data.json.";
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
init();
