/* =========================================================================
   js/storage.js — Penyimpanan Local-First (localStorage + IndexedDB)
   & DocxXmlEngine (Mesin Native Word XML dengan Dukungan A4 / F4)
   -------------------------------------------------------------------------
   CATATAN UPGRADE CLOUD:
   Untuk migrasi ke Supabase atau Google Apps Script di masa depan,
   Anda cukup mengubah fungsi load() & save() di StorageAdapter tanpa
   perlu mengubah tampilan UI maupun rumus kalkulasi.
   ========================================================================= */

import { DEFAULT_SETTINGS } from './kalkulator.js';

/**
 * StorageAdapter — Lapisan penyimpanan data siswa, pengaturan, & metadata template.
 */
export const StorageAdapter = {
  KEY: 'rapor_gsm_data_v2',
  TPL_KEY: 'rapor_gsm_templates_v1',
  ACTIVE_TPL_KEY: 'rapor_gsm_active_tpl_v1',
  onError: null,

  _notifyError(msg) {
    if (typeof this.onError === 'function') this.onError(msg);
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.students)) return null;
      return {
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
        students: parsed.students
      };
    } catch (e) {
      console.error('StorageAdapter.load error:', e);
      return null;
    }
  },

  save(data) {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      if (e && e.name === 'QuotaExceededError') {
        this._notifyError('Penyimpanan browser penuh! Hapus template/logo berukuran besar atau gunakan Backup JSON.');
      }
      console.error('StorageAdapter.save error:', e);
      return false;
    }
  },

  loadTemplates() {
    try {
      const raw = localStorage.getItem(this.TPL_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  },

  saveTemplates(list) {
    try {
      localStorage.setItem(this.TPL_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      if (e && e.name === 'QuotaExceededError') {
        this._notifyError('Kuota localStorage penuh saat menyimpan template! Coba perkecil ukuran file/gambar.');
      }
      return false;
    }
  },

  loadActiveTemplateId() {
    try {
      return localStorage.getItem(this.ACTIVE_TPL_KEY) || 'preset-bumi-tilawah';
    } catch (e) {
      return 'preset-bumi-tilawah';
    }
  },

  saveActiveTemplateId(id) {
    try {
      localStorage.setItem(this.ACTIVE_TPL_KEY, id);
    } catch (e) {
      console.error('StorageAdapter.saveActiveTemplateId error:', e);
    }
  }
};

/**
 * IDBStore — Penyimpanan IndexedDB untuk file template .docx / .html berukuran besar.
 */
export const IDBStore = {
  DB_NAME: 'rapor_gsm_templates_idb_v1',
  STORE: 'binaries',
  _memFallback: new Map(),

  _open() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB tidak tersedia'));
      try {
        const req = indexedDB.open(this.DB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(this.STORE)) db.createObjectStore(this.STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB'));
      } catch (err) {
        reject(err);
      }
    });
  },

  async set(key, value) {
    this._memFallback.set(key, value);
    try {
      const db = await this._open();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(this.STORE, 'readwrite');
        tx.objectStore(this.STORE).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch (e) {
      console.warn('IDBStore.set fallback memory:', e);
      return true;
    }
  },

  async get(key) {
    if (this._memFallback.has(key)) return this._memFallback.get(key);
    try {
      const db = await this._open();
      const val = await new Promise((resolve, reject) => {
        const tx = db.transaction(this.STORE, 'readonly');
        const req = tx.objectStore(this.STORE).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (val !== null) this._memFallback.set(key, val);
      return val;
    } catch (e) {
      return this._memFallback.get(key) ?? null;
    }
  },

  async del(key) {
    this._memFallback.delete(key);
    try {
      const db = await this._open();
      await new Promise((resolve) => {
        const tx = db.transaction(this.STORE, 'readwrite');
        tx.objectStore(this.STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    } catch (e) {
      console.warn('IDBStore.del warning:', e);
    }
  }
};

/**
 * DocxXmlEngine — Inspeksi & substitusi langsung di dalam XML file Word (.docx)
 * Mempertahankan layout, border, kop, gambar & header/footer asli Microsoft Word.
 */
export const DocxXmlEngine = {
  W_NS: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  XML_NS: 'http://www.w3.org/XML/1998/namespace',

  arrayBufferToBase64(buf) {
    const bytes = new Uint8Array(buf);
    const chunk = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  },

  base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  },

  /** Kumpulkan semua <w:t> milik langsung suatu <w:p> (tanpa menembus textbox bersarang) */
  collectParagraphTextNodes(pNode) {
    const nodes = [];
    const walk = (el) => {
      for (let child = el.firstChild; child; child = child.nextSibling) {
        if (child.nodeType !== 1) continue;
        const local = child.localName;
        if (local === 'p') continue;
        if (local === 't') nodes.push(child);
        else walk(child);
      }
    };
    walk(pNode);
    return nodes;
  },

  getTargetXmlPaths(zip) {
    return Object.keys(zip.files).filter(name =>
      /^word\/(document|header\d+|footer\d+)\.xml$/i.test(name) && !zip.files[name].dir
    );
  },

  /** Deteksi ukuran kertas (A4 vs F4) dari word/document.xml */
  async detectPageSize(arrayBuffer) {
    try {
      const zip = await window.JSZip.loadAsync(arrayBuffer);
      const docFile = zip.file('word/document.xml');
      if (!docFile) return 'a4';
      const xmlStr = await docFile.async('string');
      const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
      const pgSz = doc.getElementsByTagNameNS(this.W_NS, 'pgSz')[0] || doc.getElementsByTagName('w:pgSz')[0];
      if (!pgSz) return 'a4';
      const hTwips = Number(pgSz.getAttribute('w:h') || pgSz.getAttributeNS(this.W_NS, 'h') || 0);
      return hTwips > 17500 ? 'f4' : 'a4';
    } catch (e) {
      return 'a4';
    }
  },

  /** Scan seluruh placeholder {{...}} & <<...>> di dalam dokumen Word */
  async inspectDocx(arrayBuffer) {
    const zip = await window.JSZip.loadAsync(arrayBuffer);
    const paths = this.getTargetXmlPaths(zip);
    const found = new Set();
    const parser = new DOMParser();

    for (const p of paths) {
      const xmlStr = await zip.file(p).async('string');
      const doc = parser.parseFromString(xmlStr, 'application/xml');
      const paragraphs = doc.getElementsByTagNameNS(this.W_NS, 'p');
      for (let i = 0; i < paragraphs.length; i++) {
        const tNodes = this.collectParagraphTextNodes(paragraphs[i]);
        if (!tNodes.length) continue;
        const fullText = tNodes.map(n => n.textContent || '').join('');
        const re = /\{\{([^}]+)\}\}|<<([^>]+)>>/g;
        let m;
        while ((m = re.exec(fullText)) !== null) {
          const raw = (m[1] || m[2] || '').trim();
          if (raw && raw.length < 80) found.add(raw);
        }
      }
    }
    return [...found];
  },

  /** Terapkan daftar penggantian secara mundur agar offset run XML tidak bergeser */
  applySpansToNodes(tNodes, spans) {
    if (!spans.length) return;
    const segments = [];
    let cursor = 0;
    for (const node of tNodes) {
      const text = node.textContent || '';
      segments.push({ node, start: cursor, end: cursor + text.length, text });
      cursor += text.length;
    }
    spans.sort((a, b) => b.start - a.start);

    for (const sp of spans) {
      let firstIdx = -1;
      let lastIdx = -1;
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (firstIdx === -1 && sp.start < seg.end && sp.start >= seg.start) firstIdx = i;
        if (sp.end > seg.start && sp.end <= seg.end) {
          lastIdx = i;
          break;
        }
      }
      if (firstIdx === -1 || lastIdx === -1) continue;
      const firstSeg = segments[firstIdx];
      const lastSeg = segments[lastIdx];
      const prefix = firstSeg.text.slice(0, sp.start - firstSeg.start);
      const suffix = lastSeg.text.slice(sp.end - lastSeg.start);
      const replacement = String(sp.value ?? '');

      if (firstIdx === lastIdx) {
        firstSeg.text = prefix + replacement + suffix;
        firstSeg.node.textContent = firstSeg.text;
        firstSeg.node.setAttributeNS(this.XML_NS, 'xml:space', 'preserve');
      } else {
        firstSeg.text = prefix + replacement;
        firstSeg.node.textContent = firstSeg.text;
        firstSeg.node.setAttributeNS(this.XML_NS, 'xml:space', 'preserve');
        for (let k = firstIdx + 1; k < lastIdx; k++) {
          segments[k].text = '';
          segments[k].node.textContent = '';
        }
        lastSeg.text = suffix;
        lastSeg.node.textContent = lastSeg.text;
        lastSeg.node.setAttributeNS(this.XML_NS, 'xml:space', 'preserve');
      }
    }
  },

  /**
   * Isi template .docx dengan data siswa serta opsional override ukuran kertas A4/F4.
   * A4 Portrait: 11906 x 16838 twips | F4 Portrait: 12189 x 18709 twips
   */
  async fillDocx(arrayBuffer, dataMap, textReplacements = [], paperOverride = null) {
    const zip = await window.JSZip.loadAsync(arrayBuffer.slice(0));
    const paths = this.getTargetXmlPaths(zip);
    const parser = new DOMParser();
    const serializer = new XMLSerializer();

    const activeReplaces = (textReplacements || [])
      .filter(r => r && r.search && r.search.trim() && r.targetKey && dataMap[r.targetKey] !== undefined)
      .sort((a, b) => b.search.length - a.search.length);

    for (const p of paths) {
      const xmlStr = await zip.file(p).async('string');
      const doc = parser.parseFromString(xmlStr, 'application/xml');
      const paragraphs = doc.getElementsByTagNameNS(this.W_NS, 'p');
      let changed = false;

      // Override ukuran kertas di word/document.xml jika diminta (A4 atau F4)
      if (paperOverride && /^word\/document\.xml$/i.test(p)) {
        const pgSzList = doc.getElementsByTagNameNS(this.W_NS, 'pgSz');
        const twW = paperOverride === 'f4' ? '12189' : '11906';
        const twH = paperOverride === 'f4' ? '18709' : '16838';
        for (let s = 0; s < pgSzList.length; s++) {
          pgSzList[s].setAttributeNS(this.W_NS, 'w:w', twW);
          pgSzList[s].setAttributeNS(this.W_NS, 'w:h', twH);
          pgSzList[s].setAttributeNS(this.W_NS, 'w:orient', 'portrait');
          changed = true;
        }
      }

      for (let i = 0; i < paragraphs.length; i++) {
        const tNodes = this.collectParagraphTextNodes(paragraphs[i]);
        if (!tNodes.length) continue;
        const fullText = tNodes.map(n => n.textContent || '').join('');
        if (!fullText) continue;

        const spans = [];
        const used = [];
        const overlaps = (s, e) => used.some(u => s < u.e && e > u.s);

        // 1. Ganti placeholder {{...}} dan <<...>>
        const re = /\{\{([^}]+)\}\}|<<([^>]+)>>/g;
        let m;
        while ((m = re.exec(fullText)) !== null) {
          const rawKey = (m[1] || m[2] || '').trim().toUpperCase();
          if (dataMap[rawKey] !== undefined) {
            const start = m.index;
            const end = m.index + m[0].length;
            if (!overlaps(start, end)) {
              spans.push({ start, end, value: dataMap[rawKey] });
              used.push({ s: start, e: end });
            }
          }
        }

        // 2. Ganti teks contoh manual (jika dokumen Word tanpa tag)
        for (const rule of activeReplaces) {
          const needle = rule.search;
          let fromIdx = 0;
          while (fromIdx <= fullText.length - needle.length) {
            const pos = fullText.indexOf(needle, fromIdx);
            if (pos === -1) break;
            const end = pos + needle.length;
            if (!overlaps(pos, end)) {
              spans.push({ start: pos, end, value: dataMap[rule.targetKey] });
              used.push({ s: pos, e: end });
            }
            fromIdx = end;
          }
        }

        if (spans.length) {
          this.applySpansToNodes(tNodes, spans);
          changed = true;
        }
      }

      if (changed) {
        zip.file(p, serializer.serializeToString(doc));
      }
    }

    return await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
  }
};
