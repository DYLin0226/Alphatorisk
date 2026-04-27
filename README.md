# Alphatorisk

金融风险可视化仪表盘 · Financial Risk Visualization Dashboard

## 文件说明 · Files

| 文件 | 说明 |
|------|------|
| `index.html` | 交互式 Web 仪表盘（Chart.js，无需安装，浏览器直接打开） |
| `chart.py` | Python 脚本，生成静态 PNG 仪表盘（需要 matplotlib） |
| `risk_dashboard.png` | 由 `chart.py` 生成的静态图表 |

## 快速开始 · Quick Start

### 交互式网页版

直接用浏览器打开 `index.html`，无需任何依赖。

### 静态图表版

```bash
pip install matplotlib
python chart.py
# 生成 risk_dashboard.png
```

## 图表内容 · Dashboard Panels

1. **归一化价格走势** – 四种资产的价格指数（基期 = 100）
2. **相关性热力图** – 资产间日收益率相关系数
3. **20日滚动波动率** – 年化滚动波动率（%）
4. **收益分布 + VaR/ES** – Equity A 的日收益率直方图，叠加 95% 置信水平的 VaR 与 ES
5. **回撤分析** – 各资产从历史高点的最大回撤
6. **年化波动率汇总** – 各资产全历史年化波动率柱状图
