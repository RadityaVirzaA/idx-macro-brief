"""Fetch live Indonesia Macro, Global Commodities & Multi-Sector IDX data + AI Brief."""

from __future__ import annotations

import json
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

import requests

WIB = timezone(timedelta(hours=7))
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"}

MACRO_SYMBOLS = [
    {"symbol": "^JKSE", "label": "IHSG (IDX Composite)", "group": "Index", "unit": "pts"},
    {"symbol": "IDR=X", "label": "USD / IDR", "group": "FX", "unit": "IDR"},
    {"symbol": "GC=F", "label": "Gold (COMEX)", "group": "Commodity", "unit": "USD/oz"},
    {"symbol": "CL=F", "label": "WTI Crude Oil", "group": "Commodity", "unit": "USD/bbl"},
    {"symbol": "HG=F", "label": "Copper", "group": "Commodity", "unit": "USD/lb"},
    {"symbol": "KC=F", "label": "Arabica Coffee", "group": "Commodity", "unit": "USc/lb"},
    {"symbol": "^GSPC", "label": "S&P 500", "group": "Global", "unit": "pts"},
]

IDX_WATCHLIST = [
    {"symbol": "ANTM.JK", "name": "Aneka Tambang", "sector": "Energy & Commodities"},
    {"symbol": "INCO.JK", "name": "Vale Indonesia", "sector": "Energy & Commodities"},
    {"symbol": "ADRO.JK", "name": "Alamtri Resources", "sector": "Energy & Commodities"},
    {"symbol": "MEDC.JK", "name": "Medco Energi", "sector": "Energy & Commodities"},
    {"symbol": "TLKM.JK", "name": "Telkom Indonesia", "sector": "Tech & Telco"},
    {"symbol": "ISAT.JK", "name": "Indosat Ooredoo", "sector": "Tech & Telco"},
    {"symbol": "GOTO.JK", "name": "GoTo Gojek Tokopedia", "sector": "Tech & Telco"},
    {"symbol": "ICBP.JK", "name": "Indofood CBP", "sector": "Consumer & Retail"},
    {"symbol": "AMRT.JK", "name": "Sumber Alfaria (Alfamart)", "sector": "Consumer & Retail"},
    {"symbol": "BBCA.JK", "name": "Bank Central Asia", "sector": "Financials"},
    {"symbol": "BMRI.JK", "name": "Bank Mandiri", "sector": "Financials"},
]


def fetch_yahoo_chart(symbol: str) -> dict[str, Any] | None:
    url = f"https://query2.finance.yahoo.com/v8/finance/chart/{symbol}?range=1mo&interval=1d"
    try:
        r = requests.get(url, headers=HEADERS, timeout=15)
        if r.status_code != 200:
            return None
        res = r.json().get("chart", {}).get("result")
        if not res:
            return None
        item = res[0]
        meta = item.get("meta", {})
        closes_raw = item.get("indicators", {}).get("quote", [{}])[0].get("close", [])
        closes = [round(float(c), 2) for c in closes_raw if c is not None]
        if len(closes) < 2:
            return None

        price = float(meta.get("regularMarketPrice") or closes[-1])
        prev_close = float(closes[-2])
        first_close = float(closes[0])
        chg_1d = ((price - prev_close) / prev_close * 100.0) if prev_close else 0.0
        chg_1m = ((price - first_close) / first_close * 100.0) if first_close else 0.0

        return {
            "price": round(price, 2),
            "change_1d_pct": round(chg_1d, 2),
            "change_1m_pct": round(chg_1m, 2),
            "high_1m": round(max(closes), 2),
            "low_1m": round(min(closes), 2),
            "sparkline": closes[-20:],
            "currency": meta.get("currency", ""),
        }
    except Exception as exc:
        print(f"[WARN] Yahoo fetch failed for {symbol}: {exc}")
        return None


def fetch_market_headlines() -> list[dict[str, str]]:
    url = (
        "https://news.google.com/rss/search?"
        "q=(IHSG+OR+IDX+OR+komoditas+OR+rupiah+OR+saham+Indonesia)+when:5d&hl=id&gl=ID&ceid=ID:id"
    )
    headlines: list[dict[str, str]] = []
    try:
        r = requests.get(url, headers=HEADERS, timeout=15)
        if r.status_code != 200:
            return headlines
        root = ET.fromstring(r.content)
        for item in root.findall(".//item")[:8]:
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            pub = (item.findtext("pubDate") or "").strip()
            src_el = item.find("source")
            src = src_el.text.strip() if src_el is not None and src_el.text else "News"
            if title and link:
                headlines.append({"title": title, "url": link, "source": src, "pub_date": pub})
    except Exception as exc:
        print(f"[WARN] Headline fetch failed: {exc}")
    return headlines


def build_quantitative_brief(
    macro: list[dict[str, Any]], stocks: list[dict[str, Any]]
) -> dict[str, Any]:
    by_sym = {m["symbol"]: m for m in macro}
    ihsg = by_sym.get("^JKSE", {})
    usdidr = by_sym.get("IDR=X", {})
    gold = by_sym.get("GC=F", {})
    oil = by_sym.get("CL=F", {})

    ihsg_1d = ihsg.get("change_1d_pct", 0.0)
    ihsg_1m = ihsg.get("change_1m_pct", 0.0)
    fx_1m = usdidr.get("change_1m_pct", 0.0)

    if ihsg_1d >= 0.3 and ihsg_1m >= 0:
        regime = "Risk-On / Constructive"
    elif ihsg_1d <= -0.5:
        regime = "Cautious / Defensive"
    else:
        regime = "Mixed / Sector Rotation"

    sorted_1m = sorted(stocks, key=lambda x: x.get("change_1m_pct", 0), reverse=True)
    leaders = sorted_1m[:2]
    laggards = sorted_1m[-2:] if len(sorted_1m) >= 2 else []

    leader_str = ", ".join(f"{s['symbol'].replace('.JK', '')} ({s['change_1m_pct']:+.1f}% 1M)" for s in leaders)
    laggard_str = ", ".join(f"{s['symbol'].replace('.JK', '')} ({s['change_1m_pct']:+.1f}% 1M)" for s in laggards)

    bullets = [
        f"IHSG berada di {ihsg.get('price', 0):,.2f} ({ihsg_1d:+.2f}% harian, {ihsg_1m:+.2f}% 1 bulan) dengan kurs USD/IDR di Rp {usdidr.get('price', 0):,.0f} ({fx_1m:+.2f}% 1M).",
        f"Komoditas acuan: Emas di ${gold.get('price', 0):,.1f}/oz ({gold.get('change_1m_pct', 0):+.1f}% 1M) dan WTI Oil di ${oil.get('price', 0):,.2f}/bbl ({oil.get('change_1m_pct', 0):+.1f}% 1M) — langsung memengaruhi margin emiten tambang, energi, serta eksportir RI.",
        f"Rotasi watchlist IDX (1M): pemimpin penguatan di {leader_str}; sementara tekanan terbesar di {laggard_str}.",
    ]
    return {
        "mode": "quantitative-engine",
        "regime": regime,
        "summary": f"Pasar Indonesia bergerak {regime.lower()} dengan sorotan pada pergerakan komoditas global dan sensitivitas kurs USD/IDR.",
        "bullets": bullets,
    }


def generate_ai_brief(
    macro: list[dict[str, Any]], stocks: list[dict[str, Any]], headlines: list[dict[str, str]]
) -> dict[str, Any]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return build_quantitative_brief(macro, stocks)

    snapshot = {
        "macro": [{k: m[k] for k in ("label", "price", "change_1d_pct", "change_1m_pct")} for m in macro],
        "stocks": [{k: s[k] for k in ("symbol", "sector", "price", "change_1d_pct", "change_1m_pct")} for s in stocks],
        "headlines": [h["title"] for h in headlines[:5]],
    }
    prompt = f"""Kamu adalah analis makro & pasar modal Indonesia. Berdasarkan data pasar real-time berikut, buat ringkasan eksekutif berbahasa Indonesia (ringkas, objektif, non-promosi, bukan saran beli/jual).
Kembalikan HANYA JSON valid:
{{
  "regime": "<pilih satu: Risk-On / Constructive | Mixed / Sector Rotation | Commodity-Led | Cautious / Defensive>",
  "summary": "<1 kalimat inti kondisi pasar hari ini>",
  "bullets": ["<poin 1: IHSG & USD/IDR>", "<poin 2: Dampak komoditas ke emiten/ekspor RI>", "<poin 3: Sektor terkuat & hal yang perlu dipantau>"]
}}

Data:
{json.dumps(snapshot, ensure_ascii=False)}
"""
    try:
        endpoint = (
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
            f"?key={api_key}"
        )
        resp = requests.post(
            endpoint,
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"temperature": 0.25, "responseMimeType": "application/json"},
            },
            timeout=35,
        )
        resp.raise_for_status()
        txt = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
        txt = re.sub(r"^```json\s*|\s*```$", "", txt, flags=re.S).strip()
        parsed = json.loads(txt)
        parsed["mode"] = "gemini-2.5-flash"
        return parsed
    except Exception as exc:
        print(f"[WARN] Gemini brief failed ({exc}); using quantitative fallback.")
        return build_quantitative_brief(macro, stocks)


def main() -> None:
    macro_data = []
    for m in MACRO_SYMBOLS:
        d = fetch_yahoo_chart(m["symbol"])
        if d:
            macro_data.append({**m, **d})

    stock_data = []
    for s in IDX_WATCHLIST:
        d = fetch_yahoo_chart(s["symbol"])
        if d:
            stock_data.append({**s, **d})

    headlines = fetch_market_headlines()
    brief = generate_ai_brief(macro_data, stock_data, headlines)

    out_dir = Path(__file__).resolve().parent / "data"
    out_dir.mkdir(exist_ok=True)
    payload = {
        "updated_at_wib": datetime.now(WIB).strftime("%d %b %Y • %H:%M WIB"),
        "macro": macro_data,
        "stocks": stock_data,
        "headlines": headlines,
        "ai_brief": brief,
    }
    out_path = out_dir / "market_data.json"
    out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[OK] Saved {len(macro_data)} macro indicators, {len(stock_data)} IDX stocks, {len(headlines)} headlines to {out_path}")


if __name__ == "__main__":
    main()
