# IDX Macro & Commodity Brief

An automated **Indonesia Macro, Global Commodities & Multi-Sector IDX Intelligence Dashboard** powered by **Python**, **Gemini 2.5 Flash**, and **GitHub Actions** — zero server cost, auto-refreshed on market days.

**Live Dashboard:** https://radityavirzaa.github.io/idx-macro-brief/

## What It Tracks
- **Indonesia Macro & Global Commodities:** IHSG (`^JKSE`), USD/IDR (`IDR=X`), Gold (`GC=F`), WTI Crude Oil (`CL=F`), Copper (`HG=F`), Arabica Coffee (`KC=F`), and S&P 500 (`^GSPC`) with 30-day SVG sparklines.
- **Multi-Sector IDX Watchlist:** Tracks Indonesian equities across **Energy & Commodities** (`ANTM`, `INCO`, `ADRO`, `MEDC`), **Tech & Telco** (`TLKM`, `ISAT`, `GOTO`), **Consumer & Retail** (`ICBP`, `AMRT`), and **Financials** (`BBCA`, `BMRI`) — filterable by sector and sortable by 1D/1M performance.
- **AI Daily Macro Synthesis:** Summarizes market regime, commodity-to-IDX transmission, and sector rotation via Gemini 2.5 Flash (with deterministic quantitative fallback when no API key is set).
- **Live Indonesia Market & FX Headlines:** Pulled automatically from Google News RSS.

## Architecture
1. `fetch_market.py` pulls 30-day historical & spot series from Yahoo Finance v8 Chart API + Google News RSS, computes 1D/1M returns and sparklines, generates the AI brief, and writes `data/market_data.json`.
2. `.github/workflows/update-market.yml` runs automatically Monday–Friday at 17:30 WIB (post-IDX close) and commits refreshed JSON data.
3. Static GitHub Pages frontend (`index.html`, `app.js`, `styles.css`) renders the dashboard with zero backend latency.
