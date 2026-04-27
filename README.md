# 画图 · Drawing Board

一个轻量、现代的网页画图应用（纯 HTML/CSS/JavaScript，无任何依赖）。

## 功能

- 画笔（自由绘制）、橡皮擦
- 直线、矩形、椭圆形状工具
- 颜色取色器 + 24 色快速调色板
- 可调节画笔大小（1 – 80 px）
- 油漆桶填充（带容差的 flood fill）
- 自定义画布背景色
- 撤销 / 重做（最多 50 步历史）
- 一键保存为 PNG
- 触摸 / 鼠标 / 触控笔均可使用（Pointer Events）
- 键盘快捷键：
  - `B` 画笔 · `E` 橡皮 · `L` 直线 · `R` 矩形 · `O` 椭圆 · `F` 填充
  - `Ctrl/Cmd + Z` 撤销 · `Ctrl/Cmd + Shift + Z` 或 `Ctrl/Cmd + Y` 重做
  - 按住 `Shift` 画水平/垂直/45° 直线、正方形或正圆

## 运行

无需构建，直接在浏览器中打开 `index.html` 即可。

```bash
# 或者使用任意静态服务器，例如：
python3 -m http.server 8000
# 然后访问 http://localhost:8000
```

## 文件结构

- `index.html` — 页面结构与工具栏
- `styles.css` — 样式
- `app.js` — 画图逻辑（Canvas 2D + Pointer Events）
