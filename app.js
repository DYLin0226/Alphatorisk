(() => {
  'use strict';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const preview = document.getElementById('previewCanvas');
  const pctx = preview.getContext('2d');
  const canvasArea = document.querySelector('.canvas-area');

  const COLORS = [
    '#000000', '#434343', '#666666', '#999999', '#b7b7b7',
    '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff',
    '#980000', '#ff0000', '#ff9900', '#ffff00', '#00ff00',
    '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff',
    '#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3',
    '#d0e0e3', '#c9daf8', '#cfe2f3', '#d9d2e9', '#ead1dc',
  ];

  let state = {
    tool: 'brush',
    color: '#000000',
    brushSize: 3,
    opacity: 100,
    isDrawing: false,
    lastX: 0,
    lastY: 0,
    startX: 0,
    startY: 0,
    history: [],
    historyIndex: -1,
    maxHistory: 50,
  };

  function initCanvas() {
    const rect = canvasArea.getBoundingClientRect();
    canvas.width = rect.width - 40;
    canvas.height = rect.height - 40;
    preview.width = canvas.width;
    preview.height = canvas.height;
    preview.style.left = canvas.offsetLeft + 'px';
    preview.style.top = canvas.offsetTop + 'px';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    document.getElementById('canvasSize').textContent =
      `${canvas.width} x ${canvas.height}`;
    saveState();
  }

  function initPalette() {
    const palette = document.getElementById('colorPalette');
    COLORS.forEach(c => {
      const swatch = document.createElement('div');
      swatch.className = 'color-swatch' + (c === state.color ? ' active' : '');
      swatch.style.background = c;
      swatch.addEventListener('click', () => selectColor(c));
      palette.appendChild(swatch);
    });
  }

  function selectColor(c) {
    state.color = c;
    document.getElementById('colorPicker').value = c;
    document.getElementById('colorPreview').style.background = c;
    document.querySelectorAll('.color-swatch').forEach(s => {
      s.classList.toggle('active', s.style.background === c || rgbToHex(s.style.background) === c);
    });
  }

  function rgbToHex(rgb) {
    if (rgb.startsWith('#')) return rgb;
    const m = rgb.match(/\d+/g);
    if (!m) return rgb;
    return '#' + m.slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('');
  }

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches ? e.touches[0] : e;
    return {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top,
    };
  }

  function saveState() {
    state.historyIndex++;
    state.history.length = state.historyIndex;
    state.history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (state.history.length > state.maxHistory) {
      state.history.shift();
      state.historyIndex--;
    }
  }

  function undo() {
    if (state.historyIndex <= 0) return;
    state.historyIndex--;
    ctx.putImageData(state.history[state.historyIndex], 0, 0);
  }

  function redo() {
    if (state.historyIndex >= state.history.length - 1) return;
    state.historyIndex++;
    ctx.putImageData(state.history[state.historyIndex], 0, 0);
  }

  function setDrawStyle(context) {
    context.globalAlpha = state.opacity / 100;
    if (state.tool === 'eraser') {
      context.globalCompositeOperation = 'destination-out';
      context.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      context.globalCompositeOperation = 'source-over';
      context.strokeStyle = state.color;
    }
    context.lineWidth = state.brushSize;
    context.lineCap = 'round';
    context.lineJoin = 'round';
  }

  function startDraw(e) {
    e.preventDefault();
    const pos = getPos(e);
    state.isDrawing = true;
    state.lastX = pos.x;
    state.lastY = pos.y;
    state.startX = pos.x;
    state.startY = pos.y;

    if (state.tool === 'brush' || state.tool === 'eraser') {
      setDrawStyle(ctx);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, state.brushSize / 2, 0, Math.PI * 2);
      ctx.fillStyle = state.tool === 'eraser' ? 'rgba(0,0,0,1)' : state.color;
      ctx.fill();
    }

    if (state.tool === 'fill') {
      floodFill(Math.round(pos.x), Math.round(pos.y), state.color);
      saveState();
      state.isDrawing = false;
    }

    if (state.tool === 'text') {
      showTextInput(pos.x, pos.y);
      state.isDrawing = false;
    }
  }

  function draw(e) {
    e.preventDefault();
    const pos = getPos(e);
    document.getElementById('coords').textContent =
      `${Math.round(pos.x)}, ${Math.round(pos.y)}`;

    if (!state.isDrawing) return;

    if (state.tool === 'brush' || state.tool === 'eraser') {
      setDrawStyle(ctx);
      ctx.beginPath();
      ctx.moveTo(state.lastX, state.lastY);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      state.lastX = pos.x;
      state.lastY = pos.y;
    } else if (state.tool === 'line' || state.tool === 'rect' || state.tool === 'circle') {
      pctx.clearRect(0, 0, preview.width, preview.height);
      setDrawStyle(pctx);
      drawShape(pctx, state.startX, state.startY, pos.x, pos.y);
    }
  }

  function endDraw(e) {
    if (!state.isDrawing) return;
    state.isDrawing = false;

    if (state.tool === 'brush' || state.tool === 'eraser') {
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      saveState();
    } else if (state.tool === 'line' || state.tool === 'rect' || state.tool === 'circle') {
      const pos = e.changedTouches ? getPos(e) : getPos(e);
      pctx.clearRect(0, 0, preview.width, preview.height);
      setDrawStyle(ctx);
      drawShape(ctx, state.startX, state.startY, pos.x, pos.y);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      saveState();
    }
  }

  function drawShape(context, x1, y1, x2, y2) {
    context.beginPath();
    if (state.tool === 'line') {
      context.moveTo(x1, y1);
      context.lineTo(x2, y2);
      context.stroke();
    } else if (state.tool === 'rect') {
      context.strokeRect(x1, y1, x2 - x1, y2 - y1);
    } else if (state.tool === 'circle') {
      const rx = Math.abs(x2 - x1) / 2;
      const ry = Math.abs(y2 - y1) / 2;
      const cx = Math.min(x1, x2) + rx;
      const cy = Math.min(y1, y2) + ry;
      context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function floodFill(startX, startY, fillColor) {
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    const w = canvas.width;
    const h = canvas.height;

    const hex = fillColor.replace('#', '');
    const fr = parseInt(hex.substring(0, 2), 16);
    const fg = parseInt(hex.substring(2, 4), 16);
    const fb = parseInt(hex.substring(4, 6), 16);
    const fa = Math.round(state.opacity / 100 * 255);

    const idx = (startY * w + startX) * 4;
    const sr = data[idx], sg = data[idx + 1], sb = data[idx + 2], sa = data[idx + 3];

    if (sr === fr && sg === fg && sb === fb && sa === fa) return;

    const tolerance = 30;
    const stack = [[startX, startY]];
    const visited = new Uint8Array(w * h);

    function match(i) {
      return Math.abs(data[i] - sr) <= tolerance &&
             Math.abs(data[i + 1] - sg) <= tolerance &&
             Math.abs(data[i + 2] - sb) <= tolerance &&
             Math.abs(data[i + 3] - sa) <= tolerance;
    }

    while (stack.length > 0) {
      const [cx, cy] = stack.pop();
      const ci = cy * w + cx;
      if (cx < 0 || cx >= w || cy < 0 || cy >= h) continue;
      if (visited[ci]) continue;
      const pi = ci * 4;
      if (!match(pi)) continue;

      visited[ci] = 1;
      data[pi] = fr;
      data[pi + 1] = fg;
      data[pi + 2] = fb;
      data[pi + 3] = fa;

      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }

    ctx.putImageData(imageData, 0, 0);
  }

  function showTextInput(x, y) {
    const existing = document.querySelector('.text-input-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.className = 'text-input-overlay';
    overlay.style.left = (canvas.offsetLeft + x) + 'px';
    overlay.style.top = (canvas.offsetTop + y) + 'px';

    const textarea = document.createElement('textarea');
    textarea.style.color = state.color;
    textarea.style.fontSize = Math.max(state.brushSize * 4, 14) + 'px';
    textarea.style.opacity = state.opacity / 100;
    overlay.appendChild(textarea);
    canvasArea.appendChild(overlay);
    textarea.focus();

    function commitText() {
      const text = textarea.value.trim();
      if (text) {
        ctx.globalAlpha = state.opacity / 100;
        ctx.fillStyle = state.color;
        ctx.font = `${Math.max(state.brushSize * 4, 14)}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
        const lines = text.split('\n');
        const lineHeight = Math.max(state.brushSize * 4, 14) * 1.3;
        lines.forEach((line, i) => {
          ctx.fillText(line, x, y + lineHeight * (i + 1));
        });
        ctx.globalAlpha = 1;
        saveState();
      }
      overlay.remove();
    }

    textarea.addEventListener('blur', commitText);
    textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        textarea.removeEventListener('blur', commitText);
        overlay.remove();
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        commitText();
      }
    });
  }

  function clearCanvas() {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    saveState();
  }

  function saveImage() {
    const link = document.createElement('a');
    link.download = `drawing-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  // Tool buttons
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.tool = btn.dataset.tool;
      document.getElementById('currentTool').textContent = btn.querySelector('span').textContent;
      canvas.className = `cursor-${state.tool}`;
    });
  });

  // Brush size
  const brushSlider = document.getElementById('brushSize');
  brushSlider.addEventListener('input', () => {
    state.brushSize = +brushSlider.value;
    document.getElementById('brushSizeLabel').textContent = brushSlider.value;
  });

  // Opacity
  const opacitySlider = document.getElementById('opacity');
  opacitySlider.addEventListener('input', () => {
    state.opacity = +opacitySlider.value;
    document.getElementById('opacityLabel').textContent = opacitySlider.value + '%';
  });

  // Color picker
  const picker = document.getElementById('colorPicker');
  picker.addEventListener('input', () => selectColor(picker.value));

  // Action buttons
  document.getElementById('undoBtn').addEventListener('click', undo);
  document.getElementById('redoBtn').addEventListener('click', redo);
  document.getElementById('clearBtn').addEventListener('click', clearCanvas);
  document.getElementById('saveBtn').addEventListener('click', saveImage);

  // Canvas events - mouse
  canvas.addEventListener('mousedown', startDraw);
  canvas.addEventListener('mousemove', draw);
  canvas.addEventListener('mouseup', endDraw);
  canvas.addEventListener('mouseleave', endDraw);

  // Canvas events - touch
  canvas.addEventListener('touchstart', startDraw, { passive: false });
  canvas.addEventListener('touchmove', draw, { passive: false });
  canvas.addEventListener('touchend', endDraw);

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;

    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'z') { e.preventDefault(); undo(); }
      if (e.key === 'y') { e.preventDefault(); redo(); }
      if (e.key === 's') { e.preventDefault(); saveImage(); }
      return;
    }

    const keyMap = { b: 'brush', e: 'eraser', l: 'line', r: 'rect', c: 'circle', f: 'fill', t: 'text' };
    if (keyMap[e.key]) {
      const btn = document.querySelector(`[data-tool="${keyMap[e.key]}"]`);
      if (btn) btn.click();
    }
  });

  // Resize
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const rect = canvasArea.getBoundingClientRect();
      canvas.width = rect.width - 40;
      canvas.height = rect.height - 40;
      preview.width = canvas.width;
      preview.height = canvas.height;
      preview.style.left = canvas.offsetLeft + 'px';
      preview.style.top = canvas.offsetTop + 'px';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.putImageData(imgData, 0, 0);
      document.getElementById('canvasSize').textContent =
        `${canvas.width} x ${canvas.height}`;
    }, 100);
  });

  // Initialize
  initCanvas();
  initPalette();
  selectColor('#000000');
})();
