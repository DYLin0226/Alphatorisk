(() => {
  "use strict";

  const canvas = document.getElementById("canvas");
  const overlay = document.getElementById("overlay");
  const stage = document.getElementById("canvas-stage");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const octx = overlay.getContext("2d");

  const state = {
    tool: "brush",
    color: "#1f2937",
    bg: "#ffffff",
    size: 6,
    drawing: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    snapshot: null,
    shiftKey: false,
    history: [],
    redoStack: [],
    maxHistory: 50,
  };

  // ------- Initialization -------
  function fillBackground(color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function pushHistory() {
    try {
      const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      state.history.push(snap);
      if (state.history.length > state.maxHistory) state.history.shift();
      state.redoStack.length = 0;
    } catch (e) {
      // ignore (rare: tainted canvas)
    }
  }

  function undo() {
    if (state.history.length <= 1) return;
    const current = state.history.pop();
    state.redoStack.push(current);
    const prev = state.history[state.history.length - 1];
    ctx.putImageData(prev, 0, 0);
  }

  function redo() {
    if (state.redoStack.length === 0) return;
    const next = state.redoStack.pop();
    ctx.putImageData(next, 0, 0);
    state.history.push(next);
  }

  // ------- Tool helpers -------
  function setTool(tool) {
    state.tool = tool;
    document.querySelectorAll(".tool").forEach((el) => {
      el.classList.toggle("active", el.dataset.tool === tool);
    });
    stage.classList.remove("brush", "eraser", "fill", "line", "rect", "ellipse");
    stage.classList.add(tool);
  }

  function getCanvasPos(evt) {
    const rect = canvas.getBoundingClientRect();
    const x = ((evt.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((evt.clientY - rect.top) / rect.height) * canvas.height;
    return { x, y };
  }

  function applyShiftConstraint(x0, y0, x1, y1, tool) {
    if (!state.shiftKey) return { x: x1, y: y1 };
    if (tool === "line") {
      // Snap to 0/45/90 deg
      const dx = x1 - x0;
      const dy = y1 - y0;
      const angle = Math.atan2(dy, dx);
      const step = Math.PI / 4;
      const snapped = Math.round(angle / step) * step;
      const len = Math.hypot(dx, dy);
      return { x: x0 + Math.cos(snapped) * len, y: y0 + Math.sin(snapped) * len };
    }
    // Square / circle
    const dx = x1 - x0;
    const dy = y1 - y0;
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    return {
      x: x0 + Math.sign(dx || 1) * size,
      y: y0 + Math.sign(dy || 1) * size,
    };
  }

  function clearOverlay() {
    octx.clearRect(0, 0, overlay.width, overlay.height);
  }

  function drawShapeOnContext(c, shape, x0, y0, x1, y1) {
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = state.size;
    c.strokeStyle = state.color;
    c.beginPath();
    if (shape === "line") {
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
    } else if (shape === "rect") {
      const x = Math.min(x0, x1);
      const y = Math.min(y0, y1);
      const w = Math.abs(x1 - x0);
      const h = Math.abs(y1 - y0);
      c.rect(x, y, w, h);
    } else if (shape === "ellipse") {
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const rx = Math.abs(x1 - x0) / 2;
      const ry = Math.abs(y1 - y0) / 2;
      c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    }
    c.stroke();
    c.restore();
  }

  // ------- Flood fill -------
  function hexToRgba(hex) {
    const m = hex.replace("#", "");
    const v =
      m.length === 3
        ? m.split("").map((c) => c + c).join("")
        : m;
    const num = parseInt(v, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
  }

  function floodFill(x, y, fillColor) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = img.data;
    const w = canvas.width;
    const h = canvas.height;
    const startIdx = (y * w + x) * 4;
    const target = [
      data[startIdx],
      data[startIdx + 1],
      data[startIdx + 2],
      data[startIdx + 3],
    ];
    const fill = hexToRgba(fillColor);
    if (
      target[0] === fill[0] &&
      target[1] === fill[1] &&
      target[2] === fill[2] &&
      target[3] === fill[3]
    )
      return;

    const tolerance = 8;
    const matches = (i) =>
      Math.abs(data[i] - target[0]) <= tolerance &&
      Math.abs(data[i + 1] - target[1]) <= tolerance &&
      Math.abs(data[i + 2] - target[2]) <= tolerance &&
      Math.abs(data[i + 3] - target[3]) <= tolerance;

    const stack = [[x, y]];
    while (stack.length) {
      const [cx, cy] = stack.pop();
      let ny = cy;
      let idx = (ny * w + cx) * 4;
      while (ny >= 0 && matches(idx)) {
        ny--;
        idx -= w * 4;
      }
      ny++;
      idx += w * 4;
      let spanLeft = false;
      let spanRight = false;
      while (ny < h && matches(idx)) {
        data[idx] = fill[0];
        data[idx + 1] = fill[1];
        data[idx + 2] = fill[2];
        data[idx + 3] = fill[3];
        if (cx > 0) {
          const li = idx - 4;
          if (!spanLeft && matches(li)) {
            stack.push([cx - 1, ny]);
            spanLeft = true;
          } else if (spanLeft && !matches(li)) {
            spanLeft = false;
          }
        }
        if (cx < w - 1) {
          const ri = idx + 4;
          if (!spanRight && matches(ri)) {
            stack.push([cx + 1, ny]);
            spanRight = true;
          } else if (spanRight && !matches(ri)) {
            spanRight = false;
          }
        }
        ny++;
        idx += w * 4;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // ------- Drawing handlers -------
  function onPointerDown(evt) {
    evt.preventDefault();
    canvas.setPointerCapture && canvas.setPointerCapture(evt.pointerId);
    const { x, y } = getCanvasPos(evt);
    state.startX = x;
    state.startY = y;
    state.lastX = x;
    state.lastY = y;

    if (state.tool === "fill") {
      floodFill(x, y, state.color);
      pushHistory();
      return;
    }

    state.drawing = true;
    if (state.tool === "brush" || state.tool === "eraser") {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = state.size;
      if (state.tool === "eraser") {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = state.bg;
      } else {
        ctx.strokeStyle = state.color;
      }
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.01, y + 0.01);
      ctx.stroke();
      ctx.restore();
    }
  }

  function onPointerMove(evt) {
    if (!state.drawing) return;
    const { x, y } = getCanvasPos(evt);

    if (state.tool === "brush" || state.tool === "eraser") {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = state.size;
      if (state.tool === "eraser") {
        ctx.strokeStyle = state.bg;
      } else {
        ctx.strokeStyle = state.color;
      }
      ctx.beginPath();
      ctx.moveTo(state.lastX, state.lastY);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.restore();
      state.lastX = x;
      state.lastY = y;
    } else if (
      state.tool === "line" ||
      state.tool === "rect" ||
      state.tool === "ellipse"
    ) {
      const { x: ex, y: ey } = applyShiftConstraint(
        state.startX,
        state.startY,
        x,
        y,
        state.tool
      );
      clearOverlay();
      drawShapeOnContext(octx, state.tool, state.startX, state.startY, ex, ey);
    }
  }

  function onPointerUp(evt) {
    if (!state.drawing) return;
    state.drawing = false;
    const { x, y } = getCanvasPos(evt);

    if (
      state.tool === "line" ||
      state.tool === "rect" ||
      state.tool === "ellipse"
    ) {
      const { x: ex, y: ey } = applyShiftConstraint(
        state.startX,
        state.startY,
        x,
        y,
        state.tool
      );
      clearOverlay();
      drawShapeOnContext(ctx, state.tool, state.startX, state.startY, ex, ey);
    }

    pushHistory();
  }

  // ------- UI wiring -------
  function setColor(hex) {
    state.color = hex;
    document.getElementById("color-input").value = hex;
    document.getElementById("color-swatch").style.background = hex;
    document.querySelectorAll("#palette button").forEach((b) => {
      b.classList.toggle("active", b.dataset.color === hex);
    });
    updateSizeDot();
  }

  function setBg(hex) {
    state.bg = hex;
    document.getElementById("bg-input").value = hex;
    document.getElementById("bg-swatch").style.background = hex;
    // Repaint background under existing artwork (preserves drawn pixels)
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    fillBackground(hex);
    // Composite previous artwork over new bg
    const tmp = document.createElement("canvas");
    tmp.width = canvas.width;
    tmp.height = canvas.height;
    tmp.getContext("2d").putImageData(data, 0, 0);
    ctx.drawImage(tmp, 0, 0);
    pushHistory();
  }

  function updateSizeDot() {
    const dot = document.getElementById("size-dot");
    const px = Math.max(2, state.size);
    dot.style.width = px + "px";
    dot.style.height = px + "px";
    dot.style.background = state.color;
  }

  function buildPalette() {
    const colors = [
      "#000000", "#374151", "#6b7280", "#9ca3af",
      "#ef4444", "#f97316", "#f59e0b", "#eab308",
      "#84cc16", "#22c55e", "#10b981", "#14b8a6",
      "#06b6d4", "#0ea5e9", "#3b82f6", "#6366f1",
      "#8b5cf6", "#a855f7", "#d946ef", "#ec4899",
      "#f43f5e", "#ffffff", "#f3f4f6", "#1f2937",
    ];
    const pal = document.getElementById("palette");
    colors.forEach((c) => {
      const b = document.createElement("button");
      b.style.background = c;
      b.dataset.color = c;
      b.title = c;
      b.addEventListener("click", () => setColor(c));
      pal.appendChild(b);
    });
  }

  function bindUI() {
    document.querySelectorAll(".tool").forEach((el) => {
      el.addEventListener("click", () => setTool(el.dataset.tool));
    });

    document.getElementById("color-input").addEventListener("input", (e) => {
      setColor(e.target.value);
    });

    document.getElementById("bg-input").addEventListener("input", (e) => {
      setBg(e.target.value);
    });

    const sizeInput = document.getElementById("size-input");
    const sizeLabel = document.getElementById("size-label");
    sizeInput.addEventListener("input", (e) => {
      state.size = parseInt(e.target.value, 10);
      sizeLabel.textContent = state.size + " px";
      updateSizeDot();
    });

    document.getElementById("btn-undo").addEventListener("click", undo);
    document.getElementById("btn-redo").addEventListener("click", redo);
    document.getElementById("btn-clear").addEventListener("click", () => {
      if (!confirm("确定要清空画布吗？")) return;
      fillBackground(state.bg);
      pushHistory();
    });
    document.getElementById("btn-save").addEventListener("click", () => {
      const link = document.createElement("a");
      const ts = new Date()
        .toISOString()
        .replace(/[:.]/g, "-")
        .slice(0, 19);
      link.download = `drawing-${ts}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    });

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", () => {
      // do not finalize on leave; allow re-entry while drawing
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Shift") state.shiftKey = true;
      const meta = e.ctrlKey || e.metaKey;
      if (meta && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (meta && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (!meta) {
        const map = {
          b: "brush",
          e: "eraser",
          l: "line",
          r: "rect",
          o: "ellipse",
          f: "fill",
        };
        const t = map[e.key.toLowerCase()];
        if (t) setTool(t);
      }
    });
    window.addEventListener("keyup", (e) => {
      if (e.key === "Shift") state.shiftKey = false;
    });
  }

  // ------- Boot -------
  function boot() {
    fillBackground(state.bg);
    pushHistory();
    buildPalette();
    bindUI();
    setTool("brush");
    setColor(state.color);
    updateSizeDot();
  }

  boot();
})();
