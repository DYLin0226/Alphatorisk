"""
Alphatorisk – Financial Risk Visualization
Generates a multi-panel risk dashboard and saves it as risk_dashboard.png
"""

import math
import random

try:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import matplotlib.patches as mpatches
    import matplotlib.gridspec as gridspec
    from matplotlib.colors import LinearSegmentedColormap
    HAS_MATPLOTLIB = True
except ImportError:
    HAS_MATPLOTLIB = False


# ── reproducible data generation ──────────────────────────────────────────────

random.seed(42)

def _gbm(n: int, mu: float = 0.0005, sigma: float = 0.012, s0: float = 100.0):
    """Geometric Brownian Motion price series."""
    prices = [s0]
    for _ in range(n - 1):
        z = random.gauss(0, 1)
        prices.append(prices[-1] * math.exp(mu - 0.5 * sigma ** 2 + sigma * z))
    return prices


def _returns(prices):
    return [(prices[i] / prices[i - 1] - 1) for i in range(1, len(prices))]


def _rolling_vol(rets, window: int = 20):
    vols = [None] * (window - 1)
    for i in range(window - 1, len(rets)):
        chunk = rets[i - window + 1: i + 1]
        mean = sum(chunk) / window
        variance = sum((x - mean) ** 2 for x in chunk) / (window - 1)
        vols.append(math.sqrt(variance) * math.sqrt(252))
    return vols


def _drawdowns(prices):
    peak = prices[0]
    dd = []
    for p in prices:
        if p > peak:
            peak = p
        dd.append((p - peak) / peak)
    return dd


def _histogram(data, bins: int = 40):
    lo, hi = min(data), max(data)
    width = (hi - lo) / bins
    counts = [0] * bins
    for v in data:
        idx = min(int((v - lo) / width), bins - 1)
        counts[idx] += 1
    edges = [lo + i * width for i in range(bins + 1)]
    centers = [(edges[i] + edges[i + 1]) / 2 for i in range(bins)]
    return centers, counts, width


def _var_es(rets, confidence: float = 0.95):
    s = sorted(rets)
    cutoff = int(len(s) * (1 - confidence))
    var = s[cutoff]
    es = sum(s[:cutoff]) / cutoff if cutoff else s[0]
    return var, es


def _correlation_matrix(series_dict):
    """Return keys list and correlation matrix (list of lists)."""
    keys = list(series_dict.keys())
    n = len(keys)

    def corr(a, b):
        ma = sum(a) / len(a)
        mb = sum(b) / len(b)
        num = sum((x - ma) * (y - mb) for x, y in zip(a, b))
        da = math.sqrt(sum((x - ma) ** 2 for x in a))
        db = math.sqrt(sum((x - mb) ** 2 for x in b))
        return num / (da * db) if da and db else 0.0

    matrix = [[corr(series_dict[keys[i]], series_dict[keys[j]]) for j in range(n)] for i in range(n)]
    return keys, matrix


# ── main plotting ──────────────────────────────────────────────────────────────

def build_dashboard(output: str = "risk_dashboard.png"):
    days = 504  # ~2 years of trading days
    x = list(range(days))

    assets = {
        "Equity A": _gbm(days, mu=0.0006, sigma=0.015),
        "Equity B": _gbm(days, mu=0.0003, sigma=0.020),
        "Bond":     _gbm(days, mu=0.0002, sigma=0.005),
        "Commodity": _gbm(days, mu=0.0001, sigma=0.025),
    }
    returns = {k: _returns(v) for k, v in assets.items()}

    colors = {
        "Equity A":  "#4C72B0",
        "Equity B":  "#DD8452",
        "Bond":      "#55A868",
        "Commodity": "#C44E52",
    }

    fig = plt.figure(figsize=(18, 14), facecolor="#0f0f1a")
    fig.suptitle("Alphatorisk  |  Risk Dashboard", fontsize=20, fontweight="bold",
                 color="white", y=0.98)

    gs = gridspec.GridSpec(3, 3, figure=fig, hspace=0.45, wspace=0.35,
                           left=0.06, right=0.97, top=0.93, bottom=0.05)

    text_kw  = dict(color="white")
    tick_kw  = dict(colors="#aaaaaa")
    grid_kw  = dict(color="#2a2a3e", linewidth=0.6)
    spine_color = "#2a2a3e"

    def _style(ax, title):
        ax.set_facecolor("#16162a")
        ax.set_title(title, color="white", fontsize=11, pad=6)
        ax.tick_params(colors="#aaaaaa", labelsize=8)
        for spine in ax.spines.values():
            spine.set_edgecolor(spine_color)
        ax.grid(True, **grid_kw)

    # ── Panel 1: Normalised price series ──────────────────────────────────────
    ax1 = fig.add_subplot(gs[0, :2])
    _style(ax1, "Normalised Price Performance")
    for name, prices in assets.items():
        norm = [p / prices[0] * 100 for p in prices]
        ax1.plot(x, norm, label=name, color=colors[name], linewidth=1.3)
    ax1.set_ylabel("Index (Base = 100)", **text_kw, fontsize=8)
    ax1.legend(loc="upper left", fontsize=8, facecolor="#16162a",
               labelcolor="white", edgecolor=spine_color)

    # ── Panel 2: Correlation heatmap ───────────────────────────────────────────
    ax2 = fig.add_subplot(gs[0, 2])
    _style(ax2, "Return Correlation Matrix")
    keys, matrix = _correlation_matrix(returns)
    n = len(keys)
    cmap = LinearSegmentedColormap.from_list("rg", ["#C44E52", "#0f0f1a", "#55A868"])
    im = ax2.imshow(matrix, cmap=cmap, vmin=-1, vmax=1, aspect="auto")
    ax2.set_xticks(range(n))
    ax2.set_yticks(range(n))
    ax2.set_xticklabels(keys, rotation=30, ha="right", fontsize=7, color="#aaaaaa")
    ax2.set_yticklabels(keys, fontsize=7, color="#aaaaaa")
    for i in range(n):
        for j in range(n):
            ax2.text(j, i, f"{matrix[i][j]:.2f}", ha="center", va="center",
                     fontsize=7, color="white" if abs(matrix[i][j]) > 0.3 else "#aaaaaa")
    plt.colorbar(im, ax=ax2, fraction=0.046, pad=0.04).ax.yaxis.set_tick_params(color="#aaaaaa", labelsize=7)

    # ── Panel 3: Rolling 20-day volatility ────────────────────────────────────
    ax3 = fig.add_subplot(gs[1, :2])
    _style(ax3, "Rolling 20-Day Annualised Volatility")
    for name, rets in returns.items():
        vol = _rolling_vol(rets, 20)
        valid_x = [xi for xi, v in zip(x[1:], vol) if v is not None]
        valid_v = [v * 100 for v in vol if v is not None]
        ax3.plot(valid_x, valid_v, label=name, color=colors[name], linewidth=1.2)
    ax3.set_ylabel("Volatility (%)", **text_kw, fontsize=8)
    ax3.legend(loc="upper right", fontsize=8, facecolor="#16162a",
               labelcolor="white", edgecolor=spine_color)

    # ── Panel 4: Return histogram + VaR / ES ──────────────────────────────────
    ax4 = fig.add_subplot(gs[1, 2])
    _style(ax4, "Equity A: Return Distribution + VaR/ES")
    rets_a = returns["Equity A"]
    centers, counts, width = _histogram(rets_a, 40)
    var95, es95 = _var_es(rets_a, 0.95)
    bar_colors = ["#C44E52" if c < var95 else "#4C72B0" for c in centers]
    ax4.bar(centers, counts, width=width * 0.9, color=bar_colors, edgecolor="none")
    ax4.axvline(var95, color="#FFD700", linewidth=1.5, linestyle="--", label=f"VaR 95% {var95*100:.2f}%")
    ax4.axvline(es95, color="#FF6347", linewidth=1.5, linestyle=":",  label=f"ES  95% {es95*100:.2f}%")
    ax4.set_xlabel("Daily Return", **text_kw, fontsize=8)
    ax4.set_ylabel("Frequency", **text_kw, fontsize=8)
    ax4.legend(loc="upper left", fontsize=7, facecolor="#16162a",
               labelcolor="white", edgecolor=spine_color)

    # ── Panel 5: Drawdown chart ────────────────────────────────────────────────
    ax5 = fig.add_subplot(gs[2, :2])
    _style(ax5, "Drawdown from Peak")
    for name, prices in assets.items():
        dd = _drawdowns(prices)
        ax5.fill_between(x, [d * 100 for d in dd], 0, alpha=0.35, color=colors[name], label=name)
        ax5.plot(x, [d * 100 for d in dd], color=colors[name], linewidth=0.8)
    ax5.set_ylabel("Drawdown (%)", **text_kw, fontsize=8)
    ax5.legend(loc="lower left", fontsize=8, facecolor="#16162a",
               labelcolor="white", edgecolor=spine_color)

    # ── Panel 6: Risk summary bar chart ───────────────────────────────────────
    ax6 = fig.add_subplot(gs[2, 2])
    _style(ax6, "Annualised Volatility Summary")
    ann_vols = {}
    for name, rets in returns.items():
        mean = sum(rets) / len(rets)
        variance = sum((r - mean) ** 2 for r in rets) / (len(rets) - 1)
        ann_vols[name] = math.sqrt(variance) * math.sqrt(252) * 100

    names = list(ann_vols.keys())
    vals  = list(ann_vols.values())
    bar_colors6 = [colors[n] for n in names]
    bars = ax6.barh(names, vals, color=bar_colors6, edgecolor="none", height=0.5)
    ax6.set_xlabel("Ann. Volatility (%)", **text_kw, fontsize=8)
    for bar, val in zip(bars, vals):
        ax6.text(val + 0.2, bar.get_y() + bar.get_height() / 2,
                 f"{val:.1f}%", va="center", fontsize=8, color="white")
    ax6.set_xlim(0, max(vals) * 1.25)

    fig.savefig(output, dpi=150, bbox_inches="tight", facecolor=fig.get_facecolor())
    print(f"Dashboard saved → {output}")


if __name__ == "__main__":
    if not HAS_MATPLOTLIB:
        print("matplotlib not found. Installing …")
        import subprocess, sys
        subprocess.check_call([sys.executable, "-m", "pip", "install", "matplotlib"])
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        import matplotlib.patches as mpatches
        import matplotlib.gridspec as gridspec
        from matplotlib.colors import LinearSegmentedColormap
    build_dashboard()
