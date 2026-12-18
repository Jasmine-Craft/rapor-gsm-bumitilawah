/* =========================================================================
   js/kalkulator.js — Konstanta Default, AuthAdapter & Mesin Kalkulasi Rapor
   Modul murni tanpa dependensi eksternal (tidak ada import lain)
   ========================================================================= */

/** Daftar 11 kunci indikator nilai numerik */
export const SCORE_KEYS = [
  'hafalan', 'tajwid', 'fashoha',
  'btq1', 'btq2', 'btq3', 'btq4', 'btq5',
  'aqidah', 'akhlak', 'fiqih'
];

/** Logo SVG inline default — SD Negeri Kedungjajang 02 */
export const DEFAULT_LOGO_SEKOLAH_SVG = `<svg width="68" height="68" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-label="Logo Sekolah">
  <path d="M50 5 L86 17 L86 52 C86 75 69 88 50 96 C31 88 14 75 14 52 L14 17 Z" fill="#0f172a"/>
  <path d="M50 9 L82 20 L82 52 C82 72 67 84 50 92 C33 84 18 72 18 52 L18 20 Z" fill="#ffffff"/>
  <path d="M50 12 L79 22 L79 51 C79 70 65 81 50 89 C35 81 21 70 21 51 L21 22 Z" fill="#38bdf8"/>
  <polygon points="50,17 51.4,21 55.6,21 52.2,23.5 53.5,27.5 50,25 46.5,27.5 47.8,23.5 44.4,21 48.6,21" fill="#b45309"/>
  <polygon points="41,20 42,22.8 45,22.8 42.6,24.6 43.5,27.4 41,25.6 38.5,27.4 39.4,24.6 37,22.8 40,22.8" fill="#b45309"/>
  <polygon points="59,20 60,22.8 63,22.8 60.6,24.6 61.5,27.4 59,25.6 56.5,27.4 57.4,24.6 55,22.8 58,22.8" fill="#b45309"/>
  <text x="50" y="36" font-family="Arial, Helvetica, sans-serif" font-size="6.4" font-weight="bold" fill="#ffffff" text-anchor="middle">SD NEGERI</text>
  <text x="50" y="44" font-family="Arial, Helvetica, sans-serif" font-size="4.8" font-weight="bold" fill="#ffffff" text-anchor="middle">KEDUNGJAJANG 02</text>
  <path d="M50 48 C54 53 55 57 50 61 C45 57 46 53 50 48 Z" fill="#ef4444"/>
  <path d="M35 61 Q50 57 50 69 Q50 57 65 61 L65 72 Q50 68 50 75 Q50 68 35 72 Z" fill="#1e3a8a" stroke="#ffffff" stroke-width="1"/>
  <path d="M29 52 Q24 66 39 77" fill="none" stroke="#facc15" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M71 52 Q76 66 61 77" fill="none" stroke="#ea580c" stroke-width="2.6" stroke-linecap="round"/>
  <text x="50" y="84" font-family="Arial, Helvetica, sans-serif" font-size="6.5" font-weight="bold" fill="#0f172a" text-anchor="middle">1982</text>
</svg>`;

/** Logo SVG inline default — Bumi Tilawah Lumajang */
export const DEFAULT_LOGO_BUMI_SVG = `<svg width="68" height="68" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-label="Logo Bumi Tilawah">
  <polygon points="50,6 67,20 88,20 88,41 96,55 88,73 12,73 4,55 12,41 12,20 33,20" fill="#ffffff" stroke="#84cc16" stroke-width="4.5" stroke-linejoin="round"/>
  <path d="M38 42 C38 29 50 23 50 18 C50 23 62 29 62 42 L62 48 L38 48 Z" fill="#047857"/>
  <circle cx="51" cy="34" r="5" fill="#ffffff"/>
  <circle cx="53.2" cy="32.8" r="4.2" fill="#047857"/>
  <text x="50" y="59" font-family="Arial, Helvetica, sans-serif" font-size="11.2" font-weight="bold" fill="#d97706" text-anchor="middle" letter-spacing="0.8">BUMI</text>
  <text x="50" y="69" font-family="Arial, Helvetica, sans-serif" font-size="9.2" font-weight="bold" fill="#d97706" text-anchor="middle" letter-spacing="0.4">TILAWAH</text>
  <path d="M12 80 Q32 74 50 82 Q68 74 88 80" fill="none" stroke="#84cc16" stroke-width="3" stroke-linecap="round"/>
  <path d="M12 85 Q32 79 50 87 Q68 79 88 85" fill="none" stroke="#84cc16" stroke-width="3" stroke-linecap="round"/>
</svg>`;

/** Konfigurasi identitas lembaga, pejabat, TTD & motto footer default */
export const DEFAULT_SETTINGS = {
  namaLembaga: 'BUMI TILAWAH LUMAJANG',
  subLembaga: "MITRA PENGEMBANGAN MUTU PENDIDIKAN AL QUR'AN",
  legalitas: 'AKTA NOTARIS IRMADELA VERDIANA, S.H, M.Kn – NO. SK Kemenkumham: AHU-0007377.AH.01.04. tahun 2026',
  sekretariat: 'Sekretariat : Jl. Lamongan desa Kebonagung - Kec. Sukodono - Kab. Lumajang',
  judulKopSekolah: 'SD NEGERI KEDUNGJAJANG 02 LUMAJANG',
  namaSekolah: 'SDN Kedungjajang 02',
  alamatSekolah: 'Jln. Mayor Kamari Sampurno No. 92',
  semester: 'Ganjil',
  tahunPelajaran: '2026-2027',
  kkmGlobal: 76,
  tempatTanggal: 'Lumajang, 20 Juni 2026',
  guruGsm: 'KHUSNIAH',
  kepalaSekolah: "UMI SA’DIYAH, S.Pd.SD",
  nipKepsek: 'NIP. 19721027 199807 2 001',
  ketuaBumi: 'MUCHAMAD SULTON ABDUL ROKHIM, S.Pd',
  mottoFooter: 'Mencetak Generasi Qurani Berprestasi',
  logoPos: 'sekolah-left',
  ttdPos: 'kepsek-left',
  ttdHeight: 54,
  logoKiriData: null,
  logoKananData: null,
  ttdGuruData: null,
  ttdKepsekData: null,
  ttdKetuaData: null
};

/** 10 data siswa contoh dari berkas Leger Excel */
export const DEFAULT_STUDENTS = [
  { id: 's_1', nama: 'AHMAD FATHIAN ALFARIZI', kelasReg: '1', kelasGsm: 'Nahawand 1', capaianTahfidz: 'annas - al-humazah', hafalan: 83, tajwid: 80, fashoha: 79, btq1: 86, btq2: null, btq3: 82, btq4: 85, btq5: null, aqidah: null, akhlak: 85, fiqih: 85, catatanCustom: '' },
  { id: 's_2', nama: 'ASKARINA ROBIATUL ADAW', kelasReg: '1', kelasGsm: 'Nahawand 1', capaianTahfidz: 'annas - al-lahab', hafalan: 82, tajwid: 79, fashoha: 82, btq1: 80, btq2: null, btq3: 80, btq4: 79, btq5: null, aqidah: null, akhlak: 85, fiqih: 82, catatanCustom: '' },
  { id: 's_3', nama: 'HAVIZAH HAILINA LATIVAH', kelasReg: '1', kelasGsm: 'Nahawand 1', capaianTahfidz: 'annas - al-falaq', hafalan: 76, tajwid: 77, fashoha: 78, btq1: 85, btq2: null, btq3: 76, btq4: 79, btq5: null, aqidah: null, akhlak: 84, fiqih: 80, catatanCustom: '' },
  { id: 's_4', nama: 'IRMA ATUS SHOLIHAH', kelasReg: '1', kelasGsm: 'Nahawand 1', capaianTahfidz: 'annas - attakatsur', hafalan: 86, tajwid: 82, fashoha: 81, btq1: 86, btq2: null, btq3: 85, btq4: 85, btq5: null, aqidah: null, akhlak: 85, fiqih: 85, catatanCustom: '' },
  { id: 's_5', nama: 'KEVIN PRATAMA', kelasReg: '1', kelasGsm: 'Nahawand 1', capaianTahfidz: 'annas - al-humazah', hafalan: 85, tajwid: 82, fashoha: 81, btq1: 86, btq2: null, btq3: 85, btq4: 85, btq5: null, aqidah: null, akhlak: 85, fiqih: 85, catatanCustom: '' },
  { id: 's_6', nama: 'MUHAMMAD ADWIN RAMDANI', kelasReg: '1', kelasGsm: 'Nahawand 1', capaianTahfidz: 'annas', hafalan: 75, tajwid: 76, fashoha: 76, btq1: 77, btq2: null, btq3: 77, btq4: 78, btq5: null, aqidah: null, akhlak: 84, fiqih: 78, catatanCustom: '' },
  { id: 's_7', nama: 'MUHAMMAD FARIL ALFARIZI', kelasReg: '1', kelasGsm: 'Nahawand 1', capaianTahfidz: 'annas - al-falaq', hafalan: 76, tajwid: 76, fashoha: 76, btq1: 80, btq2: null, btq3: 77, btq4: 79, btq5: null, aqidah: null, akhlak: 83, fiqih: 79, catatanCustom: '' },
  { id: 's_8', nama: 'NADHIFA KAYLA SALSABILA', kelasReg: '1', kelasGsm: 'Nahawand 1', capaianTahfidz: 'an-nass- alashr', hafalan: 83, tajwid: 79, fashoha: 80, btq1: 85, btq2: null, btq3: 82, btq4: 85, btq5: null, aqidah: null, akhlak: 85, fiqih: 85, catatanCustom: '' },
  { id: 's_9', nama: 'NAVISAH DLIYATUL KAROMAH', kelasReg: '1', kelasGsm: 'Nahawand 1', capaianTahfidz: 'an-nass-alfiil', hafalan: 84, tajwid: 79, fashoha: 80, btq1: 86, btq2: null, btq3: 82, btq4: 85, btq5: null, aqidah: null, akhlak: 85, fiqih: 85, catatanCustom: '' },
  { id: 's_10', nama: 'PRETY ISABELLA ZINTA', kelasReg: '1', kelasGsm: 'Nahawand 1', capaianTahfidz: 'annas - al-fiil', hafalan: 84, tajwid: 79, fashoha: 79, btq1: 85, btq2: null, btq3: 82, btq4: 85, btq5: null, aqidah: null, akhlak: 85, fiqih: 85, catatanCustom: '' }
];

/**
 * AuthAdapter — Manajemen login & sesi lokal.
 * Saat upgrade ke Supabase Auth, cukup ganti metode di objek ini.
 */
export const AuthAdapter = {
  CRED_KEY: 'rapor_gsm_auth_cred_v1',
  SESSION_KEY: 'rapor_gsm_auth_session_v1',

  getCredentials() {
    try {
      const raw = localStorage.getItem(this.CRED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.username && parsed.password) return parsed;
      }
    } catch (e) {
      // Abaikan error parse dan kembali ke kredensial default
    }
    return { username: 'admin', password: 'gsm2026' };
  },

  setCredentials(username, password) {
    try {
      localStorage.setItem(this.CRED_KEY, JSON.stringify({ username, password }));
    } catch (e) {
      console.error('AuthAdapter.setCredentials error:', e);
    }
  },

  isLoggedIn() {
    try {
      return localStorage.getItem(this.SESSION_KEY) === '1' || sessionStorage.getItem(this.SESSION_KEY) === '1';
    } catch (e) {
      return false;
    }
  },

  login(username, password, remember = true) {
    const cred = this.getCredentials();
    if (username.trim() === cred.username && password === cred.password) {
      try {
        if (remember) {
          localStorage.setItem(this.SESSION_KEY, '1');
          sessionStorage.removeItem(this.SESSION_KEY);
        } else {
          sessionStorage.setItem(this.SESSION_KEY, '1');
          localStorage.removeItem(this.SESSION_KEY);
        }
      } catch (e) {
        console.error('AuthAdapter.login error:', e);
      }
      return true;
    }
    return false;
  },

  logout() {
    try {
      localStorage.removeItem(this.SESSION_KEY);
      sessionStorage.removeItem(this.SESSION_KEY);
    } catch (e) {
      console.error('AuthAdapter.logout error:', e);
    }
  }
};

/**
 * KalkulatorModule — Pembulatan penuh tanpa desimal & Terbilang Title Case.
 */
export const KalkulatorModule = {
  isValidScore(v) {
    return v !== null && v !== undefined && String(v).trim() !== '' && String(v).trim() !== '-' && !isNaN(Number(v));
  },

  toNum(v) {
    if (!this.isValidScore(v)) return null;
    const n = Math.round(Number(v));
    return Math.max(0, Math.min(100, n));
  },

  terbilang(nilai) {
    const n = Math.round(Number(nilai));
    if (isNaN(n) || n < 0 || n > 100) return '-';
    const satuan = ['Nol', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    if (n < 12) return satuan[n];
    if (n < 20) return `${satuan[n - 10]} Belas`;
    if (n < 100) {
      const puluh = Math.floor(n / 10);
      const sisa = n % 10;
      return sisa === 0 ? `${satuan[puluh]} Puluh` : `${satuan[puluh]} Puluh ${satuan[sisa]}`;
    }
    return 'Seratus';
  },

  avg(values) {
    const valid = values.filter(v => this.isValidScore(v)).map(Number);
    if (!valid.length) return null;
    return valid.reduce((a, b) => a + b, 0) / valid.length;
  },

  hitung(student, kkm = 76) {
    const rawTahfidz = this.avg([student.hafalan, student.tajwid, student.fashoha]);
    const rawBtq = this.avg([student.btq1, student.btq2, student.btq3, student.btq4, student.btq5]);
    const rawDin = this.avg([student.aqidah, student.akhlak, student.fiqih]);
    const rawAkhir = this.avg([rawTahfidz, rawBtq, rawDin]);

    // Semua rata-rata dibulatkan langsung tanpa angka di belakang koma
    const rataTahfidz = rawTahfidz !== null ? Math.round(rawTahfidz) : null;
    const rataBtq = rawBtq !== null ? Math.round(rawBtq) : null;
    const rataDin = rawDin !== null ? Math.round(rawDin) : null;
    const rataAkhir = rawAkhir !== null ? Math.round(rawAkhir) : null;

    let predikat = '-';
    let catatanAuto = 'Belum ada nilai yang diinput.';
    if (rataAkhir !== null) {
      if (rataAkhir >= 90) {
        predikat = 'A';
        catatanAuto = 'Teruslah tingkatkan motivasi belajar mengajimu agar kamu bisa menjadi santri yang berprestasi serta membanggakan kedua orang tuamu.';
      } else if (rataAkhir >= 80) {
        predikat = 'B';
        catatanAuto = 'Belajar merupakan kunci keberhasilan, oleh sebab itu tingkatkan motivasi belajar mengajimu agar menjadi pribadi yang lebih baik.';
      } else if (rataAkhir >= 75) {
        predikat = 'C';
        catatanAuto = 'Perlu usaha keras, jadi maksimalkan belajar mengajinya, lebih giat berdoa dan beribadah.';
      } else {
        predikat = 'D';
        catatanAuto = 'Perlu bimbingan intensif dan pendampingan belajar mengaji secara rutin di rumah.';
      }
    }

    const belowKkmCount = SCORE_KEYS.filter(k => this.isValidScore(student[k]) && Number(student[k]) < kkm).length;
    const customNote = (student.catatanCustom || '').trim();

    return {
      rataTahfidz,
      rataBtq,
      rataDin,
      rataAkhir,
      terbilangAkhir: rataAkhir !== null ? this.terbilang(rataAkhir) : '-',
      predikat,
      catatanAuto,
      catatanFinal: customNote || catatanAuto,
      belowKkmCount
    };
  }
};
