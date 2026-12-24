/* Selah PDF editor — view, annotate (text / highlight / whiteout), fill forms,
 * and save. Everything runs on this device: pdf.js renders, pdf-lib writes.
 * pdf.js is Apache-2.0; pdf-lib is MIT — both bundled locally, no CDN. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  let pdfjs = null, PDFLib = null;
  let doc = null;              /* pdfjs document proxy */
  let pdfBytes = null;         /* original bytes for pdf-lib */
  let pdfDoc = null;           /* pdf-lib document */
  let formFields = [];         /* [{name, type, value}] */
  let anns = [];               /* {type, page, x, y, w, h, text, size, color} (PDF coords, y up) */
  let fileName = 'document.pdf';
  let tool = 'text';
  let pageCount = 0;
  let pageHeights = [];        /* per-page PDF height */
  let activeTarget = null;     /* form field being edited */
  let sourcePath = null;       /* remembered only in memory during the session */

  async function ensureLibs() {
    if (!pdfjs) {
      pdfjs = await import('./pdf/pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = './pdf/pdf.worker.min.mjs';
    }
    if (!PDFLib) {
      PDFLib = await import('./pdf/pdf-lib.esm.min.js');
    }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function render() {
    const host = $('page-pdf');
    if (!host) return;
    if (!host.querySelector('.pdf-shell')) {
      host.innerHTML =
        '<div class="pdf-shell">' +
          '<div class="pdf-toolbar" id="pdf-toolbar" style="display:none">' +
            '<button class="pill-btn ghost sm" data-pdf-act="open">Open PDF</button>' +
            '<span class="pdf-title" id="pdf-title"></span>' +
            '<span class="spacer"></span>' +
            '<button class="pill-btn ghost sm" data-pdf-tool="text">Text</button>' +
            '<button class="pill-btn ghost sm" data-pdf-tool="highlight">Highlight</button>' +
            '<button class="pill-btn ghost sm" data-pdf-tool="whiteout">Whiteout</button>' +
            '<span class="spacer"></span>' +
            '<button class="pill-btn sm" data-pdf-act="save">Save edited PDF</button>' +
          '</div>' +
          '<div class="pdf-open-row" id="pdf-open-row">' +
            '<div class="pdf-empty">Open a PDF to start. You can add text, highlight, white out, and fill forms — everything stays on this device; nothing is uploaded.</div>' +
            '<button class="pill-btn" data-pdf-act="open">Open a PDF</button>' +
          '</div>' +
          '<div class="pdf-form-panel" id="pdf-form-panel" hidden></div>' +
          '<div class="pdf-pages" id="pdf-pages"></div>' +
        '</div>';
      host.querySelectorAll('[data-pdf-act="open"]').forEach(b => b.addEventListener('click', openPicker));
      host.querySelectorAll('[data-pdf-act="save"]').forEach(b => b.addEventListener('click', save));
      host.querySelectorAll('[data-pdf-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.pdfTool)));
      setTool('text');
    }
    const has = Boolean(doc);
    $('pdf-toolbar').style.display = has ? 'flex' : 'none';
    $('pdf-open-row').style.display = has ? 'none' : 'flex';
    if (!has) $('pdf-pages').innerHTML = '';
    const t = $('pdf-title');
    if (t) t.textContent = has ? fileName : '';
  }

  async function openPicker() {
    let input = document.getElementById('pdf-file-input');
    if (!input) {
      input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/pdf,.pdf';
      input.id = 'pdf-file-input';
      input.style.display = 'none';
      document.body.appendChild(input);
      input.addEventListener('change', async () => {
        const f = input.files && input.files[0];
        if (!f) return;
        const buf = new Uint8Array(await f.arrayBuffer());
        await loadBytes(buf, f.name);
        input.value = '';
      });
    }
    input.click();
  }

  async function loadBytes(bytes, name) {
    await ensureLibs();
    fileName = name || 'document.pdf';
    pdfBytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    pdfDoc = await PDFLib.PDFDocument.load(pdfBytes);
    doc = await pdfjs.getDocument({ data: pdfBytes.slice(0), isEvalSupported: false }).promise;
    pageCount = doc.numPages;
    pageHeights = [];
    for (let i = 1; i <= pageCount; i++) {
      const pg = await doc.getPage(i);
      pageHeights.push(pg.getViewport({ scale: 1 }).height);
    }
    try {
      const form = pdfDoc.getForm();
      formFields = form.getFields().map(f => ({
        name: f.getName(),
        type: f.constructor.name.replace('PDF', '')
      }));
    } catch (e) { formFields = []; }
    renderPages();
    renderFormPanel();
    render();
  }

  async function renderPages() {
    const wrap = $('pdf-pages');
    wrap.innerHTML = '';
    for (let i = 1; i <= pageCount; i++) {
      const pg = await doc.getPage(i);
      const scale = 1.4;
      const vp = pg.getViewport({ scale });
      const holder = document.createElement('div');
      holder.className = 'pdf-page-holder';
      holder.dataset.page = String(i);
      const canvas = document.createElement('canvas');
      canvas.width = vp.width; canvas.height = vp.height;
      canvas.className = 'pdf-page-canvas';
      holder.appendChild(canvas);
      const annLayer = document.createElement('div');
      annLayer.className = 'pdf-ann-layer';
      annLayer.dataset.page = String(i);
      holder.appendChild(annLayer);
      wrap.appendChild(holder);
      await pg.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      drawAnnsForPage(i, annLayer, vp);
      attachPageEvents(holder, i, vp, canvas, annLayer);
    }
  }

  function drawAnnsForPage(pageIdx, layer, vp) {
    layer.innerHTML = '';
    for (const a of anns.filter(a => a.page === pageIdx)) {
      const el = document.createElement('div');
      if (a.type === 'text') {
        el.className = 'pdf-ann-text';
        el.textContent = a.text;
        el.style.left = (a.x * vp.scale) + 'px';
        el.style.top = (a.y * vp.scale - a.size * vp.scale) + 'px';
        el.style.fontSize = (a.size * vp.scale) + 'px';
        el.style.color = a.color;
      } else {
        el.className = a.type === 'highlight' ? 'pdf-ann-highlight' : 'pdf-ann-whiteout';
        el.style.left = (a.x * vp.scale) + 'px';
        el.style.top = (a.y * vp.scale) + 'px';
        el.style.width = (a.w * vp.scale) + 'px';
        el.style.height = (a.h * vp.scale) + 'px';
      }
      layer.appendChild(el);
    }
  }

  let dragState = null;

  function attachPageEvents(holder, pageIdx, vp, canvas, layer) {
    holder.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('.pdf-form-field')) return;
      const rect = holder.getBoundingClientRect();
      const sx = (ev.clientX - rect.left) / vp.scale;
      const sy = (ev.clientY - rect.top) / vp.scale;
      if (tool === 'text') {
        const text = prompt('Text to place:');
        if (text && text.trim()) {
          anns.push({ type: 'text', page: pageIdx, x: sx, y: sy, text: text.trim(), size: 12, color: '#111111' });
          drawAnnsForPage(pageIdx, layer, vp);
        }
        return;
      }
      if (tool === 'highlight' || tool === 'whiteout') {
        dragState = { page: pageIdx, sx, sy, tool };
        holder.setPointerCapture(ev.pointerId);
      }
    });
    holder.addEventListener('pointermove', (ev) => {
      if (!dragState) return;
      const rect = holder.getBoundingClientRect();
      const cx = (ev.clientX - rect.left) / vp.scale;
      const cy = (ev.clientY - rect.top) / vp.scale;
      let ghost = layer.querySelector('.pdf-ghost');
      if (!ghost) {
        ghost = document.createElement('div');
        ghost.className = dragState.tool === 'highlight' ? 'pdf-ann-highlight pdf-ghost' : 'pdf-ann-whiteout pdf-ghost';
        layer.appendChild(ghost);
      }
      ghost.style.left = (Math.min(dragState.sx, cx) * vp.scale) + 'px';
      ghost.style.top = (Math.min(dragState.sy, cy) * vp.scale) + 'px';
      ghost.style.width = (Math.abs(cx - dragState.sx) * vp.scale) + 'px';
      ghost.style.height = (Math.abs(cy - dragState.sy) * vp.scale) + 'px';
    });
    holder.addEventListener('pointerup', (ev) => {
      if (!dragState) return;
      const rect = holder.getBoundingClientRect();
      const cx = (ev.clientX - rect.left) / vp.scale;
      const cy = (ev.clientY - rect.top) / vp.scale;
      const w = Math.abs(cx - dragState.sx), h = Math.abs(cy - dragState.sy);
      const ghost = layer.querySelector('.pdf-ghost');
      if (ghost) ghost.remove();
      if (w > 6 && h > 4) {
        anns.push({ type: dragState.tool, page: dragState.page, x: Math.min(dragState.sx, cx), y: Math.min(dragState.sy, cy), w, h });
        drawAnnsForPage(dragState.page, layer, vp);
      }
      dragState = null;
    });
  }

  function renderFormPanel() {
    const panel = $('pdf-form-panel');
    if (!formFields.length) { panel.hidden = true; return; }
    panel.hidden = false;
    panel.innerHTML = '<h3>Form fields</h3>' + formFields.map((f, i) =>
      '<label class="pdf-form-field"><span>' + esc(f.name) + ' <em>' + esc(f.type) + '</em></span>' +
      '<input type="text" data-form-idx="' + i + '" value="' + esc(f.value || '') + '"></label>'
    ).join('');
    panel.querySelectorAll('input[data-form-idx]').forEach(inp => {
      inp.addEventListener('input', () => { formFields[Number(inp.dataset.formIdx)].value = inp.value; });
    });
  }

  async function save() {
    if (!pdfDoc) return;
    const { rgb, StandardFonts } = PDFLib;
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    for (const a of anns) {
      const page = pdfDoc.getPage(a.page - 1);
      const h = page.getHeight();
      if (a.type === 'text') {
        page.drawText(a.text, { x: a.x, y: h - a.y, size: a.size || 12, font, color: rgb(0.07, 0.07, 0.07) });
      } else if (a.type === 'highlight') {
        page.drawRectangle({ x: a.x, y: h - a.y - a.h, width: a.w, height: a.h, color: rgb(1, 0.9, 0.3), opacity: 0.45 });
      } else if (a.type === 'whiteout') {
        page.drawRectangle({ x: a.x, y: h - a.y - a.h, width: a.w, height: a.h, color: rgb(1, 1, 1) });
      }
    }
    if (formFields.length) {
      const form = pdfDoc.getForm();
      for (const f of formFields) {
        try {
          const fld = form.getFieldMaybe(f.name);
          if (fld && typeof fld.setText === 'function' && f.value != null) fld.setText(f.value);
        } catch (e) { /* non-text field type — skip */ }
      }
    }
    const out = await pdfDoc.save();
    const name = fileName.replace(/\.pdf$/i, '') + '-edited.pdf';
    if (window.selah && window.selah.isElectron) {
      const res = await window.selah.invoke('pdf:save', { name, data: Array.from(out) });
      if (res && res.error) alert('Could not save: ' + res.error);
      else if (res && res.path) alert('Saved to ' + res.path);
    } else {
      const blob = new Blob([out], { type: 'application/pdf' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  }



  function setTool(t) {
    tool = t;
    document.querySelectorAll('[data-pdf-tool]').forEach(b =>
      b.classList.toggle('active', b.dataset.pdfTool === t));
    document.body.classList.toggle('pdf-tool-text', t === 'text');
  }

  window.SelahPdf = {
    render,
    openPicker,
    setTool,
    save,
    isLoaded: () => Boolean(doc)
  };
})();
