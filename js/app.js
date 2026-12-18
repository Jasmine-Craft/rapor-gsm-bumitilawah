/* =========================================================================
   js/app.js — PdfVectorRenderer, TemplateManagerModule, PrintEngine & App
   Entry point ES Module aplikasi Rapor GSM Bumi Tilawah
   ========================================================================= */

import {
  SCORE_KEYS,
  DEFAULT_LOGO_SEKOLAH_SVG,
  DEFAULT_LOGO_BUMI_SVG,
  DEFAULT_SETTINGS,
  DEFAULT_STUDENTS,
  AuthAdapter,
  KalkulatorModule
} from './kalkulator.js';

import {
  StorageAdapter,
  IDBStore,
  DocxXmlEngine
} from './storage.js';

/* -----------------------------------------------------------------------
   PdfVectorRenderer — Render PDF Vektor Tajam 100% untuk Template Bawaan
   ----------------------------------------------------------------------- */
const PdfVectorRenderer = {
  _pngCache: new Map(),

  norm(str) {
    return String(str ?? '')
      .replace(/[\u2018\u2019\u2032]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u00A0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  },

  hexToRgb(hex, fallback = [20, 83, 45]) {
    const clean = String(hex || '').replace('#', '').trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  },

  async svgToPngDataUrl(svgStr, size = 280) {
    const cacheKey = `${size}:${svgStr.length}:${svgStr.slice(0, 60)}`;
    if (this._pngCache.has(cacheKey)) return this._pngCache.get(cacheKey);
    return new Promise((resolve) => {
      try {
        const sized = svgStr
          .replace(/width="[^"]*"/, `width="${size}"`)
          .replace(/height="[^"]*"/, `height="${size}"`);
        const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized);
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, size, size);
            ctx.drawImage(img, 0, 0, size, size);
            const out = canvas.toDataURL('image/png');
            this._pngCache.set(cacheKey, out);
            resolve(out);
          } catch (e) {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = url;
      } catch (e) {
        resolve(null);
      }
    });
  },

  async getImageMeta(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl) return resolve(null);
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth || 100, h: img.naturalHeight || 100, dataUrl });
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  },

  drawContainedImage(pdf, meta, x, y, boxW, boxH) {
    if (!meta || !meta.dataUrl) return;
    const ratio = Math.min(boxW / meta.w, boxH / meta.h);
    const w = meta.w * ratio;
    const h = meta.h * ratio;
    const px = x + (boxW - w) / 2;
    const py = y + (boxH - h) / 2;
    const fmt = meta.dataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
    try {
      pdf.addImage(meta.dataUrl, fmt, px, py, w, h, undefined, 'FAST');
    } catch (e) {
      console.warn('drawContainedImage warning:', e);
    }
  },

  async renderPresetSheet(pdf, student, idx, settings, tpl) {
    const isF4 = tpl.paper === 'f4';
    const pageW = isF4 ? 215 : 210;
    const pageH = isF4 ? 330 : 297;
    const marginX = 13;
    const contentW = pageW - marginX * 2;
    let y = Math.max(7, Math.min(20, Number(tpl.marginMm) || 10));

    const fontFam = /arial|inter|helvetica/i.test(tpl.font || '') ? 'helvetica' : 'times';
    const isModern = tpl.id === 'preset-modern-lembaga';
    const isFormal = tpl.id === 'preset-formal-kemenag';
    const accentRgb = this.hexToRgb(tpl.accent || '#14532d', [20, 83, 45]);
    const thFill = isFormal ? [243, 244, 246] : (isModern ? [236, 253, 245] : [232, 245, 233]);
    const secFill = [243, 247, 244];
    const sumFill = [248, 250, 252];

    const kkm = Number(settings.kkmGlobal) || 76;
    const h = KalkulatorModule.hitung(student, kkm);

    if (isFormal) {
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(0.55);
      pdf.rect(marginX - 3, y - 3, contentW + 6, pageH - y * 2 + 6);
      pdf.setLineWidth(0.2);
      pdf.rect(marginX - 1.8, y - 1.8, contentW + 3.6, pageH - y * 2 + 3.6);
    }

    // 1. Kop Surat (mendukung tukar posisi logo kiri/kanan)
    const sekolahLogoUrl = settings.logoKiriData || await this.svgToPngDataUrl(DEFAULT_LOGO_SEKOLAH_SVG, 280);
    const bumiLogoUrl = settings.logoKananData || await this.svgToPngDataUrl(DEFAULT_LOGO_BUMI_SVG, 280);
    const isLogoSwapped = settings.logoPos === 'bumi-left';
    const [logoLeftMeta, logoRightMeta] = await Promise.all([
      this.getImageMeta(isLogoSwapped ? bumiLogoUrl : sekolahLogoUrl),
      this.getImageMeta(isLogoSwapped ? sekolahLogoUrl : bumiLogoUrl)
    ]);

    const logoBox = 18;
    const kopTopY = y;
    const kopCenterX = pageW / 2;
    const kopTextW = contentW - logoBox * 2 - 6;

    pdf.setFont(fontFam, 'bold');
    pdf.setFontSize(13.5);
    const l1 = pdf.splitTextToSize(this.norm(settings.namaLembaga), kopTextW);
    pdf.setFontSize(9.5);
    const l2 = pdf.splitTextToSize(this.norm(settings.subLembaga), kopTextW);
    pdf.setFont(fontFam, 'normal');
    pdf.setFontSize(6.8);
    const l3 = pdf.splitTextToSize(this.norm(settings.legalitas), kopTextW);
    pdf.setFont(fontFam, 'italic');
    pdf.setFontSize(7.6);
    const l4 = pdf.splitTextToSize(this.norm(settings.sekretariat), kopTextW);

    const textBlockH = l1.length * 4.8 + l2.length * 3.8 + l3.length * 3.1 + l4.length * 3.3;
    const kopH = Math.max(logoBox + 2, textBlockH + 4);

    if (isModern) {
      pdf.setFillColor(...accentRgb);
      pdf.roundedRect(marginX, kopTopY, contentW, kopH + 2, 2.5, 2.5, 'F');
    }

    this.drawContainedImage(pdf, logoLeftMeta, marginX + (isModern ? 2 : 0), kopTopY + (kopH - logoBox) / 2 + (isModern ? 1 : 0), logoBox, logoBox);
    this.drawContainedImage(pdf, logoRightMeta, marginX + contentW - logoBox - (isModern ? 2 : 0), kopTopY + (kopH - logoBox) / 2 + (isModern ? 1 : 0), logoBox, logoBox);

    let ty = kopTopY + (kopH - textBlockH) / 2 + (isModern ? 4.4 : 3.4);
    pdf.setFont(fontFam, 'bold');
    pdf.setFontSize(13.5);
    pdf.setTextColor(...(isModern ? [255, 255, 255] : accentRgb));
    pdf.text(l1, kopCenterX, ty, { align: 'center' });
    ty += l1.length * 4.8;

    pdf.setFontSize(9.5);
    pdf.setTextColor(...(isModern ? [236, 253, 245] : [0, 0, 0]));
    pdf.text(l2, kopCenterX, ty, { align: 'center' });
    ty += l2.length * 3.8;

    pdf.setFont(fontFam, 'normal');
    pdf.setFontSize(6.8);
    pdf.setTextColor(...(isModern ? [209, 250, 229] : [0, 0, 0]));
    pdf.text(l3, kopCenterX, ty, { align: 'center' });
    ty += l3.length * 3.1;

    pdf.setFont(fontFam, 'italic');
    pdf.setFontSize(7.6);
    pdf.text(l4, kopCenterX, ty, { align: 'center' });

    y = kopTopY + kopH + (isModern ? 5 : 1.5);
    if (!isModern) {
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(0.75);
      pdf.line(marginX, y, marginX + contentW, y);
      pdf.setLineWidth(0.25);
      pdf.line(marginX, y + 0.9, marginX + contentW, y + 0.9);
      y += 5;
    }

    // 2. Judul Laporan
    pdf.setFont(fontFam, 'bold');
    pdf.setFontSize(10.8);
    pdf.setTextColor(...accentRgb);
    pdf.text('LAPORAN HASIL BELAJAR SISWA', kopCenterX, y, { align: 'center' });
    y += 4.6;
    pdf.setTextColor(0, 0, 0);
    pdf.text('GERAKAN SEKOLAH MENGAJI', kopCenterX, y, { align: 'center' });
    y += 4.6;
    pdf.text(this.norm(settings.judulKopSekolah).toUpperCase(), kopCenterX, y, { align: 'center' });
    y += 4.6;
    pdf.text(`TAHUN PELAJARAN ${this.norm(settings.tahunPelajaran).toUpperCase()}`, kopCenterX, y, { align: 'center' });
    y += 6.2;

    // 3. Identitas Siswa
    pdf.setFontSize(9.5);
    const colL_lbl = marginX;
    const colL_col = marginX + 27;
    const colL_val = marginX + 30;
    const colL_w = 68;
    const colR_lbl = marginX + 101;
    const colR_col = marginX + 129;
    const colR_val = marginX + 132;
    const colR_w = contentW - 132;

    const metaRows = [
      ['No', String(idx + 1), 'Kelas Regular', this.norm(student.kelasReg || '-'), false],
      ['Nama Siswa', this.norm(student.nama), 'GSM', this.norm(student.kelasGsm || '-'), true],
      ['Nama Sekolah', this.norm(settings.namaSekolah), 'Semester', this.norm(settings.semester), false],
      ['Alamat Sekolah', this.norm(settings.alamatSekolah), 'Tahun Pelajaran', this.norm(settings.tahunPelajaran), false]
    ];

    for (const [ll, lv, rl, rv, boldLeft] of metaRows) {
      pdf.setFont(fontFam, 'normal');
      pdf.text(ll, colL_lbl, y);
      pdf.text(':', colL_col, y);
      pdf.setFont(fontFam, boldLeft ? 'bold' : 'normal');
      const lvLines = pdf.splitTextToSize(lv, colL_w);
      pdf.text(lvLines, colL_val, y);

      pdf.setFont(fontFam, 'normal');
      pdf.text(rl, colR_lbl, y);
      pdf.text(':', colR_col, y);
      const rvLines = pdf.splitTextToSize(rv, colR_w);
      pdf.text(rvLines, colR_val, y);

      y += Math.max(lvLines.length, rvLines.length) * 4.4 + 0.6;
    }
    y += 2.5;

    // 4. Tabel Nilai Vektor
    const cW = [contentW * 0.06, contentW * 0.44, contentW * 0.09, contentW * 0.09, contentW * 0.32];
    const cX = [
      marginX,
      marginX + cW[0],
      marginX + cW[0] + cW[1],
      marginX + cW[0] + cW[1] + cW[2],
      marginX + cW[0] + cW[1] + cW[2] + cW[3]
    ];

    const drawCell = (x, cy, w, ch, text, opts = {}) => {
      const { fill = null, bold = false, italic = false, align = 'left', fontSize = 9.3, padX = 2.1 } = opts;
      if (fill) {
        pdf.setFillColor(...fill);
        pdf.rect(x, cy, w, ch, 'F');
      }
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(0.22);
      pdf.rect(x, cy, w, ch, 'S');
      pdf.setTextColor(0, 0, 0);
      pdf.setFont(fontFam, bold && italic ? 'bolditalic' : (bold ? 'bold' : (italic ? 'italic' : 'normal')));
      pdf.setFontSize(fontSize);

      const safeText = this.norm(text);
      const lines = pdf.splitTextToSize(safeText, Math.max(4, w - padX * 2));
      const lineH = fontSize * 0.41;
      const startY = cy + (ch - lines.length * lineH) / 2 + lineH * 0.78;
      const tx = align === 'center' ? x + w / 2 : (align === 'right' ? x + w - padX : x + padX);
      pdf.text(lines, tx, startY, { align });
    };

    const measureRowH = (textsAndWidths, fontSize = 9.2, minH = 5.95) => {
      pdf.setFont(fontFam, 'normal');
      pdf.setFontSize(fontSize);
      let maxLines = 1;
      for (const [txt, w] of textsAndWidths) {
        const lines = pdf.splitTextToSize(this.norm(txt), Math.max(4, w - 4.2));
        if (lines.length > maxLines) maxLines = lines.length;
      }
      return Math.max(minH, maxLines * (fontSize * 0.43) + 2.2);
    };

    const headH = 6.8;
    drawCell(cX[0], y, cW[0], headH, 'No.', { fill: thFill, bold: true, align: 'center', fontSize: 9.4 });
    drawCell(cX[1], y, cW[1], headH, 'Mata Pelajaran', { fill: thFill, bold: true, align: 'center', fontSize: 9.4 });
    drawCell(cX[2], y, cW[2], headH, 'KKM', { fill: thFill, bold: true, align: 'center', fontSize: 9.4 });
    drawCell(cX[3], y, cW[3], headH, 'Nilai', { fill: thFill, bold: true, align: 'center', fontSize: 9.4 });
    drawCell(cX[4], y, cW[4], headH, 'Terbilang', { fill: thFill, bold: true, align: 'center', fontSize: 9.4 });
    y += headH;

    const drawScoreRow = (no, label, val) => {
      const valid = KalkulatorModule.isValidScore(val);
      const displayVal = valid ? String(val) : '-';
      const terb = valid ? KalkulatorModule.terbilang(val) : '-';
      const rh = measureRowH([[label, cW[1]], [terb, cW[4]]], 9.2, 5.9);
      drawCell(cX[0], y, cW[0], rh, String(no), { align: 'center', fontSize: 9.1 });
      drawCell(cX[1], y, cW[1], rh, label, { align: 'left', fontSize: 9.1 });
      drawCell(cX[2], y, cW[2], rh, String(kkm), { align: 'center', fontSize: 9.1 });
      drawCell(cX[3], y, cW[3], rh, displayVal, { align: 'center', bold: valid, fontSize: 9.2 });
      drawCell(cX[4], y, cW[4], rh, terb, { align: 'left', fontSize: 9.1 });
      y += rh;
    };

    const sH = 5.85;
    drawCell(cX[0], y, cW[0], sH, 'A.', { fill: secFill, bold: true, align: 'center', fontSize: 9.1 });
    drawCell(cX[1], y, cW[1], sH, "TAHFIDZUL QUR'AN", { fill: secFill, bold: true, fontSize: 9.1 });
    drawCell(cX[2], y, cW[2], sH, '1', { fill: secFill, bold: true, align: 'center', fontSize: 9.1 });
    drawCell(cX[3], y, cW[3], sH, '2', { fill: secFill, bold: true, align: 'center', fontSize: 9.1 });
    drawCell(cX[4], y, cW[4], sH, '3', { fill: secFill, bold: true, align: 'center', fontSize: 9.1 });
    y += sH;

    const capH = measureRowH([['Capaian tahfidz', cW[1]], [student.capaianTahfidz || '-', cW[2] + cW[3] + cW[4]]], 9.2, 5.95);
    drawCell(cX[0], y, cW[0], capH, '1', { align: 'center', fontSize: 9.1 });
    drawCell(cX[1], y, cW[1], capH, 'Capaian tahfidz', { fontSize: 9.1 });
    drawCell(cX[2], y, cW[2] + cW[3] + cW[4], capH, student.capaianTahfidz || '-', { bold: true, align: 'center', fontSize: 9.1 });
    y += capH;

    drawScoreRow(2, 'Kekuatan hafalan', student.hafalan);
    drawScoreRow(3, 'Tajwid', student.tajwid);
    drawScoreRow(4, 'Fashoha', student.fashoha);

    drawCell(cX[0], y, cW[0], sH, 'B.', { fill: secFill, bold: true, align: 'center', fontSize: 9.1 });
    drawCell(cX[1], y, cW[1] + cW[2] + cW[3] + cW[4], sH, "BACA TULIS QUR'AN", { fill: secFill, bold: true, fontSize: 9.1 });
    y += sH;

    drawScoreRow(1, 'Membaca huruf hijaiyyah bersyakal', student.btq1);
    drawScoreRow(2, 'Membaca huruf hijaiyyah bersambung', student.btq2);
    drawScoreRow(3, 'Membaca potongan ayat dan surat pilihan', student.btq3);
    drawScoreRow(4, 'Kerapian & kejelasan penulisan huruf hijaiyyah', student.btq4);
    drawScoreRow(5, 'Kerapian & kejelasan penulisan potongan ayat', student.btq5);

    drawCell(cX[0], y, cW[0], sH, 'C.', { fill: secFill, bold: true, align: 'center', fontSize: 9.1 });
    drawCell(cX[1], y, cW[1] + cW[2] + cW[3] + cW[4], sH, 'DINIYAH', { fill: secFill, bold: true, fontSize: 9.1 });
    y += sH;

    drawScoreRow(1, 'Aqidah', student.aqidah);
    drawScoreRow(2, 'Akhlak', student.akhlak);
    drawScoreRow(3, 'Fiqih Islam', student.fiqih);

    const sumH = 6.5;
    drawCell(cX[0], y, cW[0] + cW[1], sumH, 'Nilai Rata-Rata', { fill: sumFill, bold: true, fontSize: 9.5, padX: 3.5 });
    drawCell(cX[2], y, cW[2] + cW[3], sumH, h.rataAkhir !== null ? String(h.rataAkhir) : '-', { fill: sumFill, bold: true, align: 'center', fontSize: 10 });
    drawCell(cX[4], y, cW[4], sumH, h.terbilangAkhir, { fill: sumFill, bold: true, fontSize: 9.2 });
    y += sumH;

    drawCell(cX[0], y, cW[0] + cW[1], sumH, 'Predikat', { fill: sumFill, bold: true, fontSize: 9.5, padX: 3.5 });
    drawCell(cX[2], y, cW[2] + cW[3] + cW[4], sumH, h.predikat, { fill: sumFill, bold: true, align: 'center', fontSize: 10.5 });
    y += sumH + 4;

    // 5. Catatan Pengembangan Diri
    drawCell(marginX, y, contentW, 6.0, 'CATATAN PENGEMBANGAN DIRI', { fill: thFill, bold: true, align: 'center', fontSize: 9.2 });
    y += 6.0;
    const noteText = this.norm(h.catatanFinal);
    pdf.setFont(fontFam, 'italic');
    pdf.setFontSize(9.2);
    const noteLines = pdf.splitTextToSize(noteText, contentW - 10);
    const noteH = Math.max(12.5, noteLines.length * 4.2 + 5);
    drawCell(marginX, y, contentW, noteH, noteText, { italic: true, align: 'center', fontSize: 9.2, padX: 5 });
    y += noteH + 6;

    // 6. Tanda Tangan Adaptif
    const ttdH_mm = Math.max(9, Math.min(22, (Number(settings.ttdHeight) || 54) * 0.24));
    const colLeftCx = marginX + contentW * 0.25;
    const colRightCx = marginX + contentW * 0.75;
    const halfMaxW = contentW * 0.46;

    const labelKepsek = this.norm(tpl.labelKepsek || `Kepala ${settings.namaSekolah} Lumajang`);
    const labelKetua = this.norm(tpl.labelKetua || 'Ketua Bumi Tilawah Lumajang');
    const labelWali = this.norm(tpl.labelWali || 'Guru Kelas GSM');

    const drawUnderlinedName = (name, cx, ny) => {
      const clean = this.norm(name);
      let fz = 9.4;
      pdf.setFont(fontFam, 'bold');
      pdf.setFontSize(fz);
      while (fz > 7.4 && pdf.getTextWidth(clean) > halfMaxW) {
        fz -= 0.3;
        pdf.setFontSize(fz);
      }
      const lines = pdf.splitTextToSize(clean, halfMaxW);
      pdf.setTextColor(0, 0, 0);
      pdf.text(lines, cx, ny, { align: 'center' });
      const lastLine = lines[lines.length - 1];
      const tw = pdf.getTextWidth(lastLine);
      const uy = ny + (lines.length - 1) * 3.8 + 0.9;
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(0.35);
      pdf.line(cx - tw / 2 - 0.8, uy, cx + tw / 2 + 0.8, uy);
      return uy;
    };

    const [guruTtdMeta, kepsekTtdMeta, ketuaTtdMeta] = await Promise.all([
      this.getImageMeta(settings.ttdGuruData),
      this.getImageMeta(settings.ttdKepsekData),
      this.getImageMeta(settings.ttdKetuaData)
    ]);

    pdf.setFont(fontFam, 'normal');
    pdf.setFontSize(9.4);
    pdf.text(this.norm(settings.tempatTanggal), colRightCx, y, { align: 'center' });
    y += 4.3;
    pdf.text('Orang Tua/Wali', colLeftCx, y, { align: 'center' });
    pdf.text(labelWali, colRightCx, y, { align: 'center' });
    if (guruTtdMeta) this.drawContainedImage(pdf, guruTtdMeta, colRightCx - 20, y + 1.5, 40, ttdH_mm - 2);
    y += ttdH_mm + 2.5;
    pdf.setFont(fontFam, 'normal');
    pdf.text('................................', colLeftCx, y, { align: 'center' });
    drawUnderlinedName(settings.guruGsm, colRightCx, y);
    y += 6.2;

    pdf.setFont(fontFam, 'normal');
    pdf.setFontSize(9.4);
    pdf.text('Mengetahui,', kopCenterX, y, { align: 'center' });
    y += 4.8;

    const drawKepsekBlock = (cx, topY) => {
      pdf.setFont(fontFam, 'normal');
      pdf.setFontSize(9.3);
      pdf.text(labelKepsek, cx, topY, { align: 'center' });
      if (kepsekTtdMeta) this.drawContainedImage(pdf, kepsekTtdMeta, cx - 20, topY + 1.5, 40, ttdH_mm - 2);
      const uy = drawUnderlinedName(settings.kepalaSekolah, cx, topY + ttdH_mm + 2.5);
      pdf.setFont(fontFam, 'normal');
      pdf.setFontSize(8.8);
      pdf.text(this.norm(settings.nipKepsek), cx, uy + 3.6, { align: 'center' });
    };

    const drawKetuaBlock = (cx, topY) => {
      pdf.setFont(fontFam, 'normal');
      pdf.setFontSize(9.3);
      pdf.text(labelKetua, cx, topY, { align: 'center' });
      if (ketuaTtdMeta) this.drawContainedImage(pdf, ketuaTtdMeta, cx - 20, topY + 1.5, 40, ttdH_mm - 2);
      drawUnderlinedName(settings.ketuaBumi, cx, topY + ttdH_mm + 2.5);
    };

    if (settings.ttdPos === 'ketua-left') {
      drawKetuaBlock(colLeftCx, y);
      drawKepsekBlock(colRightCx, y);
    } else {
      drawKepsekBlock(colLeftCx, y);
      drawKetuaBlock(colRightCx, y);
    }

    // 7. Footer Motto Rapor (Tulis Miring)
    const motto = this.norm(settings.mottoFooter || 'Mencetak Generasi Qurani Berprestasi');
    const footerY = Math.max(y + ttdH_mm + 12, pageH - 11);
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.25);
    pdf.line(marginX, footerY - 4.2, marginX + contentW, footerY - 4.2);
    pdf.setFont(fontFam, 'italic');
    pdf.setFontSize(8.6);
    pdf.setTextColor(71, 85, 105);
    pdf.text(motto, kopCenterX, footerY, { align: 'center' });
    pdf.setTextColor(0, 0, 0);
  }
};

/* -----------------------------------------------------------------------
   TemplateManagerModule — Preset, Import DOCX Presisi, HTML+CSS & JSON
   ----------------------------------------------------------------------- */
const TemplateManagerModule = {
  customTemplates: [],
  activeId: 'preset-bumi-tilawah',

  PRESETS: [
    {
      id: 'preset-bumi-tilawah',
      name: 'Resmi Bumi Tilawah × SDN',
      isPreset: true,
      sourceType: 'preset',
      paper: 'a4',
      marginMm: 10,
      font: '"Times New Roman", Times, Georgia, serif',
      accent: '#14532d',
      labelKepsek: 'Kepala Sekolah',
      labelKetua: 'Ketua Bumi Tilawah Lumajang',
      labelWali: 'Guru Kelas GSM',
      autoDocxBorders: false,
      customHtml: null,
      customMap: {}
    },
    {
      id: 'preset-modern-lembaga',
      name: 'Modern Minimalis (Lembaga / TPQ)',
      isPreset: true,
      sourceType: 'preset',
      paper: 'a4',
      marginMm: 10,
      font: 'Inter, system-ui, sans-serif',
      accent: '#065f46',
      labelKepsek: 'Kepala Sekolah / Lembaga',
      labelKetua: 'Ketua Yayasan / Lembaga',
      labelWali: 'Ustadz / Ustadzah Pengampu',
      autoDocxBorders: false,
      customHtml: null,
      customMap: {}
    },
    {
      id: 'preset-formal-kemenag',
      name: 'Formal Klasik (Madrasah / SDIT)',
      isPreset: true,
      sourceType: 'preset',
      paper: 'a4',
      marginMm: 10,
      font: 'Georgia, "Times New Roman", serif',
      accent: '#111827',
      labelKepsek: 'Kepala Madrasah / Sekolah',
      labelKetua: 'Ketua Komite / Lembaga',
      labelWali: 'Wali Kelas',
      autoDocxBorders: false,
      customHtml: null,
      customMap: {}
    }
  ],

  TAG_GROUPS: [
    { group: 'Identitas Lembaga', tags: ['{{NAMA_LEMBAGA}}', '{{SUBJUDUL_LEMBAGA}}', '{{LEGALITAS_LEMBAGA}}', '{{ALAMAT_LEMBAGA}}', '{{NAMA_SEKOLAH}}', '{{ALAMAT_SEKOLAH}}', '{{KEPALA_SEKOLAH}}', '{{NIP_KEPSEK}}', '{{KETUA_LEMBAGA}}', '{{WALI_KELAS}}', '{{SEMESTER}}', '{{TAHUN_PELAJARAN}}', '{{TANGGAL_RAPOR}}', '{{MOTTO_FOOTER}}', '{{LOGO_KIRI}}', '{{LOGO_KANAN}}'] },
    { group: 'Identitas Siswa', tags: ['{{NO}}', '{{NAMA_SISWA}}', '{{KELAS_REG}}', '{{KELAS_GSM}}', '{{CAPAIAN_TAHFIDZ}}'] },
    { group: 'Nilai & Terbilang', tags: ['{{NILAI_HAFALAN}}', '{{TERBILANG_HAFALAN}}', '{{NILAI_TAJWID}}', '{{TERBILANG_TAJWID}}', '{{NILAI_FASHOHA}}', '{{TERBILANG_FASHOHA}}', '{{NILAI_BTQ_SYAKAL}}', '{{NILAI_BTQ_SAMBUNG}}', '{{NILAI_BTQ_AYAT}}', '{{NILAI_BTQ_TULIS_HURUF}}', '{{NILAI_BTQ_TULIS_AYAT}}', '{{NILAI_AQIDAH}}', '{{NILAI_AKHLAK}}', '{{NILAI_FIQIH}}'] },
    { group: 'Ringkasan Bulat', tags: ['{{RATA_TAHFIDZ}}', '{{RATA_BTQ}}', '{{RATA_DINIYAH}}', '{{RATA_RATA}}', '{{TERBILANG_RATA}}', '{{PREDIKAT}}', '{{CATATAN}}'] },
    { group: 'Blok Siap Pakai', tags: ['{{KOP_SURAT}}', '{{IDENTITAS_SISWA}}', '{{TABEL_NILAI_LENGKAP}}', '{{BLOK_TTD}}'] }
  ],

  MAPPER_OPTIONS: [
    { value: '', label: '— Abaikan / Biarkan —' },
    { value: 'NAMA_SISWA', label: 'Nama Siswa' },
    { value: 'KELAS_REG', label: 'Kelas Regular' },
    { value: 'KELAS_GSM', label: 'Kelas GSM' },
    { value: 'CAPAIAN_TAHFIDZ', label: 'Capaian Tahfidz' },
    { value: 'NILAI_HAFALAN', label: 'Nilai Kekuatan Hafalan' },
    { value: 'TERBILANG_HAFALAN', label: 'Terbilang Hafalan' },
    { value: 'NILAI_TAJWID', label: 'Nilai Tajwid' },
    { value: 'NILAI_FASHOHA', label: 'Nilai Fashoha' },
    { value: 'RATA_RATA', label: 'Rata-Rata Akhir (Bulat)' },
    { value: 'TERBILANG_RATA', label: 'Terbilang Rata-Rata' },
    { value: 'PREDIKAT', label: 'Predikat' },
    { value: 'CATATAN', label: 'Catatan Pengembangan Diri' },
    { value: 'NAMA_SEKOLAH', label: 'Nama Sekolah' },
    { value: 'KEPALA_SEKOLAH', label: 'Kepala Sekolah' },
    { value: 'KETUA_LEMBAGA', label: 'Ketua Lembaga' },
    { value: 'WALI_KELAS', label: 'Wali / Guru GSM' },
    { value: 'TANGGAL_RAPOR', label: 'Tanggal Rapor' }
  ],

  async init() {
    this.customTemplates = StorageAdapter.loadTemplates();
    this.activeId = StorageAdapter.loadActiveTemplateId();
    for (const t of this.customTemplates) {
      if (t.sourceType === 'docx-native' && !t._docxBuffer) {
        const b64 = await IDBStore.get('docx_' + t.id);
        if (b64) t._docxBase64 = b64;
      }
      if (t.sourceType === 'html' && t.hasIdbContent) {
        const saved = await IDBStore.get('html_' + t.id);
        if (saved) {
          t.customCss = saved.customCss || '';
          t.customHtml = saved.customHtml || '';
        }
      }
    }
    if (!this.getAll().some(t => t.id === this.activeId)) {
      this.activeId = 'preset-bumi-tilawah';
    }
  },

  getAll() {
    return [...this.PRESETS, ...this.customTemplates];
  },

  getActive() {
    return this.getAll().find(t => t.id === this.activeId) || this.PRESETS[0];
  },

  setActive(id) {
    if (!this.getAll().some(t => t.id === id)) return;
    this.activeId = id;
    StorageAdapter.saveActiveTemplateId(id);
  },

  saveCustom() {
    const lightweight = this.customTemplates.map(t => {
      const copy = { ...t };
      delete copy._docxBase64;
      delete copy._docxBuffer;
      if (t.sourceType === 'html' && (t.customHtml?.length || 0) + (t.customCss?.length || 0) > 120000) {
        copy.hasIdbContent = true;
        copy.customHtml = '';
        copy.customCss = '';
        IDBStore.set('html_' + t.id, { customHtml: t.customHtml || '', customCss: t.customCss || '' });
      }
      return copy;
    });
    return StorageAdapter.saveTemplates(lightweight);
  },

  async getDocxArrayBuffer(tpl) {
    if (!tpl) return null;
    if (tpl._docxBase64) return DocxXmlEngine.base64ToArrayBuffer(tpl._docxBase64);
    const b64 = await IDBStore.get('docx_' + tpl.id);
    if (b64) {
      tpl._docxBase64 = b64;
      return DocxXmlEngine.base64ToArrayBuffer(b64);
    }
    return null;
  },

  sanitizeHtmlDocument(rawHtml) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(rawHtml, 'text/html');
      doc.querySelectorAll('script, iframe, object, embed, form').forEach(el => el.remove());

      const styles = [];
      doc.querySelectorAll('style').forEach(st => {
        const css = (st.textContent || '')
          .replace(/@import\s+url\s*\(\s*['"]?\s*javascript:[^)]*\)/gi, '')
          .replace(/expression\s*\(/gi, '/*blocked*/(');
        styles.push(css);
        st.remove();
      });

      doc.querySelectorAll('*').forEach(el => {
        [...el.attributes].forEach(attr => {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on')) el.removeAttribute(attr.name);
          if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value)) {
            el.removeAttribute(attr.name);
          }
        });
      });
      return {
        customCss: styles.join('\n'),
        customHtml: doc.body.innerHTML
      };
    } catch (e) {
      return { customCss: '', customHtml: rawHtml };
    }
  },

  sanitizeHtml(rawHtml) {
    return this.sanitizeHtmlDocument(rawHtml).customHtml;
  },

  buildDataMap(student, idx, settings, tpl) {
    const kkm = Number(settings.kkmGlobal) || 76;
    const h = KalkulatorModule.hitung(student, kkm);
    const valOrDash = (v) => KalkulatorModule.isValidScore(v) ? String(v) : '-';
    const terbOrDash = (v) => KalkulatorModule.isValidScore(v) ? KalkulatorModule.terbilang(v) : '-';
    const safeTpl = tpl || {};
    const esc = (s) => PrintEngine.esc(s);
    const ttdH = Number(settings.ttdHeight) || 54;

    const logoSekolah = settings.logoKiriData
      ? `<img src="${settings.logoKiriData}" style="width:68px;height:68px;object-fit:contain;" alt="Logo Sekolah" />`
      : DEFAULT_LOGO_SEKOLAH_SVG;
    const logoBumi = settings.logoKananData
      ? `<img src="${settings.logoKananData}" style="width:68px;height:68px;object-fit:contain;" alt="Logo Bumi Tilawah" />`
      : DEFAULT_LOGO_BUMI_SVG;
    const isLogoSwapped = settings.logoPos === 'bumi-left';
    const logoKiri = isLogoSwapped ? logoBumi : logoSekolah;
    const logoKanan = isLogoSwapped ? logoSekolah : logoBumi;

    const labelKepsek = safeTpl.labelKepsek || `Kepala ${settings.namaSekolah} Lumajang`;
    const labelKetua = safeTpl.labelKetua || 'Ketua Bumi Tilawah Lumajang';
    const labelWali = safeTpl.labelWali || 'Guru Kelas GSM';
    const ttdImg = (dataUrl) => dataUrl ? `<img src="${dataUrl}" style="max-height:100%;max-width:150px;object-fit:contain;" alt="TTD" />` : '';

    const blokKopHtml = `
      <div class="rapor-kop" style="display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:3.5px double #000;padding-bottom:6px;margin-bottom:10px;">
        <div class="rapor-kop-logo" style="flex:0 0 74px;text-align:center;">${logoKiri}</div>
        <div class="rapor-kop-text" style="flex:1;text-align:center;padding:0 4px;">
          <div class="rapor-kop-title" style="font-size:14.5pt;font-weight:bold;color:${safeTpl.accent || '#14532d'};">${esc(settings.namaLembaga)}</div>
          <div class="rapor-kop-sub" style="font-size:10pt;font-weight:bold;">${esc(settings.subLembaga)}</div>
          <div class="rapor-kop-legal" style="font-size:7.4pt;">${esc(settings.legalitas)}</div>
          <div class="rapor-kop-addr" style="font-size:8.2pt;font-style:italic;">${esc(settings.sekretariat)}</div>
        </div>
        <div class="rapor-kop-logo" style="flex:0 0 74px;text-align:center;">${logoKanan}</div>
      </div>`;

    const blokIdentitasHtml = `
      <table class="rapor-meta" style="width:100%;border-collapse:collapse;margin-bottom:9px;font-size:10pt;">
        <tr><td style="width:17%;border:none;">No</td><td style="width:2%;border:none;">:</td><td style="width:36%;border:none;">${idx + 1}</td><td style="width:18%;border:none;">Kelas Regular</td><td style="width:2%;border:none;">:</td><td style="width:25%;border:none;">${esc(student.kelasReg || '-')}</td></tr>
        <tr><td style="border:none;">Nama Siswa</td><td style="border:none;">:</td><td style="border:none;"><strong>${esc(student.nama)}</strong></td><td style="border:none;">GSM</td><td style="border:none;">:</td><td style="border:none;">${esc(student.kelasGsm || '-')}</td></tr>
        <tr><td style="border:none;">Nama Sekolah</td><td style="border:none;">:</td><td style="border:none;">${esc(settings.namaSekolah)}</td><td style="border:none;">Semester</td><td style="border:none;">:</td><td style="border:none;">${esc(settings.semester)}</td></tr>
        <tr><td style="border:none;">Alamat Sekolah</td><td style="border:none;">:</td><td style="border:none;">${esc(settings.alamatSekolah)}</td><td style="border:none;">Tahun Pelajaran</td><td style="border:none;">:</td><td style="border:none;">${esc(settings.tahunPelajaran)}</td></tr>
      </table>`;

    const rowScore = (no, label, val) => `
      <tr>
        <td style="border:1px solid #000;padding:3.6px 6px;text-align:center;">${no}</td>
        <td style="border:1px solid #000;padding:3.6px 6px;">${esc(label)}</td>
        <td style="border:1px solid #000;padding:3.6px 6px;text-align:center;">${kkm}</td>
        <td style="border:1px solid #000;padding:3.6px 6px;text-align:center;font-weight:${KalkulatorModule.isValidScore(val) ? 'bold' : 'normal'};">${valOrDash(val)}</td>
        <td style="border:1px solid #000;padding:3.6px 6px;">${esc(terbOrDash(val))}</td>
      </tr>`;

    const blokTabelNilaiHtml = `
      <table class="rapor-nilai" style="width:100%;border-collapse:collapse;font-size:9.8pt;margin-bottom:8px;">
        <thead>
          <tr>
            <th style="width:6%;border:1px solid #000;background:#e8f5e9;padding:4px;text-align:center;">No.</th>
            <th style="width:44%;border:1px solid #000;background:#e8f5e9;padding:4px;text-align:center;">Mata Pelajaran</th>
            <th style="width:9%;border:1px solid #000;background:#e8f5e9;padding:4px;text-align:center;">KKM</th>
            <th style="width:9%;border:1px solid #000;background:#e8f5e9;padding:4px;text-align:center;">Nilai</th>
            <th style="width:32%;border:1px solid #000;background:#e8f5e9;padding:4px;text-align:center;">Terbilang</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;">A.</td><td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;padding:3px 6px;">TAHFIDZUL QUR'AN</td><td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;">1</td><td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;">2</td><td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;">3</td></tr>
          <tr><td style="border:1px solid #000;text-align:center;">1</td><td style="border:1px solid #000;padding:3.6px 6px;">Capaian tahfidz</td><td colspan="3" style="border:1px solid #000;padding:3.6px 6px;text-align:center;font-weight:bold;">${esc(student.capaianTahfidz || '-')}</td></tr>
          ${rowScore(2, 'Kekuatan hafalan', student.hafalan)}
          ${rowScore(3, 'Tajwid', student.tajwid)}
          ${rowScore(4, 'Fashoha', student.fashoha)}
          <tr><td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;">B.</td><td colspan="4" style="border:1px solid #000;background:#f3f7f4;font-weight:bold;padding:3px 6px;">BACA TULIS QUR'AN</td></tr>
          ${rowScore(1, 'Membaca huruf hijaiyyah bersyakal', student.btq1)}
          ${rowScore(2, 'Membaca huruf hijaiyyah bersambung', student.btq2)}
          ${rowScore(3, 'Membaca potongan ayat dan surat pilihan', student.btq3)}
          ${rowScore(4, 'Kerapian & kejelasan penulisan huruf hijaiyyah', student.btq4)}
          ${rowScore(5, 'Kerapian & kejelasan penulisan potongan ayat', student.btq5)}
          <tr><td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;">C.</td><td colspan="4" style="border:1px solid #000;background:#f3f7f4;font-weight:bold;padding:3px 6px;">DINIYAH</td></tr>
          ${rowScore(1, 'Aqidah', student.aqidah)}
          ${rowScore(2, 'Akhlak', student.akhlak)}
          ${rowScore(3, 'Fiqih Islam', student.fiqih)}
          <tr><td colspan="2" style="border:1px solid #000;background:#f8fafc;font-weight:bold;padding:4px 8px;">Nilai Rata-Rata</td><td colspan="2" style="border:1px solid #000;background:#f8fafc;font-weight:bold;text-align:center;">${h.rataAkhir !== null ? h.rataAkhir : '-'}</td><td style="border:1px solid #000;background:#f8fafc;font-weight:bold;padding:4px 6px;">${esc(h.terbilangAkhir)}</td></tr>
          <tr><td colspan="2" style="border:1px solid #000;background:#f8fafc;font-weight:bold;padding:4px 8px;">Predikat</td><td colspan="3" style="border:1px solid #000;background:#f8fafc;font-weight:bold;text-align:center;">${esc(h.predikat)}</td></tr>
        </tbody>
      </table>`;

    const blokKepsek = `<td style="width:50%;text-align:center;vertical-align:top;border:none;padding:2px 6px;"><div>${esc(labelKepsek)}</div><div style="height:${ttdH}px;display:flex;align-items:center;justify-content:center;">${ttdImg(settings.ttdKepsekData)}</div><div><span style="display:inline-block;border-bottom:1.5px solid #000;font-weight:bold;">${esc(settings.kepalaSekolah)}</span></div><div style="font-size:9pt;">${esc(settings.nipKepsek)}</div></td>`;
    const blokKetua = `<td style="width:50%;text-align:center;vertical-align:top;border:none;padding:2px 6px;"><div>${esc(labelKetua)}</div><div style="height:${ttdH}px;display:flex;align-items:center;justify-content:center;">${ttdImg(settings.ttdKetuaData)}</div><div><span style="display:inline-block;border-bottom:1.5px solid #000;font-weight:bold;">${esc(settings.ketuaBumi)}</span></div></td>`;
    const blokTtdHtml = `
      <table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:9.8pt;">
        <tr>
          <td style="width:50%;text-align:center;vertical-align:top;border:none;padding:2px 6px;"><div>&nbsp;</div><div>Orang Tua/Wali</div><div style="height:${ttdH}px;"></div><div>................................</div></td>
          <td style="width:50%;text-align:center;vertical-align:top;border:none;padding:2px 6px;"><div>${esc(settings.tempatTanggal)}</div><div>${esc(labelWali)}</div><div style="height:${ttdH}px;display:flex;align-items:center;justify-content:center;">${ttdImg(settings.ttdGuruData)}</div><div><span style="display:inline-block;border-bottom:1.5px solid #000;font-weight:bold;">${esc(settings.guruGsm)}</span></div></td>
        </tr>
      </table>
      <div style="text-align:center;font-size:9.8pt;margin:6px 0 2px 0;">Mengetahui,</div>
      <table style="width:100%;border-collapse:collapse;font-size:9.8pt;">
        <tr>${settings.ttdPos === 'ketua-left' ? blokKetua + blokKepsek : blokKepsek + blokKetua}</tr>
      </table>`;

    const map = {
      NAMA_LEMBAGA: settings.namaLembaga || '',
      SUBJUDUL_LEMBAGA: settings.subLembaga || '',
      LEGALITAS_LEMBAGA: settings.legalitas || '',
      ALAMAT_LEMBAGA: settings.sekretariat || '',
      JUDUL_KOP_SEKOLAH: settings.judulKopSekolah || '',
      NAMA_SEKOLAH: settings.namaSekolah || '',
      ALAMAT_SEKOLAH: settings.alamatSekolah || '',
      KEPALA_SEKOLAH: settings.kepalaSekolah || '',
      NIP_KEPSEK: settings.nipKepsek || '',
      KETUA_LEMBAGA: settings.ketuaBumi || '',
      KETUA_BUMI: settings.ketuaBumi || '',
      WALI_KELAS: settings.guruGsm || '',
      GURU_GSM: settings.guruGsm || '',
      SEMESTER: settings.semester || '',
      TAHUN_PELAJARAN: settings.tahunPelajaran || '',
      TANGGAL_RAPOR: settings.tempatTanggal || '',
      MOTTO_FOOTER: settings.mottoFooter || 'Mencetak Generasi Qurani Berprestasi',
      KKM: String(kkm),
      LOGO_KIRI: logoKiri,
      LOGO_KANAN: logoKanan,
      LOGO_SEKOLAH: logoSekolah,
      LOGO_BUMI: logoBumi,

      NO: String(idx + 1),
      NAMA_SISWA: student.nama || '',
      NAMA: student.nama || '',
      KELAS_REG: student.kelasReg || '-',
      'KELAS REGULAR': student.kelasReg || '-',
      KELAS_GSM: student.kelasGsm || '-',
      GSM: student.kelasGsm || '-',
      CAPAIAN_TAHFIDZ: student.capaianTahfidz || '-',

      NILAI_HAFALAN: valOrDash(student.hafalan),
      HAFALAN: valOrDash(student.hafalan),
      'KEKUATAN HAFALAN': valOrDash(student.hafalan),
      TERBILANG_HAFALAN: terbOrDash(student.hafalan),
      NILAI_TAJWID: valOrDash(student.tajwid),
      TAJWID: valOrDash(student.tajwid),
      TERBILANG_TAJWID: terbOrDash(student.tajwid),
      NILAI_FASHOHA: valOrDash(student.fashoha),
      FASHOHA: valOrDash(student.fashoha),
      TERBILANG_FASHOHA: terbOrDash(student.fashoha),

      NILAI_BTQ_SYAKAL: valOrDash(student.btq1),
      TERBILANG_BTQ_SYAKAL: terbOrDash(student.btq1),
      NILAI_BTQ_SAMBUNG: valOrDash(student.btq2),
      TERBILANG_BTQ_SAMBUNG: terbOrDash(student.btq2),
      NILAI_BTQ_AYAT: valOrDash(student.btq3),
      TERBILANG_BTQ_AYAT: terbOrDash(student.btq3),
      NILAI_BTQ_TULIS_HURUF: valOrDash(student.btq4),
      TERBILANG_BTQ_TULIS_HURUF: terbOrDash(student.btq4),
      NILAI_BTQ_TULIS_AYAT: valOrDash(student.btq5),
      TERBILANG_BTQ_TULIS_AYAT: terbOrDash(student.btq5),

      NILAI_AQIDAH: valOrDash(student.aqidah),
      AQIDAH: valOrDash(student.aqidah),
      TERBILANG_AQIDAH: terbOrDash(student.aqidah),
      NILAI_AKHLAK: valOrDash(student.akhlak),
      AKHLAK: valOrDash(student.akhlak),
      TERBILANG_AKHLAK: terbOrDash(student.akhlak),
      NILAI_FIQIH: valOrDash(student.fiqih),
      FIQIH: valOrDash(student.fiqih),
      TERBILANG_FIQIH: terbOrDash(student.fiqih),

      RATA_TAHFIDZ: h.rataTahfidz !== null ? String(h.rataTahfidz) : '-',
      RATA_BTQ: h.rataBtq !== null ? String(h.rataBtq) : '-',
      RATA_DINIYAH: h.rataDin !== null ? String(h.rataDin) : '-',
      RATA_RATA: h.rataAkhir !== null ? String(h.rataAkhir) : '-',
      'RATA-RATA': h.rataAkhir !== null ? String(h.rataAkhir) : '-',
      TERBILANG_RATA: h.terbilangAkhir,
      TERBILANG_RATA_RATA: h.terbilangAkhir,
      PREDIKAT: h.predikat,
      CATATAN: h.catatanFinal,
      CATATAN_SISWA: h.catatanFinal,
      'CATATAN SISWA': h.catatanFinal,

      KOP_SURAT: blokKopHtml,
      IDENTITAS_SISWA: blokIdentitasHtml,
      TABEL_NILAI_LENGKAP: blokTabelNilaiHtml,
      BLOK_TTD: blokTtdHtml
    };

    if (safeTpl.customMap && typeof safeTpl.customMap === 'object') {
      Object.entries(safeTpl.customMap).forEach(([rawTag, targetKey]) => {
        if (targetKey && map[targetKey] !== undefined) {
          map[String(rawTag).toUpperCase().trim()] = map[targetKey];
        }
      });
    }

    return map;
  },

  scanTags(html) {
    const text = String(html || '').replace(/&lt;&lt;/g, '<<').replace(/&gt;&gt;/g, '>>');
    const found = new Set();
    const re = /\{\{([^}]+)\}\}|<<([^>]+)>>/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const clean = (m[1] || m[2] || '').replace(/<[^>]*>/g, '').trim();
      if (clean && clean.length < 80) found.add(clean);
    }
    return [...found];
  },

  replacePlaceholders(html, dataMap, textReplacements = []) {
    let out = String(html || '').replace(/&lt;&lt;/g, '<<').replace(/&gt;&gt;/g, '>>');
    out = out.replace(/\{\{([^}]+)\}\}/g, (match, inner) => {
      const key = inner.replace(/<[^>]*>/g, '').trim().toUpperCase();
      return dataMap[key] !== undefined ? dataMap[key] : match;
    });
    out = out.replace(/<<([^>]+)>>/g, (match, inner) => {
      const key = inner.replace(/<[^>]*>/g, '').trim().toUpperCase();
      return dataMap[key] !== undefined ? dataMap[key] : match;
    });
    const activeRules = (textReplacements || [])
      .filter(r => r && r.search && r.search.trim() && r.targetKey && dataMap[r.targetKey] !== undefined)
      .sort((a, b) => b.search.length - a.search.length);
    for (const rule of activeRules) {
      out = out.split(rule.search).join(String(dataMap[rule.targetKey]));
    }
    return out;
  },

  async handleImportFile(file, autoDocxBorders = false) {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    const baseName = file.name.replace(/\.[^.]+$/, '');

    if (ext === 'docx') {
      const arrayBuffer = await file.arrayBuffer();

      if (typeof window.JSZip !== 'undefined' && typeof window.docx !== 'undefined' && typeof window.docx.renderAsync === 'function') {
        try {
          const paperDetected = await DocxXmlEngine.detectPageSize(arrayBuffer);
          const detectedTags = await DocxXmlEngine.inspectDocx(arrayBuffer);
          const id = 'tpl_' + Date.now();
          const b64 = DocxXmlEngine.arrayBufferToBase64(arrayBuffer);

          const newTpl = {
            id,
            name: `${baseName} (Word Presisi)`,
            isPreset: false,
            sourceType: 'docx-native',
            paper: paperDetected,
            marginMm: 10,
            font: '"Times New Roman", Times, Georgia, serif',
            accent: '#14532d',
            labelKepsek: 'Kepala Sekolah',
            labelKetua: 'Ketua Bumi Tilawah Lumajang',
            labelWali: 'Guru Kelas GSM',
            autoDocxBorders: false,
            customCss: '',
            customHtml: null,
            customMap: {},
            textReplacements: [],
            detectedTags,
            _docxBase64: b64
          };

          await IDBStore.set('docx_' + id, b64);
          this.customTemplates.push(newTpl);
          this.saveCustom();
          this.setActive(newTpl.id);
          await App.renderTemplateManager();
          await App.renderPreview();

          if (detectedTags.length > 0) {
            App.toast(`Template Word "${file.name}" berhasil diimpor (${detectedTags.length} tag terdeteksi, tata letak asli terjaga)!`, 'success');
          } else {
            App.toast(`Template Word "${file.name}" dimuat persis seperti aslinya. Gunakan "Peta Ganti Teks" jika ingin mengganti teks contoh otomatis.`, 'info');
          }
          return;
        } catch (err) {
          console.warn('Native docx engine fallback ke Mammoth:', err);
        }
      }

      if (typeof window.mammoth === 'undefined') {
        App.toast('Library pemroses Word gagal dimuat (periksa koneksi internet).', 'error');
        return;
      }
      try {
        const result = await window.mammoth.convertToHtml(
          { arrayBuffer },
          {
            convertImage: window.mammoth.images.imgElement(async (image) => {
              const b64 = await image.read('base64');
              return { src: `data:${image.contentType};base64,${b64}` };
            })
          }
        );
        const cleanHtml = this.sanitizeHtml(result.value);
        const newTpl = {
          id: 'tpl_' + Date.now(),
          name: `${baseName} (Word Fallback)`,
          isPreset: false,
          sourceType: 'docx',
          paper: 'a4',
          marginMm: 10,
          font: '"Times New Roman", Times, Georgia, serif',
          accent: '#14532d',
          labelKepsek: 'Kepala Sekolah',
          labelKetua: 'Ketua Bumi Tilawah Lumajang',
          labelWali: 'Guru Kelas GSM',
          autoDocxBorders: Boolean(autoDocxBorders),
          customCss: '',
          customHtml: cleanHtml,
          customMap: {},
          textReplacements: []
        };
        this.customTemplates.push(newTpl);
        this.saveCustom();
        this.setActive(newTpl.id);
        await App.renderTemplateManager();
        await App.renderPreview();
        App.toast(`Template Word "${file.name}" diimpor (mode fallback Mammoth).`, 'info');
      } catch (err) {
        console.error('DOCX import error:', err);
        App.toast('Gagal membaca file .docx: ' + err.message, 'error');
      }
    } else if (ext === 'html' || ext === 'htm') {
      try {
        const raw = await file.text();
        const parsed = this.sanitizeHtmlDocument(raw);
        const newTpl = {
          id: 'tpl_' + Date.now(),
          name: `${baseName} (HTML)`,
          isPreset: false,
          sourceType: 'html',
          paper: 'a4',
          marginMm: 10,
          font: '"Times New Roman", Times, Georgia, serif',
          accent: '#14532d',
          labelKepsek: 'Kepala Sekolah',
          labelKetua: 'Ketua Bumi Tilawah Lumajang',
          labelWali: 'Guru Kelas GSM',
          autoDocxBorders: false,
          customCss: parsed.customCss,
          customHtml: parsed.customHtml,
          customMap: {},
          textReplacements: []
        };
        this.customTemplates.push(newTpl);
        this.saveCustom();
        this.setActive(newTpl.id);
        await App.renderTemplateManager();
        await App.renderPreview();
        App.toast(`Template HTML "${file.name}" berhasil diimpor lengkap dengan CSS-nya!`, 'success');
      } catch (err) {
        App.toast('Gagal membaca file HTML: ' + err.message, 'error');
      }
    } else if (ext === 'json') {
      try {
        const data = JSON.parse(await file.text());
        if (!data || !data.name) throw new Error('Format paket template JSON tidak valid.');
        const id = 'tpl_' + Date.now();
        const newTpl = { ...data, id, isPreset: false };
        if (newTpl.sourceType === 'docx-native' && data._docxBase64) {
          await IDBStore.set('docx_' + id, data._docxBase64);
          newTpl._docxBase64 = data._docxBase64;
        }
        this.customTemplates.push(newTpl);
        this.saveCustom();
        this.setActive(newTpl.id);
        await App.renderTemplateManager();
        await App.renderPreview();
        App.toast(`Paket template "${newTpl.name}" berhasil diimpor!`, 'success');
      } catch (err) {
        App.toast('Gagal impor paket JSON: ' + err.message, 'error');
      }
    } else {
      App.toast('Format file tidak didukung. Gunakan .docx, .html, atau .json.', 'error');
    }
  },

  downloadSampleHtml() {
    const sample = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<style>
  body { margin: 0; font-family: Georgia, "Times New Roman", serif; color: #0f172a; }
  .sheet { padding: 14mm 14mm; background: #fff; }
  .kop { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px double #065f46; padding-bottom: 8px; margin-bottom: 12px; }
  .kop-mid { text-align: center; flex: 1; padding: 0 8px; }
  .kop-mid h2 { margin: 0; color: #065f46; font-size: 16pt; }
  .kop-mid p { margin: 2px 0; font-size: 9pt; }
  .title { text-align: center; margin: 10px 0; font-size: 12pt; font-weight: bold; }
  .meta { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10pt; }
  .meta td { padding: 2px 4px; border: none; }
  .nilai { width: 100%; border-collapse: collapse; font-size: 10pt; margin-bottom: 12px; }
  .nilai th, .nilai td { border: 1px solid #000; padding: 5px 7px; }
  .nilai th { background: #e8f5e9; text-align: center; }
  .sum { background: #f8fafc; font-weight: bold; }
  .catatan { border: 1px solid #000; padding: 8px 12px; text-align: center; font-style: italic; font-size: 10pt; margin-bottom: 16px; }
  .ttd { width: 100%; border-collapse: collapse; text-align: center; font-size: 10pt; margin-top: 12px; }
  .ttd td { width: 50%; border: none; padding: 4px; vertical-align: top; }
  .motto { margin-top: 24px; text-align: center; font-style: italic; font-size: 9pt; color: #334155; border-top: 1px solid #cbd5e1; padding-top: 6px; }
</style>
</head>
<body>
<div class="sheet">
  <div class="kop">
    <div>{{LOGO_KIRI}}</div>
    <div class="kop-mid">
      <h2>{{NAMA_LEMBAGA}}</h2>
      <p><strong>{{SUBJUDUL_LEMBAGA}}</strong></p>
      <p style="font-style:italic;">{{ALAMAT_LEMBAGA}}</p>
    </div>
    <div>{{LOGO_KANAN}}</div>
  </div>
  <div class="title">LAPORAN HASIL BELAJAR — {{NAMA_SEKOLAH}}</div>
  <table class="meta">
    <tr><td style="width:18%;"><strong>Nama Siswa</strong></td><td>: {{NAMA_SISWA}}</td><td style="width:18%;"><strong>Kelas GSM</strong></td><td>: {{KELAS_GSM}}</td></tr>
    <tr><td><strong>Capaian Tahfidz</strong></td><td>: {{CAPAIAN_TAHFIDZ}}</td><td><strong>Semester</strong></td><td>: {{SEMESTER}} / {{TAHUN_PELAJARAN}}</td></tr>
  </table>
  <table class="nilai">
    <tr><th>No</th><th>Aspek Penilaian</th><th>Nilai</th><th>Terbilang</th></tr>
    <tr><td style="text-align:center;">1</td><td>Kekuatan Hafalan</td><td style="text-align:center;">{{NILAI_HAFALAN}}</td><td>{{TERBILANG_HAFALAN}}</td></tr>
    <tr><td style="text-align:center;">2</td><td>Tajwid</td><td style="text-align:center;">{{NILAI_TAJWID}}</td><td>{{TERBILANG_TAJWID}}</td></tr>
    <tr><td style="text-align:center;">3</td><td>Fashoha</td><td style="text-align:center;">{{NILAI_FASHOHA}}</td><td>{{TERBILANG_FASHOHA}}</td></tr>
    <tr><td style="text-align:center;">4</td><td>Akhlak</td><td style="text-align:center;">{{NILAI_AKHLAK}}</td><td>-</td></tr>
    <tr><td style="text-align:center;">5</td><td>Fiqih Islam</td><td style="text-align:center;">{{NILAI_FIQIH}}</td><td>-</td></tr>
    <tr class="sum">
      <td colspan="2">Rata-Rata Akhir (Predikat {{PREDIKAT}})</td>
      <td style="text-align:center;">{{RATA_RATA}}</td>
      <td>{{TERBILANG_RATA}}</td>
    </tr>
  </table>
  <div class="catatan">"{{CATATAN}}"</div>
  <table class="ttd">
    <tr>
      <td>Orang Tua / Wali<br><br><br><br>........................</td>
      <td>{{TANGGAL_RAPOR}}<br>Wali Kelas<br><br><br><strong><u>{{WALI_KELAS}}</u></strong></td>
    </tr>
  </table>
  <div class="motto">{{MOTTO_FOOTER}}</div>
</div>
</body>
</html>`;
    const blob = new Blob([sample], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Contoh_Template_Rapor_GSM.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    App.toast('Contoh template (.html) lengkap dengan CSS berhasil diunduh.', 'success');
  }
};

/* -----------------------------------------------------------------------
   PrintEngine — PDF Vektor, Unduh Word A4/F4, Cetak Browser & Standalone HTML
   ----------------------------------------------------------------------- */
const PrintEngine = {
  currentStudents: [],
  currentLabel: '',
  isGeneratingPdf: false,

  esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  getNameClass(name) {
    const len = String(name || '').length;
    if (len > 34) return 'rapor-ttd-nama extra-long-name';
    if (len > 26) return 'rapor-ttd-nama long-name';
    return 'rapor-ttd-nama';
  },

  syncPrintPageStyle(paper) {
    const el = document.getElementById('dynamic-print-page');
    if (!el) return;
    const size = paper === 'f4' ? '215mm 330mm' : 'A4 portrait';
    el.textContent = `@media print { @page { size: ${size}; margin: 8mm 10mm; } }`;
  },

  buildSheetHtml(student, idx, settings, tplOverride = null) {
    const tpl = tplOverride || TemplateManagerModule.getActive();
    const kkm = Number(settings.kkmGlobal) || 76;
    const h = KalkulatorModule.hitung(student, kkm);
    const ttdH = Number(settings.ttdHeight) || 54;
    const paperCls = tpl.paper === 'f4' ? 'rapor-sheet paper-f4' : 'rapor-sheet';
    const safeFont = String(tpl.font || '"Times New Roman", Times, Georgia, serif').replace(/"/g, "'");
    const sheetStyle = `font-family:${safeFont}; padding:${tpl.marginMm || 10}mm 13mm 8mm 13mm;`;
    const motto = settings.mottoFooter || 'Mencetak Generasi Qurani Berprestasi';

    if (tpl.customHtml) {
      const dataMap = TemplateManagerModule.buildDataMap(student, idx, settings, tpl);
      const rendered = TemplateManagerModule.replacePlaceholders(tpl.customHtml, dataMap, tpl.textReplacements);
      return `<div class="${paperCls} ${tpl.autoDocxBorders ? 'docx-auto-borders' : ''}" style="${sheetStyle}" data-student-id="${this.esc(student.id)}"><div class="rapor-sheet-inner">${rendered}</div><div class="rapor-footer-motto">${this.esc(motto)}</div></div>`;
    }

    const accent = tpl.accent || '#14532d';
    const isModern = tpl.id === 'preset-modern-lembaga';
    const isFormal = tpl.id === 'preset-formal-kemenag';
    const thBg = isFormal ? '#f3f4f6' : (isModern ? '#ecfdf5' : '#e8f5e9');
    const labelKepsek = tpl.labelKepsek || `Kepala ${settings.namaSekolah} Lumajang`;
    const labelKetua = tpl.labelKetua || 'Ketua Bumi Tilawah Lumajang';
    const labelWali = tpl.labelWali || 'Guru Kelas GSM';

    const logoSekolah = settings.logoKiriData
      ? `<img src="${settings.logoKiriData}" alt="Logo Sekolah" />`
      : DEFAULT_LOGO_SEKOLAH_SVG;
    const logoBumi = settings.logoKananData
      ? `<img src="${settings.logoKananData}" alt="Logo Bumi Tilawah" />`
      : DEFAULT_LOGO_BUMI_SVG;
    const isLogoSwapped = settings.logoPos === 'bumi-left';
    const logoKiri = isLogoSwapped ? logoBumi : logoSekolah;
    const logoKanan = isLogoSwapped ? logoSekolah : logoBumi;

    const rowScore = (no, mapel, val) => {
      const valid = KalkulatorModule.isValidScore(val);
      const displayVal = valid ? String(val) : '-';
      const terb = valid ? KalkulatorModule.terbilang(val) : '-';
      return `
        <tr>
          <td style="text-align:center;">${no}</td>
          <td>${this.esc(mapel)}</td>
          <td style="text-align:center;">${kkm}</td>
          <td style="text-align:center;font-weight:${valid ? 'bold' : 'normal'};">${this.esc(displayVal)}</td>
          <td>${this.esc(terb)}</td>
        </tr>
      `;
    };

    const ttdImg = (dataUrl) => dataUrl ? `<img src="${dataUrl}" alt="TTD" />` : '';

    const blokKepsek = `
      <td>
        <div>${this.esc(labelKepsek)}</div>
        <div class="rapor-ttd-space" style="height:${ttdH}px;">${ttdImg(settings.ttdKepsekData)}</div>
        <div><span class="${this.getNameClass(settings.kepalaSekolah)}">${this.esc(settings.kepalaSekolah)}</span></div>
        <div class="rapor-ttd-nip">${this.esc(settings.nipKepsek)}</div>
      </td>
    `;

    const blokKetua = `
      <td>
        <div>${this.esc(labelKetua)}</div>
        <div class="rapor-ttd-space" style="height:${ttdH}px;">${ttdImg(settings.ttdKetuaData)}</div>
        <div><span class="${this.getNameClass(settings.ketuaBumi)}">${this.esc(settings.ketuaBumi)}</span></div>
      </td>
    `;

    const bawahHtml = settings.ttdPos === 'ketua-left' ? `${blokKetua}${blokKepsek}` : `${blokKepsek}${blokKetua}`;
    const borderOuter = isFormal ? 'border: 3px double #000000; padding: 8px 10px;' : '';
    const kopStyle = isModern ? `background-color:${accent}; color:#ffffff !important; padding:10px 12px; border-radius:8px; border-bottom:none;` : `border-bottom:3.5px double #000000;`;
    const kopTextColor = isModern ? 'color:#ffffff !important;' : `color:${accent} !important;`;

    return `
      <div class="${paperCls}" style="${sheetStyle}" data-student-id="${this.esc(student.id)}">
        <div class="rapor-sheet-inner" style="${borderOuter}">
          <div class="rapor-kop" style="${kopStyle}">
            <div class="rapor-kop-logo">${logoKiri}</div>
            <div class="rapor-kop-text">
              <div class="rapor-kop-title" style="${kopTextColor}">${this.esc(settings.namaLembaga)}</div>
              <div class="rapor-kop-sub" style="${isModern ? 'color:#ecfdf5 !important;' : ''}">${this.esc(settings.subLembaga)}</div>
              <div class="rapor-kop-legal" style="${isModern ? 'color:#d1fae5 !important;' : ''}">${this.esc(settings.legalitas)}</div>
              <div class="rapor-kop-addr" style="${isModern ? 'color:#d1fae5 !important;' : ''}">${this.esc(settings.sekretariat)}</div>
            </div>
            <div class="rapor-kop-logo">${logoKanan}</div>
          </div>

          <div class="rapor-heading">
            <div style="color:${accent} !important;">LAPORAN HASIL BELAJAR SISWA</div>
            <div>GERAKAN SEKOLAH MENGAJI</div>
            <div>${this.esc(settings.judulKopSekolah)}</div>
            <div>TAHUN PELAJARAN ${this.esc(settings.tahunPelajaran)}</div>
          </div>

          <table class="rapor-meta">
            <tr>
              <td style="width:17%;">No</td><td style="width:2%;">:</td><td style="width:36%;">${idx + 1}</td>
              <td style="width:18%;">Kelas Regular</td><td style="width:2%;">:</td><td style="width:25%;">${this.esc(student.kelasReg || '-')}</td>
            </tr>
            <tr>
              <td>Nama Siswa</td><td>:</td><td><strong>${this.esc(student.nama)}</strong></td>
              <td>GSM</td><td>:</td><td>${this.esc(student.kelasGsm || '-')}</td>
            </tr>
            <tr>
              <td>Nama Sekolah</td><td>:</td><td>${this.esc(settings.namaSekolah)}</td>
              <td>Semester</td><td>:</td><td>${this.esc(settings.semester)}</td>
            </tr>
            <tr>
              <td>Alamat Sekolah</td><td>:</td><td>${this.esc(settings.alamatSekolah)}</td>
              <td>Tahun Pelajaran</td><td>:</td><td>${this.esc(settings.tahunPelajaran)}</td>
            </tr>
          </table>

          <table class="rapor-nilai">
            <thead>
              <tr>
                <th style="width:6%;background-color:${thBg};">No.</th>
                <th style="width:44%;background-color:${thBg};">Mata Pelajaran</th>
                <th style="width:9%;background-color:${thBg};">KKM</th>
                <th style="width:9%;background-color:${thBg};">Nilai</th>
                <th style="width:32%;background-color:${thBg};">Terbilang</th>
              </tr>
            </thead>
            <tbody>
              <tr class="section-row">
                <td style="text-align:center;">A.</td><td>TAHFIDZUL QUR'AN</td>
                <td style="text-align:center;">1</td><td style="text-align:center;">2</td><td style="text-align:center;">3</td>
              </tr>
              <tr>
                <td style="text-align:center;">1</td><td>Capaian tahfidz</td>
                <td colspan="3" style="text-align:center;font-weight:bold;">${this.esc(student.capaianTahfidz || '-')}</td>
              </tr>
              ${rowScore(2, 'Kekuatan hafalan', student.hafalan)}
              ${rowScore(3, 'Tajwid', student.tajwid)}
              ${rowScore(4, 'Fashoha', student.fashoha)}

              <tr class="section-row">
                <td style="text-align:center;">B.</td><td colspan="4">BACA TULIS QUR'AN</td>
              </tr>
              ${rowScore(1, 'Membaca huruf hijaiyyah bersyakal', student.btq1)}
              ${rowScore(2, 'Membaca huruf hijaiyyah bersambung', student.btq2)}
              ${rowScore(3, 'Membaca potongan ayat dan surat pilihan', student.btq3)}
              ${rowScore(4, 'Kerapian & kejelasan penulisan huruf hijaiyyah', student.btq4)}
              ${rowScore(5, 'Kerapian & kejelasan penulisan potongan ayat', student.btq5)}

              <tr class="section-row">
                <td style="text-align:center;">C.</td><td colspan="4">DINIYAH</td>
              </tr>
              ${rowScore(1, 'Aqidah', student.aqidah)}
              ${rowScore(2, 'Akhlak', student.akhlak)}
              ${rowScore(3, 'Fiqih Islam', student.fiqih)}

              <tr class="summary-row">
                <td colspan="2" style="padding-left:10px;">Nilai Rata-Rata</td>
                <td colspan="2" style="text-align:center;font-size:10.5pt;">${h.rataAkhir !== null ? h.rataAkhir : '-'}</td>
                <td>${this.esc(h.terbilangAkhir)}</td>
              </tr>
              <tr class="summary-row">
                <td colspan="2" style="padding-left:10px;">Predikat</td>
                <td colspan="3" style="text-align:center;font-size:11pt;">${this.esc(h.predikat)}</td>
              </tr>
            </tbody>
          </table>

          <table class="rapor-catatan">
            <thead><tr><th style="background-color:${thBg};">CATATAN PENGEMBANGAN DIRI</th></tr></thead>
            <tbody><tr><td>${this.esc(h.catatanFinal)}</td></tr></tbody>
          </table>

          <table class="rapor-ttd-grid">
            <tr>
              <td>
                <div>&nbsp;</div><div>Orang Tua/Wali</div>
                <div class="rapor-ttd-space" style="height:${ttdH}px;"></div>
                <div>................................</div>
              </td>
              <td>
                <div>${this.esc(settings.tempatTanggal)}</div><div>${this.esc(labelWali)}</div>
                <div class="rapor-ttd-space" style="height:${ttdH}px;">${ttdImg(settings.ttdGuruData)}</div>
                <div><span class="${this.getNameClass(settings.guruGsm)}">${this.esc(settings.guruGsm)}</span></div>
              </td>
            </tr>
          </table>

          <div class="rapor-ttd-mengetahui">Mengetahui,</div>
          <table class="rapor-ttd-grid"><tr>${bawahHtml}</tr></table>
        </div>
        <div class="rapor-footer-motto">${this.esc(motto)}</div>
      </div>
    `;
  },

  scopeCssForPdf(rawCss, scopeSelector) {
    return String(rawCss || '')
      .replace(/(^|\}|,)\s*(html|body)\b/gi, `$1 ${scopeSelector}`)
      .replace(/@page\s*\{[^}]*\}/gi, '');
  },

  async renderTemplateInto(container, student, idx, settings, tplOverride = null) {
    const tpl = tplOverride || TemplateManagerModule.getActive();
    container.innerHTML = '';

    if (tpl.sourceType === 'docx-native') {
      const buf = await TemplateManagerModule.getDocxArrayBuffer(tpl);
      if (!buf) {
        container.innerHTML = `<div class="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-6 text-xs text-center">File biner Word (.docx) tidak ditemukan di penyimpanan browser. Silakan import ulang file .docx Anda.</div>`;
        return;
      }
      const dataMap = TemplateManagerModule.buildDataMap(student, idx, settings, tpl);
      const filledBlob = await DocxXmlEngine.fillDocx(buf, dataMap, tpl.textReplacements, tpl.paper);
      const host = document.createElement('div');
      host.className = 'docx-host';
      const styleEl = document.createElement('div');
      const bodyEl = document.createElement('div');
      host.appendChild(styleEl);
      host.appendChild(bodyEl);
      container.appendChild(host);

      await window.docx.renderAsync(filledBlob, bodyEl, styleEl, {
        className: 'docx',
        inWrapper: false,
        ignoreWidth: false,
        ignoreHeight: false,
        ignoreFonts: false,
        breakPages: true,
        ignoreLastRenderedPageBreak: false,
        useBase64URL: true,
        renderHeaders: true,
        renderFooters: true,
        renderFootnotes: true
      });
      await this.waitForImages(bodyEl);
      return;
    }

    if (tpl.sourceType === 'html' && tpl.customHtml) {
      const dataMap = TemplateManagerModule.buildDataMap(student, idx, settings, tpl);
      const renderedBody = TemplateManagerModule.replacePlaceholders(tpl.customHtml, dataMap, tpl.textReplacements);
      const wrap = document.createElement('div');
      wrap.className = tpl.paper === 'f4' ? 'custom-html-sheet-wrap paper-f4' : 'custom-html-sheet-wrap';
      const shadowHost = document.createElement('div');
      const shadow = shadowHost.attachShadow({ mode: 'open' });
      shadow.innerHTML = `<style>${tpl.customCss || ''}</style><div class="tpl-shadow-root">${renderedBody}</div>`;
      wrap.appendChild(shadowHost);
      container.appendChild(wrap);
      await this.waitForImages(shadow);
      return;
    }

    container.innerHTML = this.buildSheetHtml(student, idx, settings, tpl);
    await this.waitForImages(container);
  },

  async waitForImages(root) {
    const imgs = [...(root.querySelectorAll ? root.querySelectorAll('img') : [])];
    if (!imgs.length) return;
    await Promise.all(imgs.map(img => img.complete ? null : new Promise(res => {
      img.addEventListener('load', res, { once: true });
      img.addEventListener('error', res, { once: true });
      setTimeout(res, 2500);
    })));
  },

  async openPrintCenter(students, label) {
    if (!students || !students.length) {
      App.toast('Tidak ada data siswa untuk dicetak.', 'error');
      return;
    }
    this.currentStudents = students;
    this.currentLabel = label;

    const tpl = TemplateManagerModule.getActive();
    const modal = document.getElementById('print-center-modal');
    const title = document.getElementById('print-modal-title');
    const pagesEl = document.getElementById('print-center-pages');
    const progressWrap = document.getElementById('pdf-progress-wrap');
    const pdfBtnLabel = document.getElementById('label-pc-download-pdf');
    const wordPaperSel = document.getElementById('pc-word-paper');
    const wordBtnLabel = document.getElementById('label-pc-download-docx');

    wordPaperSel.value = tpl.paper === 'f4' ? 'f4' : 'a4';
    const paperTxt = tpl.paper === 'f4' ? 'F4' : 'A4';

    if (tpl.sourceType === 'docx-native') {
      wordBtnLabel.textContent = students.length === 1 ? 'Unduh Word (.docx)' : `Unduh Word (.zip ${students.length})`;
      pdfBtnLabel.textContent = `Unduh PDF (${paperTxt} Word)`;
    } else {
      wordBtnLabel.textContent = students.length === 1 ? 'Unduh Word (.doc)' : `Unduh Word (${students.length} Hal)`;
      pdfBtnLabel.textContent = tpl.customHtml ? `Unduh PDF (${paperTxt} Presisi)` : `Unduh PDF (${paperTxt} Vektor)`;
    }

    progressWrap.classList.add('hidden');
    title.textContent = students.length === 1
      ? `Siap Cetak: ${students[0].nama} (1 Halaman ${paperTxt})`
      : `Siap Cetak Massal: ${students.length} Siswa (${students.length} Halaman ${paperTxt})`;

    pagesEl.innerHTML = '';
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    const settings = App.state.settings;
    for (let idx = 0; idx < students.length; idx++) {
      const s = students[idx];
      const globalIdx = App.state.students.findIndex(x => x.id === s.id);
      const wrap = document.createElement('div');
      wrap.className = 'mx-auto';
      wrap.style.maxWidth = tpl.paper === 'f4' ? '215mm' : '210mm';

      const badge = document.createElement('div');
      badge.className = 'text-center text-xs font-bold text-slate-300 mb-2';
      badge.textContent = `Halaman ${idx + 1} / ${students.length} — ${s.nama}`;
      const sheetHolder = document.createElement('div');
      wrap.appendChild(badge);
      wrap.appendChild(sheetHolder);
      pagesEl.appendChild(wrap);

      await this.renderTemplateInto(sheetHolder, s, globalIdx >= 0 ? globalIdx : idx, settings, tpl);
    }
  },

  closePrintCenter() {
    document.getElementById('print-center-modal').classList.add('hidden');
    document.body.style.overflow = '';
  },

  async downloadPdf(students = null) {
    if (this.isGeneratingPdf) return;
    const target = students && students.length ? students : this.currentStudents;
    if (!target.length) {
      App.toast('Tidak ada data siswa untuk diekspor PDF.', 'error');
      return;
    }

    if (!window.jspdf || !window.jspdf.jsPDF) {
      App.toast('Library jsPDF gagal dimuat. Gunakan "Cetak Langsung" atau "Unduh File (.html)".', 'error');
      return;
    }

    const tpl = TemplateManagerModule.getActive();
    const isNativeVector = !tpl.customHtml && tpl.sourceType !== 'docx-native';
    if (!isNativeVector && typeof window.html2canvas !== 'function') {
      App.toast('Library html2canvas gagal dimuat. Gunakan "Unduh Word" atau "Cetak Langsung".', 'error');
      return;
    }

    this.isGeneratingPdf = true;
    const progressWrap = document.getElementById('pdf-progress-wrap');
    const progressText = document.getElementById('pdf-progress-text');
    const progressPct = document.getElementById('pdf-progress-pct');
    const progressBar = document.getElementById('pdf-progress-bar');
    const staging = document.getElementById('pdf-staging');

    const isModalOpen = !document.getElementById('print-center-modal').classList.contains('hidden');
    if (isModalOpen) progressWrap.classList.remove('hidden');
    App.toast(isNativeVector ? `Membuat PDF Vektor tajam untuk ${target.length} siswa...` : `Menyiapkan PDF presisi untuk ${target.length} siswa...`, 'info');

    try {
      const isF4 = tpl.paper === 'f4';
      const pageW = isF4 ? 215 : 210;
      const pageH = isF4 ? 330 : 297;
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: isF4 ? [215, 330] : 'a4', compress: true });
      let addedPages = 0;

      for (let i = 0; i < target.length; i++) {
        const student = target[i];
        const globalIdx = App.state.students.findIndex(x => x.id === student.id);
        const displayIdx = globalIdx >= 0 ? globalIdx : i;
        const pct = Math.round((i / target.length) * 100);

        if (isModalOpen) {
          progressText.textContent = `Memproses ${i + 1} / ${target.length} — ${student.nama}...`;
          progressPct.textContent = `${pct}%`;
          progressBar.style.width = `${pct}%`;
        }

        if (isNativeVector) {
          if (addedPages > 0) pdf.addPage(isF4 ? [215, 330] : 'a4', 'portrait');
          await PdfVectorRenderer.renderPresetSheet(pdf, student, displayIdx, App.state.settings, tpl);
          addedPages++;
          await new Promise(r => setTimeout(r, 10));
        } else if (tpl.sourceType === 'docx-native') {
          await this.renderTemplateInto(staging, student, displayIdx, App.state.settings, tpl);
          await new Promise(r => requestAnimationFrame(() => setTimeout(r, 100)));
          const sections = [...staging.querySelectorAll('section.docx')];
          const targets = sections.length ? sections : [staging.firstElementChild];
          for (const sec of targets) {
            if (!sec) continue;
            const canvas = await window.html2canvas(sec, { scale: 2.5, backgroundColor: '#ffffff', useCORS: true, allowTaint: false, logging: false });
            const imgData = canvas.toDataURL('image/png');
            let renderW = pageW;
            let renderH = (canvas.height * renderW) / canvas.width;
            if (renderH > pageH) {
              renderH = pageH;
              renderW = (canvas.width * renderH) / canvas.height;
            }
            if (addedPages > 0) pdf.addPage(isF4 ? [215, 330] : 'a4', 'portrait');
            pdf.addImage(imgData, 'PNG', (pageW - renderW) / 2, 0, renderW, renderH, undefined, 'FAST');
            addedPages++;
          }
          staging.innerHTML = '';
        } else {
          const dataMap = TemplateManagerModule.buildDataMap(student, displayIdx, App.state.settings, tpl);
          const renderedBody = TemplateManagerModule.replacePlaceholders(tpl.customHtml, dataMap, tpl.textReplacements);
          const scopedCss = this.scopeCssForPdf(tpl.customCss || '', '.custom-html-pdf-scope');
          staging.innerHTML = `<style>${scopedCss}</style><div class="custom-html-pdf-scope" style="width:794px;background:#fff;margin:0;padding:0;box-sizing:border-box;">${renderedBody}</div>`;
          const targetEl = staging.querySelector('.custom-html-pdf-scope');
          await this.waitForImages(targetEl);
          await new Promise(r => requestAnimationFrame(() => setTimeout(r, 90)));

          const canvas = await window.html2canvas(targetEl, { scale: 2.5, backgroundColor: '#ffffff', useCORS: true, allowTaint: false, logging: false, windowWidth: 794 });
          const imgData = canvas.toDataURL('image/png');
          let renderW = pageW - 6;
          let renderH = (canvas.height * renderW) / canvas.width;
          if (renderH > pageH - 6) {
            renderH = pageH - 6;
            renderW = (canvas.width * renderH) / canvas.height;
          }
          if (addedPages > 0) pdf.addPage(isF4 ? [215, 330] : 'a4', 'portrait');
          pdf.addImage(imgData, 'PNG', (pageW - renderW) / 2, 3, renderW, renderH, undefined, 'FAST');
          addedPages++;
          staging.innerHTML = '';
        }
      }

      if (isModalOpen) {
        progressText.textContent = 'Selesai! Mengunduh file PDF...';
        progressPct.textContent = '100%';
        progressBar.style.width = '100%';
      }

      const safeName = (s) => String(s || 'Siswa').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
      const fileName = target.length === 1
        ? `Rapor_GSM_${safeName(target[0].nama)}_${isF4 ? 'F4' : 'A4'}.pdf`
        : `Rapor_GSM_Semua_${target.length}_Siswa_${isF4 ? 'F4' : 'A4'}.pdf`;

      pdf.save(fileName);
      App.toast(`Berhasil mengunduh ${fileName}`, 'success');
    } catch (err) {
      console.error('PDF Error:', err);
      App.toast('Gagal membuat PDF: ' + err.message + '. Coba gunakan "File (.html)" atau "Unduh Word".', 'error');
    } finally {
      staging.innerHTML = '';
      this.isGeneratingPdf = false;
    }
  },

  /** Membangun HTML Word (.doc) kompatibel Microsoft Word A4 / F4 lengkap dengan PNG Logo & Footer miring */
  async buildWordDocHtml(students, paper = 'a4') {
    const settings = App.state.settings;
    const tpl = TemplateManagerModule.getActive();
    const kkm = Number(settings.kkmGlobal) || 76;
    const isF4 = paper === 'f4';
    const pageSizeCss = isF4 ? '215mm 330mm' : '210mm 297mm';
    const accent = tpl.accent || '#14532d';
    const thBg = tpl.id === 'preset-formal-kemenag' ? '#f3f4f6' : (tpl.id === 'preset-modern-lembaga' ? '#ecfdf5' : '#e8f5e9');
    const motto = settings.mottoFooter || 'Mencetak Generasi Qurani Berprestasi';

    // Konversi SVG logo ke PNG agar 100% muncul di Microsoft Word & LibreOffice
    const sekolahPng = settings.logoKiriData || await PdfVectorRenderer.svgToPngDataUrl(DEFAULT_LOGO_SEKOLAH_SVG, 240);
    const bumiPng = settings.logoKananData || await PdfVectorRenderer.svgToPngDataUrl(DEFAULT_LOGO_BUMI_SVG, 240);
    const isLogoSwapped = settings.logoPos === 'bumi-left';
    const leftImg = isLogoSwapped ? bumiPng : sekolahPng;
    const rightImg = isLogoSwapped ? sekolahPng : bumiPng;

    const labelKepsek = tpl.labelKepsek || `Kepala ${settings.namaSekolah} Lumajang`;
    const labelKetua = tpl.labelKetua || 'Ketua Bumi Tilawah Lumajang';
    const labelWali = tpl.labelWali || 'Guru Kelas GSM';
    const ttdH = Math.max(36, Math.min(80, Number(settings.ttdHeight) || 54));

    const pages = students.map((student, idx) => {
      const globalIdx = App.state.students.findIndex(x => x.id === student.id);
      const displayNo = (globalIdx >= 0 ? globalIdx : idx) + 1;
      const h = KalkulatorModule.hitung(student, kkm);

      const scoreRow = (no, label, val) => {
        const valid = KalkulatorModule.isValidScore(val);
        return `<tr>
          <td style="border:1px solid #000;padding:4px 5px;text-align:center;">${no}</td>
          <td style="border:1px solid #000;padding:4px 6px;">${this.esc(label)}</td>
          <td style="border:1px solid #000;padding:4px 5px;text-align:center;">${kkm}</td>
          <td style="border:1px solid #000;padding:4px 5px;text-align:center;font-weight:${valid ? 'bold' : 'normal'};">${valid ? val : '-'}</td>
          <td style="border:1px solid #000;padding:4px 6px;">${this.esc(valid ? KalkulatorModule.terbilang(val) : '-')}</td>
        </tr>`;
      };

      const ttdImgTag = (dataUrl) => dataUrl ? `<img src="${dataUrl}" height="${ttdH - 8}" style="max-height:${ttdH - 8}px;width:auto;" />` : '';
      const kepsekCell = `<td style="width:50%;text-align:center;vertical-align:top;border:none;padding:2px 6px;">
        <div>${this.esc(labelKepsek)}</div>
        <div style="height:${ttdH}px;line-height:${ttdH}px;">${ttdImgTag(settings.ttdKepsekData) || '&nbsp;'}</div>
        <div><b style="text-decoration:underline;">${this.esc(settings.kepalaSekolah)}</b></div>
        <div style="font-size:9pt;">${this.esc(settings.nipKepsek)}</div>
      </td>`;
      const ketuaCell = `<td style="width:50%;text-align:center;vertical-align:top;border:none;padding:2px 6px;">
        <div>${this.esc(labelKetua)}</div>
        <div style="height:${ttdH}px;line-height:${ttdH}px;">${ttdImgTag(settings.ttdKetuaData) || '&nbsp;'}</div>
        <div><b style="text-decoration:underline;">${this.esc(settings.ketuaBumi)}</b></div>
      </td>`;

      const pageBreak = idx > 0 ? '<br clear="all" style="page-break-before:always;mso-break-type:section-break;" />' : '';

      return `${pageBreak}
        <div class="word-sheet">
          <table style="width:100%;border-collapse:collapse;border-bottom:3pt double #000;margin-bottom:8pt;">
            <tr>
              <td style="width:74px;text-align:center;vertical-align:middle;border:none;padding-bottom:6pt;">${leftImg ? `<img src="${leftImg}" width="64" height="64" />` : ''}</td>
              <td style="text-align:center;vertical-align:middle;border:none;padding:0 6pt 6pt 6pt;">
                <div style="font-size:14pt;font-weight:bold;color:${accent};">${this.esc(settings.namaLembaga)}</div>
                <div style="font-size:9.5pt;font-weight:bold;">${this.esc(settings.subLembaga)}</div>
                <div style="font-size:7.2pt;">${this.esc(settings.legalitas)}</div>
                <div style="font-size:8pt;font-style:italic;">${this.esc(settings.sekretariat)}</div>
              </td>
              <td style="width:74px;text-align:center;vertical-align:middle;border:none;padding-bottom:6pt;">${rightImg ? `<img src="${rightImg}" width="64" height="64" />` : ''}</td>
            </tr>
          </table>

          <div style="text-align:center;font-weight:bold;font-size:10.8pt;margin:8pt 0;line-height:1.3;">
            <div style="color:${accent};">LAPORAN HASIL BELAJAR SISWA</div>
            <div>GERAKAN SEKOLAH MENGAJI</div>
            <div>${this.esc(settings.judulKopSekolah)}</div>
            <div>TAHUN PELAJARAN ${this.esc(settings.tahunPelajaran)}</div>
          </div>

          <table style="width:100%;border-collapse:collapse;font-size:9.8pt;margin-bottom:8pt;">
            <tr>
              <td style="width:18%;border:none;padding:1.5pt 2pt;">No</td><td style="width:2%;border:none;">:</td><td style="width:35%;border:none;">${displayNo}</td>
              <td style="width:19%;border:none;padding:1.5pt 2pt;">Kelas Regular</td><td style="width:2%;border:none;">:</td><td style="width:24%;border:none;">${this.esc(student.kelasReg || '-')}</td>
            </tr>
            <tr>
              <td style="border:none;padding:1.5pt 2pt;">Nama Siswa</td><td style="border:none;">:</td><td style="border:none;"><b>${this.esc(student.nama)}</b></td>
              <td style="border:none;padding:1.5pt 2pt;">GSM</td><td style="border:none;">:</td><td style="border:none;">${this.esc(student.kelasGsm || '-')}</td>
            </tr>
            <tr>
              <td style="border:none;padding:1.5pt 2pt;">Nama Sekolah</td><td style="border:none;">:</td><td style="border:none;">${this.esc(settings.namaSekolah)}</td>
              <td style="border:none;padding:1.5pt 2pt;">Semester</td><td style="border:none;">:</td><td style="border:none;">${this.esc(settings.semester)}</td>
            </tr>
            <tr>
              <td style="border:none;padding:1.5pt 2pt;">Alamat Sekolah</td><td style="border:none;">:</td><td style="border:none;">${this.esc(settings.alamatSekolah)}</td>
              <td style="border:none;padding:1.5pt 2pt;">Tahun Pelajaran</td><td style="border:none;">:</td><td style="border:none;">${this.esc(settings.tahunPelajaran)}</td>
            </tr>
          </table>

          <table style="width:100%;border-collapse:collapse;font-size:9.6pt;margin-bottom:8pt;">
            <tr>
              <th style="width:6%;border:1px solid #000;background:${thBg};padding:4px;text-align:center;">No.</th>
              <th style="width:44%;border:1px solid #000;background:${thBg};padding:4px;text-align:center;">Mata Pelajaran</th>
              <th style="width:9%;border:1px solid #000;background:${thBg};padding:4px;text-align:center;">KKM</th>
              <th style="width:9%;border:1px solid #000;background:${thBg};padding:4px;text-align:center;">Nilai</th>
              <th style="width:32%;border:1px solid #000;background:${thBg};padding:4px;text-align:center;">Terbilang</th>
            </tr>
            <tr>
              <td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;padding:3px;">A.</td>
              <td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;padding:3px 6px;">TAHFIDZUL QUR'AN</td>
              <td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;">1</td>
              <td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;">2</td>
              <td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;">3</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;text-align:center;padding:4px;">1</td>
              <td style="border:1px solid #000;padding:4px 6px;">Capaian tahfidz</td>
              <td colspan="3" style="border:1px solid #000;text-align:center;font-weight:bold;padding:4px 6px;">${this.esc(student.capaianTahfidz || '-')}</td>
            </tr>
            ${scoreRow(2, 'Kekuatan hafalan', student.hafalan)}
            ${scoreRow(3, 'Tajwid', student.tajwid)}
            ${scoreRow(4, 'Fashoha', student.fashoha)}
            <tr>
              <td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;padding:3px;">B.</td>
              <td colspan="4" style="border:1px solid #000;background:#f3f7f4;font-weight:bold;padding:3px 6px;">BACA TULIS QUR'AN</td>
            </tr>
            ${scoreRow(1, 'Membaca huruf hijaiyyah bersyakal', student.btq1)}
            ${scoreRow(2, 'Membaca huruf hijaiyyah bersambung', student.btq2)}
            ${scoreRow(3, 'Membaca potongan ayat dan surat pilihan', student.btq3)}
            ${scoreRow(4, 'Kerapian & kejelasan penulisan huruf hijaiyyah', student.btq4)}
            ${scoreRow(5, 'Kerapian & kejelasan penulisan potongan ayat', student.btq5)}
            <tr>
              <td style="border:1px solid #000;background:#f3f7f4;font-weight:bold;text-align:center;padding:3px;">C.</td>
              <td colspan="4" style="border:1px solid #000;background:#f3f7f4;font-weight:bold;padding:3px 6px;">DINIYAH</td>
            </tr>
            ${scoreRow(1, 'Aqidah', student.aqidah)}
            ${scoreRow(2, 'Akhlak', student.akhlak)}
            ${scoreRow(3, 'Fiqih Islam', student.fiqih)}
            <tr>
              <td colspan="2" style="border:1px solid #000;background:#f8fafc;font-weight:bold;padding:4.5px 8px;">Nilai Rata-Rata</td>
              <td colspan="2" style="border:1px solid #000;background:#f8fafc;font-weight:bold;text-align:center;">${h.rataAkhir !== null ? h.rataAkhir : '-'}</td>
              <td style="border:1px solid #000;background:#f8fafc;font-weight:bold;padding:4.5px 6px;">${this.esc(h.terbilangAkhir)}</td>
            </tr>
            <tr>
              <td colspan="2" style="border:1px solid #000;background:#f8fafc;font-weight:bold;padding:4.5px 8px;">Predikat</td>
              <td colspan="3" style="border:1px solid #000;background:#f8fafc;font-weight:bold;text-align:center;">${this.esc(h.predikat)}</td>
            </tr>
          </table>

          <table style="width:100%;border-collapse:collapse;font-size:9.6pt;margin-bottom:10pt;">
            <tr><th style="border:1px solid #000;background:${thBg};padding:4px;text-align:center;">CATATAN PENGEMBANGAN DIRI</th></tr>
            <tr><td style="border:1px solid #000;padding:8px 10px;text-align:center;font-style:italic;">${this.esc(h.catatanFinal)}</td></tr>
          </table>

          <table style="width:100%;border-collapse:collapse;font-size:9.6pt;margin-top:6pt;">
            <tr>
              <td style="width:50%;text-align:center;vertical-align:top;border:none;padding:2px 6px;">
                <div>&nbsp;</div><div>Orang Tua/Wali</div>
                <div style="height:${ttdH}px;">&nbsp;</div>
                <div>................................</div>
              </td>
              <td style="width:50%;text-align:center;vertical-align:top;border:none;padding:2px 6px;">
                <div>${this.esc(settings.tempatTanggal)}</div><div>${this.esc(labelWali)}</div>
                <div style="height:${ttdH}px;line-height:${ttdH}px;">${ttdImgTag(settings.ttdGuruData) || '&nbsp;'}</div>
                <div><b style="text-decoration:underline;">${this.esc(settings.guruGsm)}</b></div>
              </td>
            </tr>
          </table>

          <div style="text-align:center;font-size:9.6pt;margin:6pt 0 2pt 0;">Mengetahui,</div>
          <table style="width:100%;border-collapse:collapse;font-size:9.6pt;">
            <tr>${settings.ttdPos === 'ketua-left' ? ketuaCell + kepsekCell : kepsekCell + ketuaCell}</tr>
          </table>

          <div style="margin-top:16pt;padding-top:4pt;border-top:1px solid #cbd5e1;text-align:center;font-style:italic;font-size:8.6pt;color:#334155;">
            <i>${this.esc(motto)}</i>
          </div>
        </div>
      `;
    }).join('\n');

    return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->
<style>
  @page WordSection1 { size: ${pageSizeCss}; margin: 10mm 13mm 10mm 13mm; mso-header-margin: 5mm; mso-footer-margin: 5mm; }
  div.WordSection1 { page: WordSection1; }
  body { font-family: "Times New Roman", Times, Georgia, serif; margin: 0; color: #000; }
</style>
</head>
<body>
  <div class="WordSection1">${pages}</div>
</body>
</html>`;
  },

  /** Unduh Word A4/F4: .docx asli untuk template docx-native, .doc kompatibel MS Word untuk Preset/HTML */
  async downloadDocx(students = null) {
    try {
      const target = students && students.length ? students : this.currentStudents;
      if (!target.length) {
        App.toast('Tidak ada data siswa untuk diunduh ke Word.', 'error');
        return;
      }
      const tpl = TemplateManagerModule.getActive();
      const paperSel = document.getElementById('pc-word-paper');
      const paper = (paperSel && paperSel.value) || (tpl.paper === 'f4' ? 'f4' : 'a4');
      const paperTag = paper.toUpperCase();
      const safeName = (s) => String(s || 'Siswa').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

      // Jalur A: Template Word Presisi (.docx) -> isi XML + sesuaikan ukuran kertas A4/F4
      if (tpl.sourceType === 'docx-native') {
        const buf = await TemplateManagerModule.getDocxArrayBuffer(tpl);
        if (!buf) {
          App.toast('File biner Word (.docx) tidak ditemukan. Silakan import ulang template.', 'error');
          return;
        }
        App.toast(`Menyiapkan ${target.length} file Word (.docx ${paperTag})...`, 'info');
        if (target.length === 1) {
          const s = target[0];
          const gIdx = App.state.students.findIndex(x => x.id === s.id);
          const dataMap = TemplateManagerModule.buildDataMap(s, gIdx >= 0 ? gIdx : 0, App.state.settings, tpl);
          const blob = await DocxXmlEngine.fillDocx(buf, dataMap, tpl.textReplacements, paper);
          this._triggerDownload(blob, `Rapor_GSM_${safeName(s.nama)}_${paperTag}.docx`);
          App.toast(`File Word (.docx ${paperTag}) berhasil diunduh!`, 'success');
          return;
        }
        const zip = new window.JSZip();
        for (let i = 0; i < target.length; i++) {
          const s = target[i];
          const gIdx = App.state.students.findIndex(x => x.id === s.id);
          const dataMap = TemplateManagerModule.buildDataMap(s, gIdx >= 0 ? gIdx : i, App.state.settings, tpl);
          const blob = await DocxXmlEngine.fillDocx(buf, dataMap, tpl.textReplacements, paper);
          zip.file(`${String(i + 1).padStart(2, '0')}_Rapor_GSM_${safeName(s.nama)}_${paperTag}.docx`, blob);
        }
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        this._triggerDownload(zipBlob, `Rapor_GSM_Word_${target.length}_Siswa_${paperTag}.zip`);
        App.toast(`ZIP berisi ${target.length} file Word (${paperTag}) berhasil diunduh!`, 'success');
        return;
      }

      // Jalur B: Preset / HTML -> Dokumen Word (.doc) A4/F4 dengan Logo PNG & Footer miring
      App.toast(`Menyiapkan dokumen Word (${paperTag}) untuk ${target.length} siswa...`, 'info');
      const wordHtml = await this.buildWordDocHtml(target, paper);
      const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword;charset=utf-8' });
      const fileName = target.length === 1
        ? `Rapor_GSM_${safeName(target[0].nama)}_${paperTag}.doc`
        : `Rapor_GSM_Semua_${target.length}_Siswa_${paperTag}.doc`;
      this._triggerDownload(blob, fileName);
      App.toast(`Berhasil mengunduh ${fileName} (siap dibuka & diedit di Microsoft Word).`, 'success');
    } catch (err) {
      console.error('Word export error:', err);
      App.toast('Gagal membuat file Word: ' + err.message, 'error');
    }
  },

  _triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  },

  async printBrowser() {
    try {
      if (!this.currentStudents.length) {
        App.toast('Tidak ada data siswa untuk dicetak.', 'error');
        return;
      }
      const tpl = TemplateManagerModule.getActive();
      this.syncPrintPageStyle(tpl.paper);
      const printRoot = document.getElementById('print-root');
      printRoot.innerHTML = '';

      for (let idx = 0; idx < this.currentStudents.length; idx++) {
        const s = this.currentStudents[idx];
        const globalIdx = App.state.students.findIndex(x => x.id === s.id);
        const holder = document.createElement('div');
        printRoot.appendChild(holder);
        if (tpl.sourceType === 'docx-native') {
          await this.renderTemplateInto(holder, s, globalIdx >= 0 ? globalIdx : idx, App.state.settings, tpl);
        } else if (tpl.sourceType === 'html' && tpl.customHtml) {
          const dataMap = TemplateManagerModule.buildDataMap(s, globalIdx >= 0 ? globalIdx : idx, App.state.settings, tpl);
          const body = TemplateManagerModule.replacePlaceholders(tpl.customHtml, dataMap, tpl.textReplacements);
          const scopedCss = this.scopeCssForPdf(tpl.customCss || '', '.custom-html-sheet-wrap');
          holder.innerHTML = `<style>${scopedCss}</style><div class="custom-html-sheet-wrap">${body}</div>`;
          await this.waitForImages(holder);
        } else {
          holder.innerHTML = this.buildSheetHtml(s, globalIdx >= 0 ? globalIdx : idx, App.state.settings, tpl);
        }
      }

      const cleanup = () => {
        printRoot.innerHTML = '';
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);

      requestAnimationFrame(() => {
        setTimeout(() => {
          window.print();
          App.toast('Dialog cetak dipanggil. Gunakan "Unduh PDF" atau "Unduh Word" jika dialog tidak tampil.', 'info');
        }, 250);
      });
    } catch (err) {
      console.error('Browser print error:', err);
      App.toast('Cetak browser diblokir. Gunakan tombol "Unduh PDF" atau "File (.html)".', 'error');
    }
  },

  async buildStandaloneHtml() {
    const tpl = TemplateManagerModule.getActive();
    const isF4 = tpl.paper === 'f4';
    const pageSizeCss = isF4 ? '215mm 330mm' : 'A4 portrait';
    const titleText = this.currentStudents.length === 1
      ? `Rapor GSM - ${this.currentStudents[0].nama}`
      : `Rapor GSM - Semua (${this.currentStudents.length} Siswa)`;

    let extraHeadCss = '';
    let sheets = '';

    if (tpl.sourceType === 'docx-native') {
      const temp = document.createElement('div');
      const collectedStyles = [];
      const collectedSections = [];
      for (let idx = 0; idx < this.currentStudents.length; idx++) {
        const s = this.currentStudents[idx];
        const gIdx = App.state.students.findIndex(x => x.id === s.id);
        await this.renderTemplateInto(temp, s, gIdx >= 0 ? gIdx : idx, App.state.settings, tpl);
        if (idx === 0) {
          temp.querySelectorAll('style').forEach(st => collectedStyles.push(st.textContent || ''));
        }
        temp.querySelectorAll('section.docx').forEach(sec => collectedSections.push(sec.outerHTML));
      }
      extraHeadCss = collectedStyles.join('\n') + `\nsection.docx { margin: 0 auto 18px auto !important; background:#fff !important; box-shadow: 0 8px 24px rgba(0,0,0,0.15); }`;
      sheets = collectedSections.join('\n');
    } else if (tpl.sourceType === 'html' && tpl.customHtml) {
      extraHeadCss = (tpl.customCss || '') + `\n.standalone-sheet { max-width: ${isF4 ? '215mm' : '210mm'}; margin: 0 auto 18px auto; background:#fff; box-shadow: 0 8px 24px rgba(0,0,0,0.15); }`;
      sheets = this.currentStudents.map((s, idx) => {
        const gIdx = App.state.students.findIndex(x => x.id === s.id);
        const dataMap = TemplateManagerModule.buildDataMap(s, gIdx >= 0 ? gIdx : idx, App.state.settings, tpl);
        const body = TemplateManagerModule.replacePlaceholders(tpl.customHtml, dataMap, tpl.textReplacements);
        return `<div class="standalone-sheet">${body}</div>`;
      }).join('\n');
    } else {
      sheets = this.currentStudents.map((s, idx) => {
        const gIdx = App.state.students.findIndex(x => x.id === s.id);
        return this.buildSheetHtml(s, gIdx >= 0 ? gIdx : idx, App.state.settings, tpl);
      }).join('\n');
    }

    return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${this.esc(titleText)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 16px; background: #e2e8f0; font-family: "Times New Roman", Times, Georgia, serif; }
  .toolbar { position: sticky; top: 10px; z-index: 50; max-width: 215mm; margin: 0 auto 14px auto; background: #064e3b; color: #fff; padding: 10px 16px; border-radius: 10px; display: flex; align-items: center; justify-content: space-between; font-family: Arial, sans-serif; box-shadow: 0 6px 20px rgba(0,0,0,0.2); }
  .toolbar button { background: #f59e0b; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: bold; font-size: 13px; cursor: pointer; }
  .toolbar button.sec { background: rgba(255,255,255,0.18); margin-left: 8px; }
  .rapor-sheet { width: 210mm; max-width: 210mm; min-height: 297mm; padding: 10mm 13mm 8mm 13mm; margin: 0 auto 18px auto; background: #fff; color: #000; font-size: 10.5pt; line-height: 1.28; box-shadow: 0 8px 24px rgba(0,0,0,0.15); display: flex; flex-direction: column; }
  .rapor-sheet.paper-f4 { width: 215mm; max-width: 215mm; min-height: 330mm; }
  .rapor-sheet-inner { flex: 1 0 auto; }
  .rapor-kop { display: flex; align-items: center; justify-content: space-between; gap: 8px; border-bottom: 3.5px double #000; padding-bottom: 6px; margin-bottom: 10px; }
  .rapor-kop-logo { flex: 0 0 74px; width: 74px; display: flex; align-items: center; justify-content: center; }
  .rapor-kop-logo img, .rapor-kop-logo svg { width: 68px; height: 68px; object-fit: contain; display: block; }
  .rapor-kop-text { flex: 1; text-align: center; padding: 0 4px; }
  .rapor-kop-title { font-size: 14.5pt; font-weight: bold; color: #14532d; margin: 0; line-height: 1.15; }
  .rapor-kop-sub { font-size: 10pt; font-weight: bold; margin: 2px 0 1px 0; }
  .rapor-kop-legal { font-size: 7.4pt; margin: 1px 0; }
  .rapor-kop-addr { font-size: 8.2pt; font-style: italic; margin: 1px 0 0 0; }
  .rapor-heading { text-align: center; margin-bottom: 10px; }
  .rapor-heading div { font-size: 11pt; font-weight: bold; line-height: 1.28; text-transform: uppercase; }
  .rapor-meta { width: 100%; border-collapse: collapse; margin-bottom: 9px; font-size: 10pt; }
  .rapor-meta td { padding: 1.8px 3px; vertical-align: top; }
  .rapor-nilai { width: 100%; border-collapse: collapse; font-size: 9.8pt; margin-bottom: 8px; }
  .rapor-nilai th, .rapor-nilai td { border: 1px solid #000; padding: 3.5px 6px; vertical-align: middle; }
  .rapor-nilai th { background: #e8f5e9; font-weight: bold; text-align: center; }
  .rapor-nilai tr.section-row td { background: #f3f7f4; font-weight: bold; }
  .rapor-nilai tr.summary-row td { background: #f8fafc; font-weight: bold; padding: 4.2px 6px; }
  .rapor-catatan { width: 100%; border-collapse: collapse; margin-bottom: 11px; font-size: 9.8pt; }
  .rapor-catatan th { border: 1px solid #000; background: #e8f5e9; padding: 3.5px 6px; font-weight: bold; text-align: center; }
  .rapor-catatan td { border: 1px solid #000; padding: 7px 10px; text-align: center; font-style: italic; }
  .rapor-ttd-grid { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 9.8pt; }
  .rapor-ttd-grid td { width: 50%; text-align: center; vertical-align: top; padding: 2px 6px; }
  .rapor-ttd-space { display: flex; align-items: center; justify-content: center; width: 100%; }
  .rapor-ttd-space img { max-height: 100%; max-width: 150px; object-fit: contain; }
  .rapor-ttd-nama { display: inline-block; border-bottom: 1.5px solid #000; padding: 0 2px; font-weight: bold; white-space: nowrap; }
  .rapor-ttd-nama.long-name { font-size: 8.8pt; }
  .rapor-ttd-nama.extra-long-name { font-size: 8.1pt; white-space: normal; }
  .rapor-ttd-nip { font-size: 9.2pt; margin-top: 1px; }
  .rapor-ttd-mengetahui { text-align: center; font-size: 9.8pt; margin: 6px 0 2px 0; }
  .rapor-footer-motto { margin-top: auto; padding-top: 6px; border-top: 1px solid #cbd5e1; text-align: center; font-style: italic; font-size: 8.8pt; color: #334155; }
  ${extraHeadCss}
  @media print {
    @page { size: ${pageSizeCss}; margin: 0; }
    body { background: #fff; padding: 0; margin: 0; }
    .toolbar { display: none !important; }
    .rapor-sheet, .standalone-sheet, section.docx { width: 100% !important; max-width: none !important; margin: 0 !important; box-shadow: none !important; page-break-after: always; break-after: page; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .rapor-sheet:last-child, .standalone-sheet:last-child, section.docx:last-child { page-break-after: auto; break-after: auto; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <strong>${this.esc(titleText)}</strong>
    <div>
      <button type="button" onclick="window.print()">Cetak Sekarang</button>
      <button type="button" class="sec" onclick="window.close()">Tutup</button>
    </div>
  </div>
  ${sheets}
</body>
</html>`;
  },

  async openInNewTab() {
    try {
      const html = await this.buildStandaloneHtml();
      const win = window.open('', '_blank');
      if (!win) {
        App.toast('Pop-up diblokir browser. Gunakan tombol "File (.html)".', 'error');
        return;
      }
      win.document.open();
      win.document.write(html);
      win.document.close();
      App.toast('Halaman siap cetak berhasil dibuka di tab baru.', 'success');
    } catch (err) {
      console.error('Open tab error:', err);
      App.toast('Gagal membuka tab baru. Gunakan tombol "File (.html)".', 'error');
    }
  },

  async downloadStandaloneHtml() {
    try {
      const html = await this.buildStandaloneHtml();
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const safeName = (s) => String(s || 'Siswa').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
      const name = this.currentStudents.length === 1
        ? `Rapor_GSM_${safeName(this.currentStudents[0].nama)}.html`
        : `Rapor_GSM_Semua_${this.currentStudents.length}_Siswa.html`;
      this._triggerDownload(blob, name);
      App.toast('File siap cetak (.html) berhasil diunduh.', 'success');
    } catch (err) {
      console.error('Download HTML error:', err);
      App.toast('Gagal mengunduh file HTML.', 'error');
    }
  }
};

/* -----------------------------------------------------------------------
   App — State & Controller Utama Antarmuka Guru
   ----------------------------------------------------------------------- */
const App = {
  state: {
    settings: { ...DEFAULT_SETTINGS },
    students: JSON.parse(JSON.stringify(DEFAULT_STUDENTS)),
    activeTab: 'ringkasan',
    activeSubtab: 'identitas',
    previewIndex: 0,
    searchQuery: '',
    filterGsm: ''
  },

  async init() {
    StorageAdapter.onError = (msg) => this.toast(msg, 'error');
    const loaded = StorageAdapter.load();
    if (loaded) {
      this.state.settings = loaded.settings;
      this.state.students = loaded.students;
    }
    await TemplateManagerModule.init();
    this.renderLogos();
    this.bindEvents();
    this.checkAuthView();
  },

  renderLogos() {
    const sekolah = this.state.settings.logoKiriData
      ? `<img src="${this.state.settings.logoKiriData}" class="w-12 h-12 object-contain" alt="Logo Sekolah" />`
      : DEFAULT_LOGO_SEKOLAH_SVG.replace('width="68" height="68"', 'width="48" height="48"');
    const bumi = this.state.settings.logoKananData
      ? `<img src="${this.state.settings.logoKananData}" class="w-12 h-12 object-contain" alt="Logo Bumi Tilawah" />`
      : DEFAULT_LOGO_BUMI_SVG.replace('width="68" height="68"', 'width="48" height="48"');
    const isSwapped = this.state.settings.logoPos === 'bumi-left';
    document.getElementById('login-logo-left').innerHTML = isSwapped ? bumi : sekolah;
    document.getElementById('login-logo-right').innerHTML = isSwapped ? sekolah : bumi;
    document.getElementById('header-logo').innerHTML = this.state.settings.logoKananData
      ? `<img src="${this.state.settings.logoKananData}" class="w-8 h-8 object-contain" alt="Logo" />`
      : DEFAULT_LOGO_BUMI_SVG.replace('width="68" height="68"', 'width="32" height="32"');
  },

  checkAuthView() {
    const authEl = document.getElementById('auth-screen');
    const appEl = document.getElementById('app-shell');
    if (AuthAdapter.isLoggedIn()) {
      authEl.classList.add('hidden');
      appEl.classList.remove('hidden');
      this.renderAll();
    } else {
      authEl.classList.remove('hidden');
      appEl.classList.add('hidden');
    }
  },

  saveState(notify = false) {
    const ok = StorageAdapter.save({ settings: this.state.settings, students: this.state.students });
    const badge = document.getElementById('autosave-badge');
    if (badge) {
      const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      badge.innerHTML = `<span class="w-2 h-2 rounded-full ${ok ? 'bg-emerald-400' : 'bg-red-400'}"></span> ${ok ? 'Tersimpan ' + now : 'Gagal simpan'}`;
    }
    if (notify) this.toast(ok ? 'Perubahan tersimpan otomatis.' : 'Gagal menyimpan ke localStorage.', ok ? 'success' : 'error');
  },

  toast(msg, type = 'info') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    const color = type === 'success' ? 'bg-emerald-800 border-emerald-600'
      : type === 'error' ? 'bg-red-700 border-red-500'
      : 'bg-slate-900 border-slate-700';
    el.className = `toast-item pointer-events-auto max-w-sm text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-xl border ${color}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  },

  bindEvents() {
    // Login & Logout
    document.getElementById('login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const u = document.getElementById('login-username').value;
      const p = document.getElementById('login-password').value;
      const rem = document.getElementById('login-remember').checked;
      const err = document.getElementById('login-error');
      if (AuthAdapter.login(u, p, rem)) {
        err.classList.add('hidden');
        this.checkAuthView();
        this.toast('Selamat datang di Rapor GSM Bumi Tilawah!', 'success');
      } else {
        err.textContent = 'Username atau password salah. Silakan coba lagi.';
        err.classList.remove('hidden');
      }
    });

    document.getElementById('btn-fill-default').addEventListener('click', () => {
      const cred = AuthAdapter.getCredentials();
      document.getElementById('login-username').value = cred.username;
      document.getElementById('login-password').value = cred.password;
      document.getElementById('login-error').classList.add('hidden');
    });

    document.getElementById('btn-toggle-pass').addEventListener('click', () => {
      const inp = document.getElementById('login-password');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('btn-logout').addEventListener('click', () => {
      AuthAdapter.logout();
      this.checkAuthView();
      this.toast('Anda telah keluar dari aplikasi.', 'info');
    });

    // Tab Utama
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
    });

    // Sub-tab Leger
    document.querySelectorAll('.subtab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.state.activeSubtab = btn.dataset.subtab;
        document.querySelectorAll('.subtab-btn').forEach(b => {
          const active = b.dataset.subtab === this.state.activeSubtab;
          b.className = active
            ? 'subtab-btn px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap bg-emerald-100 text-emerald-900'
            : 'subtab-btn px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-slate-100 text-slate-700 hover:bg-slate-200';
        });
        this.renderLeger();
      });
    });

    // Pintasan Navigasi & Cetak
    document.getElementById('btn-header-cetak-semua').addEventListener('click', () => PrintEngine.openPrintCenter(this.state.students, 'Semua Siswa'));
    document.getElementById('btn-dash-cetak-semua').addEventListener('click', () => PrintEngine.openPrintCenter(this.state.students, 'Semua Siswa'));
    document.getElementById('btn-dash-to-leger').addEventListener('click', () => this.switchTab('leger'));
    document.getElementById('btn-dash-to-template').addEventListener('click', () => this.switchTab('template'));
    document.getElementById('btn-leger-cetak-semua').addEventListener('click', () => PrintEngine.openPrintCenter(this.state.students, 'Semua Siswa'));
    document.getElementById('btn-preview-manage-template').addEventListener('click', () => this.switchTab('template'));
    document.getElementById('preview-template-select').addEventListener('change', (e) => {
      TemplateManagerModule.setActive(e.target.value);
      this.renderPreview();
      this.renderTemplateManager();
      this.toast(`Template aktif: ${TemplateManagerModule.getActive().name}`, 'success');
    });

    // Zona Import Template
    const dropzone = document.getElementById('tpl-dropzone');
    const tplFileInput = document.getElementById('tpl-file-input');
    const getAutoBorders = () => Boolean(document.getElementById('tpl-docx-auto-borders')?.checked);
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dropzone-active');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dropzone-active'));
    dropzone.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropzone.classList.remove('dropzone-active');
      const file = e.dataTransfer?.files?.[0];
      if (file) await TemplateManagerModule.handleImportFile(file, getAutoBorders());
    });
    dropzone.addEventListener('click', (e) => {
      if (e.target.closest('label') || e.target === tplFileInput) return;
      tplFileInput.click();
    });
    tplFileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (file) await TemplateManagerModule.handleImportFile(file, getAutoBorders());
      e.target.value = '';
    });
    document.getElementById('btn-tpl-download-sample').addEventListener('click', () => TemplateManagerModule.downloadSampleHtml());
    document.getElementById('btn-tpl-toggle-code').addEventListener('click', (e) => {
      const wrap = document.getElementById('tpl-code-editor-wrap');
      const willShow = wrap.classList.contains('hidden');
      wrap.classList.toggle('hidden');
      e.currentTarget.textContent = willShow ? 'Sembunyikan Editor Kode HTML' : 'Tampilkan Editor Kode HTML';
      if (willShow) this.renderTemplateLivePreview();
    });

    document.getElementById('btn-tpl-duplicate').addEventListener('click', async () => {
      const cur = TemplateManagerModule.getActive();
      const id = 'tpl_' + Date.now();
      const clone = { ...JSON.parse(JSON.stringify(cur)), id, name: `${cur.name} (Salinan)`, isPreset: false };
      if (cur.sourceType === 'docx-native') {
        const buf = await TemplateManagerModule.getDocxArrayBuffer(cur);
        if (buf) {
          const b64 = DocxXmlEngine.arrayBufferToBase64(buf);
          await IDBStore.set('docx_' + id, b64);
          clone._docxBase64 = b64;
        }
      }
      TemplateManagerModule.customTemplates.push(clone);
      TemplateManagerModule.saveCustom();
      TemplateManagerModule.setActive(clone.id);
      await this.renderTemplateManager();
      await this.renderPreview();
      this.toast('Template berhasil diduplikat dan siap diedit.', 'success');
    });

    document.getElementById('btn-tpl-export-json').addEventListener('click', async () => {
      const cur = TemplateManagerModule.getActive();
      const payload = { ...cur };
      if (cur.sourceType === 'docx-native') {
        const buf = await TemplateManagerModule.getDocxArrayBuffer(cur);
        if (buf) payload._docxBase64 = DocxXmlEngine.arrayBufferToBase64(buf);
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      PrintEngine._triggerDownload(blob, `Paket_Template_${cur.name.replace(/[^a-zA-Z0-9]+/g, '_')}.json`);
      this.toast('Paket template (.json) berhasil diekspor.', 'success');
    });

    document.getElementById('btn-tpl-save-html').addEventListener('click', () => {
      const cur = TemplateManagerModule.getActive();
      if (cur.isPreset) {
        this.toast('Preset bawaan tidak bisa ditimpa. Klik "Duplikat & Edit" terlebih dahulu.', 'error');
        return;
      }
      if (cur.sourceType === 'docx-native') {
        this.toast('Template ini memakai file Word (.docx) asli. Edit di MS Word lalu import ulang, atau pakai "Peta Ganti Teks".', 'info');
        return;
      }
      const parsed = TemplateManagerModule.sanitizeHtmlDocument(document.getElementById('tpl-html-textarea').value);
      if (parsed.customCss) cur.customCss = parsed.customCss;
      cur.customHtml = parsed.customHtml;
      TemplateManagerModule.saveCustom();
      this.renderTemplateLivePreview();
      this.renderTagMapper();
      this.renderPreview();
      this.toast('Kode HTML template berhasil disimpan.', 'success');
    });

    document.getElementById('btn-tpl-add-replace').addEventListener('click', () => {
      const cur = TemplateManagerModule.getActive();
      if (!cur.textReplacements) cur.textReplacements = [];
      cur.textReplacements.push({ search: '', targetKey: 'NAMA_SISWA' });
      if (!cur.isPreset) TemplateManagerModule.saveCustom();
      this.renderTagMapper();
    });

    const bindTplField = (id, key, isNum = false) => {
      document.getElementById(id).addEventListener('input', (e) => {
        const cur = TemplateManagerModule.getActive();
        cur[key] = isNum ? (Number(e.target.value) || 10) : e.target.value;
        if (!cur.isPreset) TemplateManagerModule.saveCustom();
        this.renderPreview();
        this.renderTemplateLivePreview();
        if (key === 'name') {
          document.getElementById('tpl-editor-active-name').textContent = cur.name;
          document.getElementById('dash-active-template-name').textContent = cur.name;
        }
      });
    };
    bindTplField('tpl-field-name', 'name');
    bindTplField('tpl-field-paper', 'paper');
    bindTplField('tpl-field-font', 'font');
    bindTplField('tpl-field-accent', 'accent');
    bindTplField('tpl-field-margin', 'marginMm', true);
    bindTplField('tpl-field-label-kepsek', 'labelKepsek');
    bindTplField('tpl-field-label-ketua', 'labelKetua');
    bindTplField('tpl-field-label-wali', 'labelWali');

    // Pencarian & Filter Leger
    document.getElementById('leger-search').addEventListener('input', (e) => {
      this.state.searchQuery = e.target.value.trim().toLowerCase();
      this.renderLegerBody();
    });
    document.getElementById('leger-filter-gsm').addEventListener('change', (e) => {
      this.state.filterGsm = e.target.value;
      this.renderLegerBody();
    });

    // Modal Tambah Siswa
    const addModal = document.getElementById('add-student-modal');
    const closeAddModal = () => addModal.classList.add('hidden');
    document.getElementById('btn-add-student').addEventListener('click', () => {
      document.getElementById('add-student-form').reset();
      document.getElementById('new-kelas-reg').value = '1';
      document.getElementById('new-kelas-gsm').value = 'Nahawand 1';
      addModal.classList.remove('hidden');
      document.getElementById('new-nama').focus();
    });
    document.getElementById('btn-close-add-modal').addEventListener('click', closeAddModal);
    document.getElementById('btn-cancel-add-modal').addEventListener('click', closeAddModal);
    addModal.addEventListener('click', (e) => { if (e.target === addModal) closeAddModal(); });
    document.getElementById('add-student-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const newStudent = {
        id: 's_' + Date.now(),
        nama: document.getElementById('new-nama').value.trim().toUpperCase(),
        kelasReg: document.getElementById('new-kelas-reg').value.trim() || '1',
        kelasGsm: document.getElementById('new-kelas-gsm').value.trim() || 'Nahawand 1',
        capaianTahfidz: document.getElementById('new-tahfidz').value.trim(),
        hafalan: null, tajwid: null, fashoha: null,
        btq1: null, btq2: null, btq3: null, btq4: null, btq5: null,
        aqidah: null, akhlak: null, fiqih: null,
        catatanCustom: ''
      };
      this.state.students.push(newStudent);
      this.state.previewIndex = this.state.students.length - 1;
      this.saveState();
      closeAddModal();
      this.renderAll();
      this.toast(`Siswa ${newStudent.nama} berhasil ditambahkan.`, 'success');
    });

    // Navigasi Pratinjau & Cetak
    document.getElementById('btn-prev-student').addEventListener('click', () => {
      if (!this.state.students.length) return;
      this.state.previewIndex = (this.state.previewIndex - 1 + this.state.students.length) % this.state.students.length;
      this.renderPreview();
    });
    document.getElementById('btn-next-student').addEventListener('click', () => {
      if (!this.state.students.length) return;
      this.state.previewIndex = (this.state.previewIndex + 1) % this.state.students.length;
      this.renderPreview();
    });
    document.getElementById('preview-student-select').addEventListener('change', (e) => {
      this.state.previewIndex = Number(e.target.value) || 0;
      this.renderPreview();
    });
    document.getElementById('btn-cetak-1').addEventListener('click', () => {
      const s = this.state.students[this.state.previewIndex];
      if (!s) {
        this.toast('Pilih siswa terlebih dahulu.', 'error');
        return;
      }
      PrintEngine.openPrintCenter([s], s.nama);
    });
    document.getElementById('btn-cetak-semua').addEventListener('click', () => {
      PrintEngine.openPrintCenter(this.state.students, 'Semua Siswa');
    });

    // Tukar Logo & TTD Cepat
    document.getElementById('btn-swap-logo').addEventListener('click', () => this.swapLogoPosition());
    document.getElementById('btn-setting-swap-logo').addEventListener('click', () => this.swapLogoPosition());
    document.getElementById('btn-swap-ttd').addEventListener('click', () => {
      this.state.settings.ttdPos = this.state.settings.ttdPos === 'kepsek-left' ? 'ketua-left' : 'kepsek-left';
      this.saveState();
      this.renderPreview();
      this.renderSettings();
      this.toast('Posisi TTD berhasil ditukar.', 'success');
    });
    document.getElementById('quick-ttd-height').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      this.state.settings.ttdHeight = val;
      document.getElementById('quick-ttd-height-val').textContent = val + 'px';
      document.getElementById('setting-ttd-height').value = val;
      document.getElementById('setting-ttd-height-val').textContent = val + 'px';
      this.saveState();
      this.renderPreview();
    });

    // Modal Pusat Cetak
    document.getElementById('btn-pc-download-pdf').addEventListener('click', () => PrintEngine.downloadPdf());
    document.getElementById('btn-pc-download-docx').addEventListener('click', () => PrintEngine.downloadDocx());
    document.getElementById('btn-pc-browser-print').addEventListener('click', () => PrintEngine.printBrowser());
    document.getElementById('btn-pc-open-tab').addEventListener('click', () => PrintEngine.openInNewTab());
    document.getElementById('btn-pc-download-html').addEventListener('click', () => PrintEngine.downloadStandaloneHtml());
    document.getElementById('btn-pc-close').addEventListener('click', () => PrintEngine.closePrintCenter());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!document.getElementById('print-center-modal').classList.contains('hidden')) PrintEngine.closePrintCenter();
        if (!addModal.classList.contains('hidden')) closeAddModal();
      }
    });

    // Pengaturan Lembaga & Pejabat ([data-setting])
    document.querySelectorAll('[data-setting]').forEach(el => {
      const key = el.dataset.setting;
      const evt = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        this.state.settings[key] = key === 'kkmGlobal' ? (Number(el.value) || 76) : el.value;
        this.saveState();
        this.updateHeader();
        if (key === 'mottoFooter') this.updateFooterMotto();
        if (this.state.activeTab === 'pratinjau') this.renderPreview();
      });
    });

    document.querySelectorAll('input[name="logoPos"]').forEach(r => {
      r.addEventListener('change', () => {
        this.state.settings.logoPos = r.value;
        this.saveState();
        this.renderLogos();
        this.updateLogoPosUI();
        this.renderPreview();
        this.renderTemplateLivePreview();
        this.toast('Posisi logo berhasil diperbarui.', 'success');
      });
    });
    document.querySelectorAll('input[name="ttdPos"]').forEach(r => {
      r.addEventListener('change', () => {
        this.state.settings.ttdPos = r.value;
        this.saveState();
        this.renderPreview();
        this.updateTtdPosLabel();
      });
    });
    document.getElementById('setting-ttd-height').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      this.state.settings.ttdHeight = val;
      document.getElementById('setting-ttd-height-val').textContent = val + 'px';
      document.getElementById('quick-ttd-height').value = val;
      document.getElementById('quick-ttd-height-val').textContent = val + 'px';
      this.saveState();
      if (this.state.activeTab === 'pratinjau') this.renderPreview();
    });

    // Upload Logo & TTD
    const bindImageUpload = (inputId, settingKey, resetId, label) => {
      document.getElementById(inputId).addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 800 * 1024) {
          this.toast('Ukuran gambar maksimal 800 KB agar penyimpanan tetap ringan.', 'error');
          return;
        }
        const reader = new FileReader();
        reader.onload = (ev) => {
          this.state.settings[settingKey] = ev.target.result;
          this.saveState();
          this.renderLogos();
          this.updateLogoPosUI();
          this.renderPreview();
          this.renderTemplateLivePreview();
          this.toast(`${label} berhasil diperbarui.`, 'success');
        };
        reader.readAsDataURL(file);
        e.target.value = '';
      });
      document.getElementById(resetId).addEventListener('click', () => {
        this.state.settings[settingKey] = null;
        this.saveState();
        this.renderLogos();
        this.updateLogoPosUI();
        this.renderPreview();
        this.renderTemplateLivePreview();
        this.toast(`${label} direset ke default.`, 'info');
      });
    };
    bindImageUpload('upload-logo-kiri', 'logoKiriData', 'reset-logo-kiri', 'Logo Sekolah');
    bindImageUpload('upload-logo-kanan', 'logoKananData', 'reset-logo-kanan', 'Logo Bumi Tilawah');
    bindImageUpload('upload-ttd-guru', 'ttdGuruData', 'reset-ttd-guru', 'TTD Guru');
    bindImageUpload('upload-ttd-kepsek', 'ttdKepsekData', 'reset-ttd-kepsek', 'TTD Kepsek');
    bindImageUpload('upload-ttd-ketua', 'ttdKetuaData', 'reset-ttd-ketua', 'TTD Ketua');

    // Akun Login
    document.getElementById('btn-save-auth').addEventListener('click', () => {
      const u = document.getElementById('setting-auth-user').value.trim();
      const p = document.getElementById('setting-auth-pass').value;
      if (!u || !p) {
        this.toast('Username dan password tidak boleh kosong.', 'error');
        return;
      }
      AuthAdapter.setCredentials(u, p);
      this.toast('Akun login berhasil diperbarui.', 'success');
    });

    // Backup & Restore JSON
    document.getElementById('btn-backup-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ settings: this.state.settings, students: this.state.students }, null, 2)], { type: 'application/json' });
      PrintEngine._triggerDownload(blob, `Backup_Rapor_GSM_${this.state.settings.semester}_${this.state.settings.tahunPelajaran}.json`);
      this.toast('Backup JSON berhasil diunduh.', 'success');
    });

    document.getElementById('input-restore-json').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target.result);
          if (!Array.isArray(data.students)) throw new Error('Format JSON tidak valid.');
          this.state.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
          this.state.students = data.students;
          this.state.previewIndex = 0;
          this.saveState();
          this.renderLogos();
          this.renderAll();
          this.toast(`Backup berhasil dipulihkan (${data.students.length} siswa).`, 'success');
        } catch (err) {
          this.toast('Gagal membaca backup JSON: ' + err.message, 'error');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Export & Import Excel
    document.getElementById('btn-export-xlsx').addEventListener('click', () => this.exportExcel());
    document.getElementById('btn-leger-export-xlsx').addEventListener('click', () => this.exportExcel());
    document.getElementById('input-import-xlsx').addEventListener('change', (e) => this.importExcel(e));

    // Reset 2-klik aman (tanpa confirm())
    document.getElementById('btn-reset-default').addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (btn.dataset.confirm !== '1') {
        btn.dataset.confirm = '1';
        btn.textContent = 'Klik Lagi untuk Reset!';
        btn.className = 'px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white border border-red-700 text-xs font-bold transition';
        setTimeout(() => {
          if (btn.isConnected) {
            btn.dataset.confirm = '';
            btn.textContent = 'Reset ke 10 Siswa Awal';
            btn.className = 'px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition';
          }
        }, 3500);
        return;
      }
      btn.dataset.confirm = '';
      btn.textContent = 'Reset ke 10 Siswa Awal';
      btn.className = 'px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition';
      this.state.settings = { ...DEFAULT_SETTINGS };
      this.state.students = JSON.parse(JSON.stringify(DEFAULT_STUDENTS));
      this.state.previewIndex = 0;
      this.saveState();
      this.renderLogos();
      this.renderAll();
      this.toast('Data berhasil direset ke 10 siswa awal.', 'info');
    });
  },

  switchTab(tab) {
    this.state.activeTab = tab;
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    const activePanel = document.getElementById(`tab-${tab}`);
    if (activePanel) activePanel.classList.remove('hidden');

    document.querySelectorAll('.tab-btn').forEach(btn => {
      const isAct = btn.dataset.tab === tab;
      btn.className = isAct
        ? 'tab-btn px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition bg-white text-emerald-900 shadow-sm'
        : 'tab-btn px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition text-emerald-100 hover:bg-white/10';
    });

    if (tab === 'ringkasan') this.renderDashboard();
    if (tab === 'leger') this.renderLeger();
    if (tab === 'pratinjau') this.renderPreview();
    if (tab === 'template') this.renderTemplateManager();
    if (tab === 'pengaturan') this.renderSettings();
  },

  updateHeader() {
    const el = document.getElementById('header-subtitle');
    if (el) {
      el.textContent = `${this.state.settings.namaSekolah} • Semester ${this.state.settings.semester} • ${this.state.settings.tahunPelajaran}`;
    }
  },

  updateFooterMotto() {
    const el = document.getElementById('app-footer-motto');
    if (el) el.textContent = this.state.settings.mottoFooter || 'Mencetak Generasi Qurani Berprestasi';
  },

  swapLogoPosition() {
    this.state.settings.logoPos = this.state.settings.logoPos === 'bumi-left' ? 'sekolah-left' : 'bumi-left';
    this.saveState();
    this.renderLogos();
    this.updateLogoPosUI();
    this.renderPreview();
    this.renderTemplateLivePreview();
    this.toast(
      this.state.settings.logoPos === 'bumi-left'
        ? 'Posisi logo ditukar: Bumi Tilawah di Kiri, Sekolah di Kanan.'
        : 'Posisi logo ditukar: Sekolah di Kiri, Bumi Tilawah di Kanan.',
      'success'
    );
  },

  updateLogoPosUI() {
    const isSwapped = this.state.settings.logoPos === 'bumi-left';
    const btnLabel = document.getElementById('label-logo-pos');
    if (btnLabel) {
      btnLabel.textContent = isSwapped
        ? 'Tukar Logo (Bumi Kiri / Sekolah Kanan)'
        : 'Tukar Logo (Sekolah Kiri / Bumi Kanan)';
    }
    document.querySelectorAll('input[name="logoPos"]').forEach(r => {
      r.checked = r.value === (isSwapped ? 'bumi-left' : 'sekolah-left');
    });
    const badgeSekolah = document.getElementById('badge-pos-sekolah');
    const badgeBumi = document.getElementById('badge-pos-bumi');
    if (badgeSekolah) {
      badgeSekolah.textContent = isSwapped ? 'Posisi: Kanan' : 'Posisi: Kiri';
      badgeSekolah.className = isSwapped
        ? 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800'
        : 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800';
    }
    if (badgeBumi) {
      badgeBumi.textContent = isSwapped ? 'Posisi: Kiri' : 'Posisi: Kanan';
      badgeBumi.className = isSwapped
        ? 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800'
        : 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800';
    }
    const prevLeft = document.getElementById('setting-logo-preview-left');
    const prevRight = document.getElementById('setting-logo-preview-right');
    const capLeft = document.getElementById('setting-logo-cap-left');
    const capRight = document.getElementById('setting-logo-cap-right');
    if (prevLeft && prevRight) {
      const sekolahMini = this.state.settings.logoKiriData
        ? `<img src="${this.state.settings.logoKiriData}" class="w-9 h-9 object-contain" alt="Logo Sekolah" />`
        : DEFAULT_LOGO_SEKOLAH_SVG.replace('width="68" height="68"', 'width="36" height="36"');
      const bumiMini = this.state.settings.logoKananData
        ? `<img src="${this.state.settings.logoKananData}" class="w-9 h-9 object-contain" alt="Logo Bumi Tilawah" />`
        : DEFAULT_LOGO_BUMI_SVG.replace('width="68" height="68"', 'width="36" height="36"');
      prevLeft.innerHTML = isSwapped ? bumiMini : sekolahMini;
      prevRight.innerHTML = isSwapped ? sekolahMini : bumiMini;
      if (capLeft) capLeft.textContent = isSwapped ? 'Kiri: Bumi Tilawah' : 'Kiri: Sekolah';
      if (capRight) capRight.textContent = isSwapped ? 'Kanan: Sekolah' : 'Kanan: Bumi Tilawah';
    }
  },

  updateTtdPosLabel() {
    document.getElementById('label-ttd-pos').textContent = this.state.settings.ttdPos === 'kepsek-left'
      ? 'Tukar Posisi TTD (Kepsek Kiri / Ketua Kanan)'
      : 'Tukar Posisi TTD (Ketua Kiri / Kepsek Kanan)';
  },

  renderAll() {
    this.updateHeader();
    this.updateFooterMotto();
    this.renderDashboard();
    this.renderLeger();
    this.renderPreview();
    this.renderTemplateManager();
    this.renderSettings();
  },

  renderDashboard() {
    const kkm = Number(this.state.settings.kkmGlobal) || 76;
    const computed = this.state.students.map(s => ({ student: s, hasil: KalkulatorModule.hitung(s, kkm) }));
    const total = computed.length;
    const validAvg = computed.filter(c => c.hasil.rataAkhir !== null);
    const classAvg = validAvg.length ? Math.round(validAvg.reduce((a, c) => a + c.hasil.rataAkhir, 0) / validAvg.length) : 0;
    const tuntas = validAvg.filter(c => c.hasil.rataAkhir >= kkm).length;
    const perluBimbingan = computed.filter(c => c.hasil.belowKkmCount > 0 || (c.hasil.rataAkhir !== null && c.hasil.rataAkhir < kkm)).length;

    document.getElementById('stat-cards').innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <p class="text-xs font-semibold text-slate-500">Total Siswa</p>
        <p class="text-2xl sm:text-3xl font-extrabold text-emerald-950 mt-1">${total}</p>
        <p class="text-[11px] text-emerald-700 font-medium mt-1">Aktif terdata</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <p class="text-xs font-semibold text-slate-500">Rata-Rata Kelas</p>
        <p class="text-2xl sm:text-3xl font-extrabold text-emerald-800 mt-1">${classAvg}</p>
        <p class="text-[11px] text-slate-500 mt-1">Bulat tanpa desimal</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <p class="text-xs font-semibold text-slate-500">Tuntas KKM (${kkm})</p>
        <p class="text-2xl sm:text-3xl font-extrabold text-blue-700 mt-1">${tuntas}</p>
        <p class="text-[11px] text-slate-500 mt-1">${total ? Math.round((tuntas / total) * 100) : 0}% dari total siswa</p>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <p class="text-xs font-semibold text-slate-500">Perlu Bimbingan</p>
        <p class="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-1">${perluBimbingan}</p>
        <p class="text-[11px] text-slate-500 mt-1">Ada indikator &lt; KKM</p>
      </div>
    `;

    const counts = { A: 0, B: 0, C: 0, D: 0 };
    computed.forEach(c => { if (counts[c.hasil.predikat] !== undefined) counts[c.hasil.predikat]++; });
    const barColors = { A: 'bg-emerald-600', B: 'bg-blue-600', C: 'bg-amber-500', D: 'bg-red-500' };
    const barLabels = { A: 'Predikat A (≥90)', B: 'Predikat B (80-89)', C: 'Predikat C (75-79)', D: 'Predikat D (<75)' };

    document.getElementById('predikat-bars').innerHTML = ['A', 'B', 'C', 'D'].map(p => {
      const pct = total ? Math.round((counts[p] / total) * 100) : 0;
      return `
        <div>
          <div class="flex justify-between text-xs font-semibold mb-1">
            <span>${barLabels[p]}</span>
            <span>${counts[p]} siswa (${pct}%)</span>
          </div>
          <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div class="h-full ${barColors[p]} rounded-full transition-all" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }).join('');

    const sortedDesc = [...validAvg].sort((a, b) => b.hasil.rataAkhir - a.hasil.rataAkhir).slice(0, 5);
    document.getElementById('top-students-list').innerHTML = sortedDesc.length
      ? sortedDesc.map((item, i) => `
          <div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-emerald-50/70 border border-emerald-100 text-xs">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-5 h-5 rounded-full bg-emerald-800 text-white text-[10px] font-bold flex items-center justify-center shrink-0">${i + 1}</span>
              <span class="font-semibold text-slate-800 truncate">${PrintEngine.esc(item.student.nama)}</span>
            </div>
            <span class="font-extrabold text-emerald-800 shrink-0">${item.hasil.rataAkhir} (${item.hasil.predikat})</span>
          </div>
        `).join('')
      : '<p class="text-xs text-slate-400">Belum ada data nilai.</p>';

    const att = computed.filter(c => c.hasil.belowKkmCount > 0 || (c.hasil.rataAkhir !== null && c.hasil.rataAkhir < kkm))
      .sort((a, b) => (a.hasil.rataAkhir ?? 999) - (b.hasil.rataAkhir ?? 999)).slice(0, 5);
    document.getElementById('attention-students-list').innerHTML = att.length
      ? att.map(item => `
          <div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-amber-50 border border-amber-100 text-xs">
            <span class="font-semibold text-slate-800 truncate">${PrintEngine.esc(item.student.nama)}</span>
            <span class="font-bold text-amber-800 shrink-0">${item.hasil.belowKkmCount} nilai &lt; KKM</span>
          </div>
        `).join('')
      : '<p class="text-xs text-emerald-700 font-medium">Semua siswa telah memenuhi KKM!</p>';
  },

  renderLeger() {
    const filterSel = document.getElementById('leger-filter-gsm');
    const classes = [...new Set(this.state.students.map(s => s.kelasGsm).filter(Boolean))];
    const cur = this.state.filterGsm;
    filterSel.innerHTML = `<option value="">Semua Kelas GSM</option>` + classes.map(c => `<option value="${PrintEngine.esc(c)}">${PrintEngine.esc(c)}</option>`).join('');
    filterSel.value = classes.includes(cur) ? cur : '';

    const tab = this.state.activeSubtab;
    let headCols = `
      <th class="sticky-no px-2 py-2.5 text-center w-[42px] border-r border-emerald-800">No</th>
      <th class="sticky-nama px-3 py-2.5 text-left min-w-[200px] border-r border-emerald-800">Nama Siswa</th>
    `;
    if (tab === 'identitas' || tab === 'semua') {
      headCols += `
        <th class="px-2 py-2.5 min-w-[74px]">Kelas Reg</th>
        <th class="px-2 py-2.5 min-w-[120px]">Kelas GSM</th>
        <th class="px-2 py-2.5 min-w-[140px]">Capaian Tahfidz</th>
        <th class="px-2 py-2.5 min-w-[66px]">Hafalan</th>
        <th class="px-2 py-2.5 min-w-[66px]">Tajwid</th>
        <th class="px-2 py-2.5 min-w-[66px]">Fashoha</th>
      `;
    }
    if (tab === 'btq' || tab === 'semua') {
      headCols += `
        <th class="px-2 py-2.5 min-w-[70px]" title="Membaca huruf hijaiyyah bersyakal">Syakal</th>
        <th class="px-2 py-2.5 min-w-[70px]" title="Membaca huruf hijaiyyah bersambung">Sambung</th>
        <th class="px-2 py-2.5 min-w-[70px]" title="Membaca potongan ayat dan surat pilihan">Ayat</th>
        <th class="px-2 py-2.5 min-w-[70px]" title="Kerapian penulisan huruf hijaiyyah">Tulis Hrf</th>
        <th class="px-2 py-2.5 min-w-[70px]" title="Kerapian penulisan potongan ayat">Tulis Ayat</th>
      `;
    }
    if (tab === 'diniyah' || tab === 'semua') {
      headCols += `
        <th class="px-2 py-2.5 min-w-[70px]">Aqidah</th>
        <th class="px-2 py-2.5 min-w-[70px]">Akhlak</th>
        <th class="px-2 py-2.5 min-w-[70px]">Fiqih</th>
      `;
    }
    if (tab === 'hasil' || tab === 'semua') {
      headCols += `
        <th class="px-2 py-2.5 min-w-[70px]">Tahfidz</th>
        <th class="px-2 py-2.5 min-w-[66px]">BTQ</th>
        <th class="px-2 py-2.5 min-w-[66px]">Diniyah</th>
        <th class="px-2 py-2.5 min-w-[78px] bg-emerald-800">Rata Akhir</th>
        <th class="px-2 py-2.5 min-w-[130px] bg-emerald-800">Terbilang</th>
        <th class="px-2 py-2.5 min-w-[60px] bg-emerald-800">Pred</th>
        <th class="px-2 py-2.5 min-w-[210px]">Catatan (Override)</th>
      `;
    }
    headCols += `<th class="px-2 py-2.5 min-w-[116px] text-center">Aksi</th>`;
    document.getElementById('leger-thead').innerHTML = `<tr>${headCols}</tr>`;
    this.renderLegerBody();
  },

  renderLegerBody() {
    const kkm = Number(this.state.settings.kkmGlobal) || 76;
    const tab = this.state.activeSubtab;
    const filtered = this.state.students.filter(s => {
      const matchQ = !this.state.searchQuery || s.nama.toLowerCase().includes(this.state.searchQuery);
      const matchG = !this.state.filterGsm || s.kelasGsm === this.state.filterGsm;
      return matchQ && matchG;
    });

    document.getElementById('leger-count-label').textContent = `${filtered.length} siswa ditampilkan`;

    const scoreInput = (s, field) => {
      const val = KalkulatorModule.isValidScore(s[field]) ? s[field] : '';
      const low = val !== '' && Number(val) < kkm;
      return `<td class="p-1.5"><input type="number" min="0" max="100" value="${val}" placeholder="-" data-id="${s.id}" data-field="${field}" class="leger-input text-center ${low ? 'below-kkm' : ''}" /></td>`;
    };

    document.getElementById('leger-tbody').innerHTML = filtered.map((s, idx) => {
      const h = KalkulatorModule.hitung(s, kkm);
      let row = `
        <td class="sticky-no px-2 py-1.5 text-center font-semibold text-slate-500 border-r border-slate-100">${idx + 1}</td>
        <td class="sticky-nama p-1.5 border-r border-slate-100">
          <input type="text" value="${PrintEngine.esc(s.nama)}" data-id="${s.id}" data-field="nama" class="leger-input font-semibold uppercase" />
        </td>
      `;
      if (tab === 'identitas' || tab === 'semua') {
        row += `
          <td class="p-1.5"><input type="text" value="${PrintEngine.esc(s.kelasReg || '')}" data-id="${s.id}" data-field="kelasReg" class="leger-input text-center" /></td>
          <td class="p-1.5"><input type="text" value="${PrintEngine.esc(s.kelasGsm || '')}" data-id="${s.id}" data-field="kelasGsm" class="leger-input" /></td>
          <td class="p-1.5"><input type="text" value="${PrintEngine.esc(s.capaianTahfidz || '')}" data-id="${s.id}" data-field="capaianTahfidz" class="leger-input" /></td>
          ${scoreInput(s, 'hafalan')}
          ${scoreInput(s, 'tajwid')}
          ${scoreInput(s, 'fashoha')}
        `;
      }
      if (tab === 'btq' || tab === 'semua') {
        row += `${scoreInput(s, 'btq1')}${scoreInput(s, 'btq2')}${scoreInput(s, 'btq3')}${scoreInput(s, 'btq4')}${scoreInput(s, 'btq5')}`;
      }
      if (tab === 'diniyah' || tab === 'semua') {
        row += `${scoreInput(s, 'aqidah')}${scoreInput(s, 'akhlak')}${scoreInput(s, 'fiqih')}`;
      }
      if (tab === 'hasil' || tab === 'semua') {
        const badge = h.predikat === 'A' ? 'bg-emerald-100 text-emerald-800'
          : h.predikat === 'B' ? 'bg-blue-100 text-blue-800'
          : h.predikat === 'C' ? 'bg-amber-100 text-amber-800'
          : h.predikat === 'D' ? 'bg-red-100 text-red-800'
          : 'bg-slate-100 text-slate-600';
        row += `
          <td data-calc="rataTahfidz" class="px-2 py-1.5 text-center font-semibold text-slate-700">${h.rataTahfidz !== null ? h.rataTahfidz : '-'}</td>
          <td data-calc="rataBtq" class="px-2 py-1.5 text-center font-semibold text-slate-700">${h.rataBtq !== null ? h.rataBtq : '-'}</td>
          <td data-calc="rataDin" class="px-2 py-1.5 text-center font-semibold text-slate-700">${h.rataDin !== null ? h.rataDin : '-'}</td>
          <td data-calc="rataAkhir" class="px-2 py-1.5 text-center font-extrabold text-emerald-900 bg-emerald-50/70">${h.rataAkhir !== null ? h.rataAkhir : '-'}</td>
          <td data-calc="terbilangAkhir" class="px-2 py-1.5 text-slate-700 bg-emerald-50/40">${PrintEngine.esc(h.terbilangAkhir)}</td>
          <td class="px-2 py-1.5 text-center"><span data-calc="predikat" class="inline-block px-2 py-0.5 rounded-full font-extrabold text-[11px] ${badge}">${h.predikat}</span></td>
          <td class="p-1.5"><input type="text" value="${PrintEngine.esc(s.catatanCustom || '')}" placeholder="Otomatis: ${PrintEngine.esc(h.catatanAuto.slice(0, 28))}..." data-id="${s.id}" data-field="catatanCustom" class="leger-input" /></td>
        `;
      }

      row += `
        <td class="px-2 py-1.5 text-center whitespace-nowrap">
          <div class="inline-flex items-center gap-1">
            <button type="button" data-action="preview" data-id="${s.id}" title="Pratinjau Rapor" class="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">Lihat</button>
            <button type="button" data-action="print" data-id="${s.id}" title="Cetak 1 Siswa" class="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold">Cetak</button>
            <button type="button" data-action="delete" data-id="${s.id}" title="Hapus Siswa" class="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold">&times;</button>
          </div>
        </td>
      `;
      return `<tr data-row-id="${s.id}" class="hover:bg-slate-50/80">${row}</tr>`;
    }).join('');

    const tbody = document.getElementById('leger-tbody');
    tbody.querySelectorAll('input[data-field]').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const id = e.target.dataset.id;
        const field = e.target.dataset.field;
        const student = this.state.students.find(x => x.id === id);
        if (!student) return;

        if (SCORE_KEYS.includes(field)) {
          const raw = e.target.value.trim();
          if (raw === '') {
            student[field] = null;
            e.target.classList.remove('below-kkm');
          } else {
            const num = KalkulatorModule.toNum(raw);
            student[field] = num;
            e.target.classList.toggle('below-kkm', num !== null && num < kkm);
          }
        } else if (field === 'nama') {
          student.nama = e.target.value.toUpperCase();
        } else {
          student[field] = e.target.value;
        }

        const tr = e.target.closest('tr');
        if (tr) {
          const updated = KalkulatorModule.hitung(student, kkm);
          const setCalc = (key, val) => {
            const cell = tr.querySelector(`[data-calc="${key}"]`);
            if (cell) cell.textContent = val;
          };
          setCalc('rataTahfidz', updated.rataTahfidz !== null ? updated.rataTahfidz : '-');
          setCalc('rataBtq', updated.rataBtq !== null ? updated.rataBtq : '-');
          setCalc('rataDin', updated.rataDin !== null ? updated.rataDin : '-');
          setCalc('rataAkhir', updated.rataAkhir !== null ? updated.rataAkhir : '-');
          setCalc('terbilangAkhir', updated.terbilangAkhir);
          const predEl = tr.querySelector('[data-calc="predikat"]');
          if (predEl) {
            predEl.textContent = updated.predikat;
            const badgeCls = updated.predikat === 'A' ? 'bg-emerald-100 text-emerald-800'
              : updated.predikat === 'B' ? 'bg-blue-100 text-blue-800'
              : updated.predikat === 'C' ? 'bg-amber-100 text-amber-800'
              : updated.predikat === 'D' ? 'bg-red-100 text-red-800'
              : 'bg-slate-100 text-slate-600';
            predEl.className = `inline-block px-2 py-0.5 rounded-full font-extrabold text-[11px] ${badgeCls}`;
          }
        }
        this.saveState();
      });

      if (inp.dataset.field === 'kelasGsm') {
        inp.addEventListener('change', () => this.renderLeger());
      }
    });

    tbody.querySelectorAll('button[data-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const action = btn.dataset.action;
        const idx = this.state.students.findIndex(x => x.id === id);
        if (idx === -1) return;
        const student = this.state.students[idx];

        if (action === 'preview') {
          this.state.previewIndex = idx;
          this.switchTab('pratinjau');
        } else if (action === 'print') {
          PrintEngine.openPrintCenter([student], student.nama);
        } else if (action === 'delete') {
          if (btn.dataset.confirm !== '1') {
            btn.dataset.confirm = '1';
            btn.textContent = 'Yakin?';
            btn.className = 'px-2 py-1 rounded-lg bg-red-600 text-white border border-red-700 text-[11px] font-bold';
            setTimeout(() => {
              if (btn.isConnected) {
                btn.dataset.confirm = '';
                btn.innerHTML = '&times;';
                btn.className = 'px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold';
              }
            }, 3000);
            return;
          }
          this.state.students.splice(idx, 1);
          if (this.state.previewIndex >= this.state.students.length) {
            this.state.previewIndex = Math.max(0, this.state.students.length - 1);
          }
          this.saveState();
          this.renderAll();
          this.toast(`Siswa ${student.nama} dihapus.`, 'info');
        }
      });
    });
  },

  async renderPreview() {
    const sel = document.getElementById('preview-student-select');
    const tplSel = document.getElementById('preview-template-select');
    const container = document.getElementById('preview-sheet-container');
    const activeTpl = TemplateManagerModule.getActive();

    tplSel.innerHTML = TemplateManagerModule.getAll()
      .map(t => `<option value="${t.id}">${PrintEngine.esc(t.name)}</option>`)
      .join('');
    tplSel.value = activeTpl.id;
    document.getElementById('preview-paper-label').textContent = activeTpl.paper === 'f4'
      ? 'Pratinjau Kertas F4 / Folio (215 × 330 mm)'
      : 'Pratinjau Kertas A4 (210 × 297 mm)';
    const dashTpl = document.getElementById('dash-active-template-name');
    if (dashTpl) dashTpl.textContent = activeTpl.name;

    if (!this.state.students.length) {
      sel.innerHTML = `<option>Belum ada siswa</option>`;
      container.innerHTML = `<div class="bg-white p-10 rounded-xl text-center text-slate-500 text-sm">Tambahkan siswa terlebih dahulu di tab Input Leger Nilai.</div>`;
      return;
    }
    if (this.state.previewIndex >= this.state.students.length) this.state.previewIndex = 0;

    sel.innerHTML = this.state.students.map((s, i) => `<option value="${i}">${i + 1}. ${PrintEngine.esc(s.nama)} (${PrintEngine.esc(s.kelasGsm)})</option>`).join('');
    sel.value = String(this.state.previewIndex);

    const s = this.state.students[this.state.previewIndex];
    await PrintEngine.renderTemplateInto(container, s, this.state.previewIndex, this.state.settings, activeTpl);
    this.updateLogoPosUI();
    this.updateTtdPosLabel();
    document.getElementById('quick-ttd-height').value = this.state.settings.ttdHeight;
    document.getElementById('quick-ttd-height-val').textContent = this.state.settings.ttdHeight + 'px';
    document.getElementById('label-cetak-semua-btn').textContent = `Cetak Semua (${this.state.students.length} Siswa)`;
  },

  async renderTemplateManager() {
    const all = TemplateManagerModule.getAll();
    const active = TemplateManagerModule.getActive();
    const gallery = document.getElementById('tpl-gallery');
    const dashTpl = document.getElementById('dash-active-template-name');
    if (dashTpl) dashTpl.textContent = active.name;

    const typeBadge = (t) => {
      if (t.sourceType === 'docx-native') return 'WORD PRESISI (.DOCX)';
      if (t.sourceType === 'html') return 'HTML + CSS';
      if (t.sourceType === 'docx') return 'WORD FALLBACK';
      return 'PRESET';
    };

    gallery.innerHTML = all.map(t => {
      const isActive = t.id === active.id;
      return `
        <div class="rounded-2xl border p-4 transition ${isActive ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-500' : 'border-slate-200 bg-white hover:border-slate-300'}">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="text-xs font-extrabold text-slate-900">${PrintEngine.esc(t.name)}</h3>
              <p class="text-[11px] text-slate-500 mt-0.5 uppercase">${typeBadge(t)} • ${t.paper === 'f4' ? 'F4/Folio' : 'A4'}</p>
            </div>
            ${isActive ? '<span class="px-2 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-bold">AKTIF</span>' : ''}
          </div>
          <div class="flex flex-wrap gap-1.5 mt-3">
            ${!isActive ? `<button type="button" data-tpl-activate="${t.id}" class="px-2.5 py-1 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold">Aktifkan</button>` : ''}
            ${!t.isPreset ? `<button type="button" data-tpl-delete="${t.id}" class="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold">Hapus</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    gallery.querySelectorAll('[data-tpl-activate]').forEach(btn => {
      btn.addEventListener('click', async () => {
        TemplateManagerModule.setActive(btn.dataset.tplActivate);
        await this.renderTemplateManager();
        await this.renderPreview();
        this.toast(`Template "${TemplateManagerModule.getActive().name}" diaktifkan.`, 'success');
      });
    });
    gallery.querySelectorAll('[data-tpl-delete]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.tplDelete;
        await IDBStore.del('docx_' + id);
        await IDBStore.del('html_' + id);
        TemplateManagerModule.customTemplates = TemplateManagerModule.customTemplates.filter(x => x.id !== id);
        TemplateManagerModule.saveCustom();
        if (TemplateManagerModule.activeId === id) TemplateManagerModule.setActive('preset-bumi-tilawah');
        await this.renderTemplateManager();
        await this.renderPreview();
        this.toast('Template kustom dihapus.', 'info');
      });
    });

    document.getElementById('tpl-editor-active-name').textContent = active.name;
    document.getElementById('tpl-field-name').value = active.name;
    document.getElementById('tpl-field-paper').value = active.paper || 'a4';
    document.getElementById('tpl-field-font').value = active.font || '"Times New Roman", Times, Georgia, serif';
    document.getElementById('tpl-field-accent').value = active.accent || '#14532d';
    document.getElementById('tpl-field-margin').value = active.marginMm || 10;
    document.getElementById('tpl-field-label-kepsek').value = active.labelKepsek || '';
    document.getElementById('tpl-field-label-ketua').value = active.labelKetua || '';
    document.getElementById('tpl-field-label-wali').value = active.labelWali || '';

    const ta = document.getElementById('tpl-html-textarea');
    if (active.sourceType === 'docx-native') {
      ta.value = '<!-- Template ini memakai engine Word (.docx) presisi asli.\n     Edit di MS Word lalu import ulang, atau gunakan "Peta Ganti Teks" di atas. -->';
    } else if (active.sourceType === 'html') {
      ta.value = (active.customCss ? `<style>\n${active.customCss}\n</style>\n` : '') + (active.customHtml || '');
    } else {
      ta.value = active.customHtml || '<!-- Klik "Duplikat & Edit" atau import file .docx / .html untuk mengedit kode HTML template kustom -->';
    }

    const cs = document.getElementById('tpl-tag-cheatsheet');
    cs.innerHTML = TemplateManagerModule.TAG_GROUPS.map(g => `
      <div>
        <p class="font-bold text-emerald-900 mb-1">${g.group}</p>
        <div class="flex flex-wrap gap-1">
          ${g.tags.map(tag => `<button type="button" data-copy-tag="${tag}" class="px-1.5 py-0.5 rounded bg-white border border-slate-300 hover:bg-emerald-50 hover:border-emerald-400 font-mono text-[10px]">${tag}</button>`).join('')}
        </div>
      </div>
    `).join('');
    cs.querySelectorAll('[data-copy-tag]').forEach(b => {
      b.addEventListener('click', () => {
        ta.setRangeText(b.dataset.copyTag, ta.selectionStart, ta.selectionEnd, 'end');
        this.toast(`Tag ${b.dataset.copyTag} disisipkan ke editor.`, 'success');
      });
    });

    this.renderTagMapper();
    await this.renderTemplateLivePreview();
  },

  renderTagMapper() {
    const active = TemplateManagerModule.getActive();
    const card = document.getElementById('tpl-tag-mapper-card');
    const notice = document.getElementById('tpl-tag-mapper-notice');
    const body = document.getElementById('tpl-tag-mapper-body');
    const replaceWrap = document.getElementById('tpl-text-replace-wrap');
    const replaceList = document.getElementById('tpl-text-replace-list');

    if (active.isPreset) {
      card.classList.add('hidden');
      return;
    }

    const isDocx = active.sourceType === 'docx-native';
    const tags = isDocx ? (active.detectedTags || []) : TemplateManagerModule.scanTags(active.customHtml || '');
    card.classList.remove('hidden');
    replaceWrap.classList.remove('hidden');

    if (tags.length === 0) {
      notice.classList.remove('hidden');
      notice.innerHTML = isDocx
        ? `<strong>File Word berhasil dimuat 100% sesuai aslinya!</strong> Belum ditemukan tag placeholder seperti <code>{{NAMA_SISWA}}</code>. Gunakan <strong>Peta Ganti Teks</strong> di bawah untuk mengganti teks contoh secara otomatis.`
        : `Belum ditemukan tag placeholder seperti <code>{{NAMA_SISWA}}</code>. Tambahkan tag di Editor HTML atau pakai <strong>Peta Ganti Teks</strong> di bawah.`;
      if (!active.textReplacements || !active.textReplacements.length) {
        active.textReplacements = [
          { search: '', targetKey: 'NAMA_SISWA' },
          { search: '', targetKey: 'KELAS_GSM' },
          { search: '', targetKey: 'CAPAIAN_TAHFIDZ' }
        ];
      }
    } else {
      notice.classList.add('hidden');
    }

    const dummyMap = this.state.students[0]
      ? TemplateManagerModule.buildDataMap(this.state.students[0], 0, this.state.settings, active)
      : {};
    document.getElementById('tpl-tag-stats').textContent = `${tags.length} tag terdeteksi`;

    body.innerHTML = tags.map(t => {
      const matched = dummyMap[t.toUpperCase().trim()] !== undefined;
      const curMap = (active.customMap && active.customMap[t]) || '';
      return `
        <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border ${matched ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'} text-xs">
          <span class="font-mono font-bold ${matched ? 'text-emerald-900' : 'text-amber-900'}">${PrintEngine.esc(t)}</span>
          <div class="flex items-center gap-2">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${matched ? 'bg-emerald-200 text-emerald-900' : 'bg-amber-200 text-amber-900'}">${matched ? 'Terhubung Otomatis' : 'Perlu Pemetaan'}</span>
            <select data-map-tag="${PrintEngine.esc(t)}" class="px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px]">
              ${TemplateManagerModule.MAPPER_OPTIONS.map(o => `<option value="${o.value}" ${curMap === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
            </select>
          </div>
        </div>
      `;
    }).join('');

    body.querySelectorAll('[data-map-tag]').forEach(sel => {
      sel.addEventListener('change', () => {
        if (!active.customMap) active.customMap = {};
        active.customMap[sel.dataset.mapTag] = sel.value;
        if (!active.isPreset) TemplateManagerModule.saveCustom();
        this.renderTagMapper();
        this.renderTemplateLivePreview();
        this.renderPreview();
        this.toast(`Pemetaan tag "${sel.dataset.mapTag}" diperbarui.`, 'success');
      });
    });

    const rules = active.textReplacements || [];
    replaceList.innerHTML = rules.map((r, idx) => `
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
        <input type="text" data-rep-idx="${idx}" data-rep-field="search" value="${PrintEngine.esc(r.search || '')}" placeholder="Teks persis di file (mis: BIANCA PUTRI AMARA)" class="sm:col-span-6 leger-input" />
        <select data-rep-idx="${idx}" data-rep-field="targetKey" class="sm:col-span-5 leger-input">
          ${TemplateManagerModule.MAPPER_OPTIONS.filter(o => o.value).map(o => `<option value="${o.value}" ${r.targetKey === o.value ? 'selected' : ''}>Ganti jadi: ${o.label}</option>`).join('')}
        </select>
        <button type="button" data-rep-del="${idx}" class="sm:col-span-1 px-2 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold">&times;</button>
      </div>
    `).join('');

    replaceList.querySelectorAll('[data-rep-field]').forEach(el => {
      el.addEventListener('change', () => {
        const idx = Number(el.dataset.repIdx);
        if (!active.textReplacements[idx]) return;
        active.textReplacements[idx][el.dataset.repField] = el.value;
        if (!active.isPreset) TemplateManagerModule.saveCustom();
        this.renderTemplateLivePreview();
        this.renderPreview();
      });
    });
    replaceList.querySelectorAll('[data-rep-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        active.textReplacements.splice(Number(btn.dataset.repDel), 1);
        if (!active.isPreset) TemplateManagerModule.saveCustom();
        this.renderTagMapper();
        this.renderTemplateLivePreview();
        this.renderPreview();
      });
    });
  },

  async renderTemplateLivePreview() {
    const box = document.getElementById('tpl-live-preview-box');
    if (!box || !this.state.students.length) return;
    const s = this.state.students[this.state.previewIndex] || this.state.students[0];
    await PrintEngine.renderTemplateInto(box, s, this.state.previewIndex || 0, this.state.settings, TemplateManagerModule.getActive());
  },

  renderSettings() {
    document.querySelectorAll('[data-setting]').forEach(el => {
      el.value = this.state.settings[el.dataset.setting] ?? '';
    });
    this.updateLogoPosUI();
    document.querySelectorAll('input[name="ttdPos"]').forEach(r => {
      r.checked = r.value === this.state.settings.ttdPos;
    });
    document.getElementById('setting-ttd-height').value = this.state.settings.ttdHeight;
    document.getElementById('setting-ttd-height-val').textContent = this.state.settings.ttdHeight + 'px';

    const cred = AuthAdapter.getCredentials();
    document.getElementById('setting-auth-user').value = cred.username;
    document.getElementById('setting-auth-pass').value = cred.password;
  },

  exportExcel() {
    if (typeof window.XLSX === 'undefined') {
      this.toast('Library Excel (SheetJS) belum termuat.', 'error');
      return;
    }
    const kkm = Number(this.state.settings.kkmGlobal) || 76;
    const rows = this.state.students.map((s, i) => {
      const h = KalkulatorModule.hitung(s, kkm);
      return {
        'No': i + 1,
        'Nama Siswa': s.nama,
        'Kelas Reg': s.kelasReg,
        'Kelas GSM': s.kelasGsm,
        'Capaian Tahfidz': s.capaianTahfidz,
        'Hafalan': s.hafalan ?? '',
        'Tajwid': s.tajwid ?? '',
        'Fashoha': s.fashoha ?? '',
        'BTQ Syakal': s.btq1 ?? '',
        'BTQ Sambung': s.btq2 ?? '',
        'BTQ Ayat': s.btq3 ?? '',
        'BTQ Tulis Huruf': s.btq4 ?? '',
        'BTQ Tulis Ayat': s.btq5 ?? '',
        'Aqidah': s.aqidah ?? '',
        'Akhlak': s.akhlak ?? '',
        'Fiqih': s.fiqih ?? '',
        'Rata Tahfidz': h.rataTahfidz ?? '',
        'Rata BTQ': h.rataBtq ?? '',
        'Rata Diniyah': h.rataDin ?? '',
        'Rata Akhir': h.rataAkhir ?? '',
        'Terbilang': h.terbilangAkhir,
        'Predikat': h.predikat,
        'Catatan': h.catatanFinal
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Leger GSM');
    XLSX.writeFile(wb, `Leger_Rapor_GSM_${this.state.settings.semester}_${this.state.settings.tahunPelajaran}.xlsx`);
    this.toast('File Excel (.xlsx) berhasil diunduh.', 'success');
  },

  importExcel(e) {
    const file = e.target.files?.[0];
    if (!file || typeof window.XLSX === 'undefined') return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
        if (!rows.length) throw new Error('Sheet kosong.');

        this.state.students = rows.map((r, i) => ({
          id: 'imp_' + Date.now() + '_' + i,
          nama: String(r['Nama Siswa'] || r['NAMA'] || r['Nama'] || `SISWA ${i + 1}`).trim().toUpperCase(),
          kelasReg: String(r['Kelas Reg'] || r['Kelas'] || '1'),
          kelasGsm: String(r['Kelas GSM'] || r['GSM'] || 'Nahawand 1'),
          capaianTahfidz: String(r['Capaian Tahfidz'] || ''),
          hafalan: KalkulatorModule.toNum(r['Hafalan']),
          tajwid: KalkulatorModule.toNum(r['Tajwid']),
          fashoha: KalkulatorModule.toNum(r['Fashoha']),
          btq1: KalkulatorModule.toNum(r['BTQ Syakal']),
          btq2: KalkulatorModule.toNum(r['BTQ Sambung']),
          btq3: KalkulatorModule.toNum(r['BTQ Ayat']),
          btq4: KalkulatorModule.toNum(r['BTQ Tulis Huruf']),
          btq5: KalkulatorModule.toNum(r['BTQ Tulis Ayat']),
          aqidah: KalkulatorModule.toNum(r['Aqidah']),
          akhlak: KalkulatorModule.toNum(r['Akhlak']),
          fiqih: KalkulatorModule.toNum(r['Fiqih']),
          catatanCustom: ''
        }));
        this.state.previewIndex = 0;
        this.saveState();
        this.renderAll();
        this.toast(`Berhasil mengimpor ${this.state.students.length} siswa dari Excel.`, 'success');
      } catch (err) {
        this.toast('Gagal impor Excel: ' + err.message, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  }
};

window.addEventListener('DOMContentLoaded', () => App.init());
