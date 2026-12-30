/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  Table as TableIcon, Search, Calendar, Download, X, 
  Layers, RotateCcw, TrendingUp, FileSpreadsheet, EyeOff
} from 'lucide-react';
import { 
  RawDataRow, 
  MONTHS, 
  METHOD_KEYS, 
  METHOD_DETAILS, 
  KECAMATAN_LIST 
} from '../types';
import { exportTableToExcel } from '../utils/excelExport';
import { getOfficialPpm, PpmTargetMap } from '../data/ppmData';
import { getPreviousMonth } from '../utils/dataManager';

interface TableViewProps {
  data: RawDataRow[];
  activeCategory: string;
  setActiveCategory: (category: string) => void;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  onOpenEntrySidebar?: (kecamatan?: string) => void;
  currentPpmTargets?: PpmTargetMap;
  currentYear?: string;
  availableYears?: string[];
  onYearChange?: (year: string) => void;
  isMobile?: boolean;
  isMobileLandscape?: boolean;
  isTableHidden?: boolean;
  onShowTable?: () => void;
  onHideTable?: () => void;
}

interface YearlyRow {
  kecamatan: string;
  ppm: number;
  monthly: { [month: string]: number };
  totalCapaian: number;
  percentage: number;
  sisa: number;
  category: string;
  isJumlah: boolean;
}

const MONTH_ABBR: { [key: string]: string } = {
  'Januari': 'Jan',
  'Februari': 'Feb',
  'Maret': 'Mar',
  'April': 'Apr',
  'Mei': 'Mei',
  'Juni': 'Jun',
  'Juli': 'Jul',
  'Agustus': 'Ags',
  'September': 'Sep',
  'Oktober': 'Okt',
  'November': 'Nov',
  'Desember': 'Des'
};

export const TableView: React.FC<TableViewProps> = ({
  data,
  activeCategory,
  setActiveCategory,
  selectedMonth,
  setSelectedMonth,
  onOpenEntrySidebar,
  currentPpmTargets,
  currentYear = '2026',
  availableYears = ['2026', '2025'],
  onYearChange,
  isMobile = false,
  isMobileLandscape = false,
  isTableHidden = false,
  onShowTable,
  onHideTable,
}) => {
  // Mode tampilan: default 'month' sesuai tampilan tabel awal
  const [tableMode] = useState<'month' | 'year'>('month');

  // Hanya SATU filter pencarian tunggal sesuai permintaan pengguna
  const [searchQuery, setSearchQuery] = useState('');

  // 1. DATA REKAP 12 BULAN (Januari sampai dengan Desember)
  const yearlyDataList = useMemo<YearlyRow[]>(() => {
    if (!Array.isArray(data) || data.length === 0) return [];

    const matchCat = activeCategory.toUpperCase().trim();

    // Olah untuk setiap kecamatan di Bojonegoro
    const districtRows: YearlyRow[] = KECAMATAN_LIST.map(kec => {
      // Ambil PPM target resmi dari Data PPM
      const officialPpm = getOfficialPpm(kec, activeCategory, currentPpmTargets);
      const sampleRow = data.find(r => 
        r[0]?.toString().toUpperCase().trim() === kec.toUpperCase().trim() &&
        (matchCat === 'SEMUA METODE' 
          ? r[7]?.toString().toUpperCase().trim() === 'SEMUA METODE' 
          : r[7]?.toString().toUpperCase().trim() === matchCat)
      );
      const ppm = officialPpm > 0 ? officialPpm : (sampleRow ? (parseFloat(String(sampleRow[1])) || 0) : 0);

      // Ambil capaian per bulan untuk Januari s/d Desember
      const monthly: { [month: string]: number } = {};
      MONTHS.forEach(m => {
        const row = data.find(r => 
          r[0]?.toString().toUpperCase().trim() === kec.toUpperCase().trim() &&
          (matchCat === 'SEMUA METODE' 
            ? r[7]?.toString().toUpperCase().trim() === 'SEMUA METODE' 
            : r[7]?.toString().toUpperCase().trim() === matchCat) &&
          r[8]?.toString().trim() === m
        );
        const blnIni = row ? (parseFloat(String(row[3])) || 0) : 0;
        monthly[m] = blnIni;
      });

      const totalCapaian = MONTHS.reduce((s, m) => s + (monthly[m] || 0), 0);
      const percentage = ppm > 0 ? (totalCapaian / ppm) * 100 : 0;
      const sisa = ppm - totalCapaian;

      return {
        kecamatan: kec,
        ppm,
        monthly,
        totalCapaian,
        percentage,
        sisa,
        category: activeCategory,
        isJumlah: false
      };
    });

    // Hitung baris JUMLAH KABUPATEN - selalu mengacu pada Data PPM resmi
    const officialKabPpm = getOfficialPpm('JUMLAH', activeCategory, currentPpmTargets);
    const kabPpm = officialKabPpm > 0 ? officialKabPpm : districtRows.reduce((s, r) => s + r.ppm, 0);
    const kabMonthly: { [month: string]: number } = {};
    MONTHS.forEach(m => {
      kabMonthly[m] = districtRows.reduce((s, r) => s + (r.monthly[m] || 0), 0);
    });
    const kabTotalCapaian = MONTHS.reduce((s, m) => s + (kabMonthly[m] || 0), 0);
    const kabPercentage = kabPpm > 0 ? (kabTotalCapaian / kabPpm) * 100 : 0;
    const kabSisa = kabPpm - kabTotalCapaian;

    const totalRow: YearlyRow = {
      kecamatan: 'JUMLAH KABUPATEN',
      ppm: kabPpm,
      monthly: kabMonthly,
      totalCapaian: kabTotalCapaian,
      percentage: kabPercentage,
      sisa: kabSisa,
      category: activeCategory,
      isJumlah: true
    };

    return [...districtRows, totalRow];
  }, [data, activeCategory, currentPpmTargets]);

  // Saring data 12 bulan menggunakan SATU filter pencarian
  const displayedYearlyRows = useMemo(() => {
    if (!searchQuery.trim()) return yearlyDataList;
    const q = searchQuery.toLowerCase().trim();

    return yearlyDataList.filter(row => 
      row.kecamatan.toLowerCase().includes(q) || 
      row.category.toLowerCase().includes(q) ||
      row.isJumlah
    );
  }, [yearlyDataList, searchQuery]);

  // Ringkasan metrik untuk 12 Bulan (Januari s/d Desember)
  const yearlySummaryStats = useMemo(() => {
    const totalRow = yearlyDataList.find(d => d.isJumlah);
    if (!totalRow) return null;

    // Cari bulan dengan capaian tertinggi
    let peakMonth = 'Januari';
    let peakValue = 0;
    MONTHS.forEach(m => {
      const val = totalRow.monthly[m] || 0;
      if (val > peakValue) {
        peakValue = val;
        peakMonth = m;
      }
    });

    return {
      ppm: totalRow.ppm,
      totalCapaian: totalRow.totalCapaian,
      percentage: totalRow.percentage,
      sisa: totalRow.sisa,
      peakMonth,
      peakValue
    };
  }, [yearlyDataList]);

  const prevMonthName = useMemo(() => getPreviousMonth(selectedMonth), [selectedMonth]);

  // 2. DATA PER BULAN SPESIFIK (Single Month View)
  // Kolom Bulan Lalu otomatis diisi dari kolom Jumlah bulan sebelumnya (jika bukan Januari)
  const singleMonthDataList = useMemo(() => {
    if (!Array.isArray(data) || data.length === 0) return [];

    const targetCategory = activeCategory.toUpperCase().trim();
    const prevJumlahByKec = new Map<string, number>();

    if (prevMonthName) {
      data.forEach(row => {
        if (!Array.isArray(row)) return;
        const rowCategory = row[7]?.toString().toUpperCase().trim();
        const categoryMatch = targetCategory === 'SEMUA METODE'
          ? rowCategory === 'SEMUA METODE'
          : rowCategory === targetCategory;
        if (!categoryMatch) return;

        const rowMonth = row[8]?.toString().trim();
        if (rowMonth !== prevMonthName) return;

        const kecRaw = row[0]?.toString().toUpperCase().trim() || '';
        const isJumlah = kecRaw.includes('JUMLAH');
        const key = isJumlah ? 'JUMLAH' : kecRaw;

        const prevLalu = parseFloat(String(row[2])) || 0;
        const prevIni = parseFloat(String(row[3])) || 0;
        const prevJumlah = parseFloat(String(row[4]));
        prevJumlahByKec.set(key, !isNaN(prevJumlah) ? prevJumlah : (prevLalu + prevIni));
      });
    }

    return data
      .filter(row => {
        if (!Array.isArray(row)) return false;
        const rowCategory = row[7]?.toString().toUpperCase().trim();

        const categoryMatch = targetCategory === 'SEMUA METODE'
          ? rowCategory === 'SEMUA METODE'
          : rowCategory === targetCategory;

        const rowMonth = row[8]?.toString().trim();
        const monthMatch = rowMonth === selectedMonth;

        return categoryMatch && monthMatch;
      })
      .map(row => {
        const kecName = row[0]?.toString() || '';
        const cleanKec = kecName.toUpperCase().trim();
        const isJumlah = cleanKec.includes('JUMLAH');
        const officialTarget = isJumlah 
          ? getOfficialPpm('JUMLAH', activeCategory, currentPpmTargets)
          : getOfficialPpm(kecName, activeCategory, currentPpmTargets);
        const ppm = officialTarget > 0 ? officialTarget : (parseFloat(String(row[1])) || 0);

        const prevKey = isJumlah ? 'JUMLAH' : cleanKec;
        const blnLalu = prevMonthName && prevJumlahByKec.has(prevKey)
          ? (prevJumlahByKec.get(prevKey) ?? 0)
          : (parseFloat(String(row[2])) || 0);
        const blnIni = parseFloat(String(row[3])) || 0;
        const jumlah = blnLalu + blnIni;
        const sisa = ppm - jumlah;
        const percentage = ppm > 0 ? (jumlah / ppm) * 100 : 0;

        return {
          kecamatan: isJumlah ? 'JUMLAH KABUPATEN' : kecName,
          ppm,
          blnLalu,
          blnIni,
          jumlah,
          percentage,
          sisa,
          category: row[7]?.toString() || activeCategory,
          isJumlah
        };
      });
  }, [data, activeCategory, selectedMonth, prevMonthName, currentPpmTargets]);

  const displayedSingleMonthRows = useMemo(() => {
    if (!searchQuery.trim()) return singleMonthDataList;
    const q = searchQuery.toLowerCase().trim();

    return singleMonthDataList.filter(row => 
      row.kecamatan.toLowerCase().includes(q) || 
      row.category.toLowerCase().includes(q) ||
      row.isJumlah
    );
  }, [singleMonthDataList, searchQuery]);

  const singleMonthSummary = useMemo(() => {
    const totalRow = singleMonthDataList.find(d => d.isJumlah);
    const officialKabPpm = getOfficialPpm('JUMLAH', activeCategory, currentPpmTargets);
    const districtRows = singleMonthDataList.filter(d => !d.isJumlah);

    if (totalRow) {
      const ppm = officialKabPpm > 0 ? officialKabPpm : totalRow.ppm;
      const blnLalu = districtRows.length > 0
        ? districtRows.reduce((s, r) => s + r.blnLalu, 0)
        : totalRow.blnLalu;
      const blnIni = districtRows.length > 0
        ? districtRows.reduce((s, r) => s + r.blnIni, 0)
        : totalRow.blnIni;
      const jumlah = blnLalu + blnIni;
      const sisa = ppm - jumlah;
      const percentage = ppm > 0 ? (jumlah / ppm) * 100 : 0;
      return {
        ...totalRow,
        ppm,
        blnLalu,
        blnIni,
        jumlah,
        sisa,
        percentage
      };
    }

    const ppm = officialKabPpm > 0 ? officialKabPpm : districtRows.reduce((s, r) => s + r.ppm, 0);
    const blnLalu = districtRows.reduce((s, r) => s + r.blnLalu, 0);
    const blnIni = districtRows.reduce((s, r) => s + r.blnIni, 0);
    const jumlah = blnLalu + blnIni;
    const sisa = ppm - jumlah;
    const percentage = ppm > 0 ? (jumlah / ppm) * 100 : 0;

    return {
      kecamatan: 'JUMLAH KABUPATEN',
      ppm,
      blnLalu,
      blnIni,
      jumlah,
      percentage,
      sisa,
      category: activeCategory,
      isJumlah: true
    };
  }, [singleMonthDataList, activeCategory, currentPpmTargets]);

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('id-ID').format(Math.round(num));
  };

  // Export data tabel murni ke file Excel (.xlsx)
  const handleExportExcel = () => {
    void exportTableToExcel({
      data,
      selectedMonth,
      activeCategory,
      tableMode,
      currentPpmTargets,
      currentYear
    });
  };

  return (
    <div className={isMobileLandscape ? "space-y-2.5" : "space-y-4"}>
      {/* Kartu Tabel Utama */}
      <div className="bg-slate-800 border border-slate-700 rounded-2xl shadow-xl overflow-hidden">
        {/* Header Tabel dengan Kontrol Periode & Filter */}
        <div
          className={`bg-slate-850 border-b border-slate-700 flex flex-col md:flex-row md:items-center justify-between landscape-row ${
            isMobileLandscape ? "p-2.5 px-3 gap-2" : "p-4 sm:px-6 gap-4"
          }`}
        >
          <div className="flex items-center space-x-2.5">
            {!isMobileLandscape && (
              <div className="p-2.5 rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/30 shadow-inner">
                <TableIcon className="w-5 h-5" />
              </div>
            )}
            <div>
              <div className="flex items-center space-x-2 flex-wrap gap-1">
                <h2 className={`${isMobileLandscape ? "text-xs" : "text-sm sm:text-base"} font-black text-slate-100 uppercase tracking-tight`}>
                  Tabel Data Capaian Pelayanan KB
                </h2>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-400 border border-teal-500/30">
                  {activeCategory}
                </span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-300 border border-indigo-500/30">
                  Tahun {currentYear || '2026'}
                </span>
              </div>
              {!isMobileLandscape && (
                <p className="text-xs text-slate-400">
                  Kabupaten Bojonegoro &bull; Periode: <span className="text-teal-400 font-bold">{selectedMonth} {currentYear || '2026'}</span>
                </p>
              )}
            </div>
          </div>

          <div className={`flex items-center flex-wrap max-w-full ${isMobileLandscape ? "gap-1.5" : "gap-2"}`}>
            {/* Pilihan Metode Kontrasepsi */}
            <div className="flex items-center space-x-1.5 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 max-w-full min-w-0">
              <Layers className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span className="text-[10px] text-slate-500 font-bold uppercase mr-1 shrink-0">Metode:</span>
              <select
                value={activeCategory}
                onChange={(e) => setActiveCategory(e.target.value)}
                className="bg-transparent text-base sm:text-xs font-bold text-teal-400 focus:outline-none cursor-pointer max-w-[140px] sm:max-w-[200px] truncate"
              >
                <optgroup label="Kelompok" className="bg-slate-800 text-slate-300 font-bold">
                  <option value="Semua Metode">SEMUA METODE</option>
                  <option value="MKJP">MKJP</option>
                  <option value="NON MKJP">NON MKJP</option>
                </optgroup>
                <optgroup label="Alokon Individual" className="bg-slate-800 text-teal-300 font-bold">
                  {METHOD_KEYS.map(m => (
                    <option key={m} value={m}>{m} - {METHOD_DETAILS[m].fullName}</option>
                  ))}
                </optgroup>
              </select>
            </div>

            {/* Pilihan Bulan */}
            <div className="flex items-center space-x-1.5 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 shrink-0">
              <Calendar className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span className="text-[10px] text-slate-500 font-bold uppercase mr-1">Bulan:</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-base sm:text-xs font-bold text-teal-400 focus:outline-none cursor-pointer"
              >
                {MONTHS.map(m => (
                  <option key={m} value={m} className="bg-slate-800 text-slate-200">
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {/* Pilihan Tahun Pelaporan */}
            <div className="flex items-center space-x-1.5 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 shrink-0">
              <span className="text-[10px] text-slate-500 font-bold uppercase mr-1">Tahun:</span>
              <select
                value={currentYear}
                onChange={(e) => {
                  if (onYearChange) {
                    onYearChange(e.target.value);
                  }
                }}
                className="w-[64px] sm:w-[52px] bg-transparent text-base sm:text-xs font-black text-indigo-300 focus:outline-none cursor-pointer"
              >
                {availableYears.map(yr => (
                  <option key={yr} value={yr} className="bg-slate-800 text-slate-200 font-semibold">
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            {/* Tombol Download Excel Tabel */}
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-md shadow-emerald-950/40 transition-all cursor-pointer hover:shadow-emerald-600/30 active:scale-95"
              title={`Download data tabel (${activeCategory} - ${selectedMonth}) berupa file Excel (.xlsx)`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Download Excel</span>
              <Download className="w-3.5 h-3.5 opacity-90 ml-0.5" />
            </button>
          </div>
        </div>

        {isTableHidden ? (
          <div className="p-5 sm:p-6 bg-slate-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-200">
                  Tabel Capaian ({activeCategory})
                </h3>
                <span className="text-[10px] font-bold text-teal-400">
                  {selectedMonth} {currentYear || '2026'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                Tabel disembunyikan di tampilan mobile. Ketuk tombol untuk menampilkan tabel.
              </p>
            </div>
            {onShowTable && (
              <button
                type="button"
                onClick={onShowTable}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-xs shadow-lg shadow-teal-500/20 transition-all active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <TableIcon className="w-4 h-4" />
                <span>Tampilkan Tabel</span>
              </button>
            )}
          </div>
        ) : (
        <>
        {/* SATU FILTER PENCARIAN TUNGGAL */}
        <div
          className={`bg-slate-900/70 border-b border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between landscape-row ${
            isMobileLandscape ? "p-2 px-3 gap-2" : "p-4 sm:px-6 gap-3"
          }`}
        >
          <div className="relative flex-1 max-w-lg">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Cari data kecamatan atau metode kontrasepsi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-full bg-slate-800 border border-slate-700 focus:border-teal-500 rounded-xl pl-9 pr-9 text-base sm:text-xs font-medium text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-teal-500 transition-all shadow-inner ${
                isMobileLandscape ? "py-1.5" : "py-2.5"
              }`}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                title="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center text-xs text-slate-400 gap-2.5 shrink-0 flex-wrap">
            <span>
              Menampilkan: <strong className="text-teal-400 font-bold">{displayedSingleMonthRows.length} baris</strong>
            </span>
            {searchQuery && (
              <span className="text-[11px] bg-teal-500/10 text-teal-400 px-2 py-0.5 rounded border border-teal-500/20">
                Filter: &ldquo;{searchQuery}&rdquo;
              </span>
            )}
            {isMobile && onHideTable && (
              <button
                type="button"
                onClick={onHideTable}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-500/15 text-slate-300 hover:text-rose-300 border border-slate-700 hover:border-rose-500/30 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                title="Sembunyikan tabel"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Sembunyikan Tabel</span>
              </button>
            )}
          </div>
        </div>

        {/* Ringkasan Metrik Singkat */}
        {tableMode === 'year' && yearlySummaryStats ? (
          <div className="bg-slate-850 px-4 sm:px-6 py-3 border-b border-slate-700 grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            <div className="bg-slate-900/50 p-2 rounded-lg border border-slate-800">
              <span className="text-[9px] font-bold text-slate-500 uppercase block">Target PPM Tahunan</span>
              <span className="text-xs sm:text-sm font-black text-slate-200">{formatNumber(yearlySummaryStats.ppm)}</span>
            </div>
            <div className="bg-slate-900/50 p-2 rounded-lg border border-slate-800">
              <span className="text-[9px] font-bold text-teal-400 uppercase block">Total Capaian (Jan-Des)</span>
              <span className="text-xs sm:text-sm font-black text-teal-400">{formatNumber(yearlySummaryStats.totalCapaian)}</span>
            </div>
            <div className="bg-slate-900/50 p-2 rounded-lg border border-slate-800">
              <span className="text-[9px] font-bold text-slate-500 uppercase block">Prosentase Tahunan</span>
              <span className={`text-xs sm:text-sm font-black ${
                yearlySummaryStats.percentage >= 80 ? 'text-emerald-400' : yearlySummaryStats.percentage >= 50 ? 'text-amber-400' : 'text-rose-400'
              }`}>
                {yearlySummaryStats.percentage.toFixed(2)}%
              </span>
            </div>
            <div className="bg-slate-900/50 p-2 rounded-lg border border-slate-800">
              <span className="text-[9px] font-bold text-slate-500 uppercase block">Sisa Target</span>
              <span className={`text-xs sm:text-sm font-bold ${yearlySummaryStats.sisa <= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {formatNumber(yearlySummaryStats.sisa)}
              </span>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-slate-900/50 p-2 rounded-lg border border-slate-800 flex flex-col justify-center">
              <span className="text-[9px] font-bold text-sky-400 uppercase block flex items-center justify-center gap-1">
                <TrendingUp className="w-3 h-3" /> Bulan Tertinggi
              </span>
              <span className="text-xs sm:text-sm font-black text-slate-200">
                {yearlySummaryStats.peakMonth} ({formatNumber(yearlySummaryStats.peakValue)})
              </span>
            </div>
          </div>
        ) : (
          <div
            className={`bg-slate-850 border-b border-slate-700 grid grid-cols-2 sm:grid-cols-5 landscape-grid-5 text-center ${
              isMobileLandscape ? "px-3 py-1.5 gap-1.5" : "px-4 sm:px-6 py-3 gap-3"
            }`}
          >
            <div className={`bg-slate-900/50 rounded-lg border border-slate-800 ${isMobileLandscape ? "p-1.5" : "p-2"}`}>
              <span className="text-[9px] font-bold text-slate-500 uppercase block">Total PPM Target</span>
              <span className="text-xs sm:text-sm font-black text-slate-200 tabular-nums">{formatNumber(singleMonthSummary.ppm)}</span>
            </div>
            <div className={`bg-slate-900/50 rounded-lg border border-slate-800 ${isMobileLandscape ? "p-1.5" : "p-2"}`}>
              <span className="text-[9px] font-bold text-slate-500 uppercase block">Bulan Lalu</span>
              <span className="text-xs sm:text-sm font-bold text-slate-300 tabular-nums">{formatNumber(singleMonthSummary.blnLalu)}</span>
            </div>
            <div className={`bg-slate-900/50 rounded-lg border border-slate-800 ${isMobileLandscape ? "p-1.5" : "p-2"}`}>
              <span className="text-[9px] font-bold text-slate-500 uppercase block">Bulan Ini</span>
              <span className="text-xs sm:text-sm font-bold text-sky-400 tabular-nums">{formatNumber(singleMonthSummary.blnIni)}</span>
            </div>
            <div className={`bg-slate-900/50 rounded-lg border border-slate-800 ${isMobileLandscape ? "p-1.5" : "p-2"}`}>
              <span className="text-[9px] font-bold text-teal-400 uppercase block">Total Capaian</span>
              <span className="text-xs sm:text-sm font-black text-teal-400 tabular-nums">{formatNumber(singleMonthSummary.jumlah)}</span>
            </div>
            <div className={`col-span-2 sm:col-span-1 landscape-span-1 bg-slate-900/50 rounded-lg border border-slate-800 flex flex-col justify-center ${isMobileLandscape ? "p-1.5" : "p-2"}`}>
              <span className="text-[9px] font-bold text-slate-400 uppercase block">Prosentase</span>
              <span className={`text-xs sm:text-sm font-black tabular-nums ${
                singleMonthSummary.percentage >= 80 ? 'text-emerald-400' : singleMonthSummary.percentage >= 50 ? 'text-amber-400' : 'text-rose-400'
              }`}>
                {singleMonthSummary.percentage.toFixed(2)}%
              </span>
            </div>
          </div>
        )}

        {/* TABEL 12 BULAN (JANUARI S/D DESEMBER) */}
        {tableMode === 'year' ? (
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-[1280px]">
              <thead>
                <tr className="bg-slate-900/90 text-[10px] font-black text-slate-400 uppercase border-b border-slate-700 tracking-wider">
                  <th className="px-3 py-3.5 text-center w-12 sticky left-0 bg-slate-900 z-10">No</th>
                  <th className="px-4 py-3.5 sticky left-12 bg-slate-900 z-10 min-w-[160px]">Kecamatan</th>
                  <th className="px-3 py-3.5 text-center min-w-[90px] text-slate-300">PPM Target</th>
                  {MONTHS.map(m => (
                    <th key={m} className="px-2.5 py-3.5 text-center min-w-[65px]" title={m}>
                      {MONTH_ABBR[m] || m.slice(0, 3)}
                    </th>
                  ))}
                  <th className="px-3 py-3.5 text-center min-w-[100px] text-teal-400">Total Capaian</th>
                  <th className="px-3 py-3.5 w-[140px]">Prosentase</th>
                  <th className="px-3 py-3.5 text-center min-w-[90px]">Sisa Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/50">
                {displayedYearlyRows.map((row, idx) => {
                  const isTotalRow = row.isJumlah;

                  return (
                    <tr 
                      key={row.kecamatan || idx} 
                      className={`transition-colors ${
                        isTotalRow 
                          ? 'bg-teal-500/10 font-bold border-t-2 border-teal-500/40 hover:bg-teal-500/15' 
                          : 'hover:bg-slate-750/50'
                      }`}
                    >
                      {/* No */}
                      <td className={`px-3 py-3 text-center text-xs font-medium sticky left-0 z-10 ${
                        isTotalRow ? 'bg-slate-850 font-bold text-teal-400' : 'bg-slate-800 text-slate-500'
                      }`}>
                        {isTotalRow ? '-' : idx + 1}
                      </td>

                      {/* Kecamatan */}
                      <td className={`px-4 py-3 text-xs font-bold sticky left-12 z-10 ${
                        isTotalRow ? 'bg-slate-850 text-teal-300 uppercase' : 'bg-slate-800 text-slate-200'
                      }`}>
                        {row.kecamatan}
                      </td>

                      {/* PPM */}
                      <td className="px-3 py-3 text-center text-xs font-semibold text-slate-300">
                        {formatNumber(row.ppm)}
                      </td>

                      {/* 12 Kolom Bulan: Januari s/d Desember */}
                      {MONTHS.map(m => {
                        const val = row.monthly[m] || 0;
                        return (
                          <td 
                            key={m} 
                            className={`px-2.5 py-3 text-center text-xs ${
                              val > 0 
                                ? 'text-sky-300 font-semibold' 
                                : 'text-slate-600 font-normal'
                            }`}
                          >
                            {formatNumber(val)}
                          </td>
                        );
                      })}

                      {/* Total Capaian Kumulatif */}
                      <td className="px-3 py-3 text-center text-xs font-black text-teal-400">
                        {formatNumber(row.totalCapaian)}
                      </td>

                      {/* Prosentase Capaian */}
                      <td className="px-3 py-3">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between text-[10px] font-black text-slate-300">
                            <span>{row.percentage.toFixed(2)}%</span>
                            {row.percentage >= 100 && (
                              <span className="text-[9px] text-emerald-400 font-bold">LUNAS</span>
                            )}
                          </div>
                          <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full transition-all duration-500 ${
                                row.percentage >= 80 
                                  ? 'bg-emerald-500' 
                                  : row.percentage >= 50 
                                  ? 'bg-amber-500' 
                                  : 'bg-rose-500'
                              }`}
                              style={{ width: `${Math.min(row.percentage, 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Sisa Target */}
                      <td className={`px-3 py-3 text-center text-xs font-bold ${
                        row.sisa <= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}>
                        {formatNumber(row.sisa)}
                      </td>
                    </tr>
                  );
                })}

                {displayedYearlyRows.length === 0 && (
                  <tr>
                    <td colSpan={18} className="px-6 py-16 text-center">
                      <div className="flex flex-col items-center justify-center text-slate-400 space-y-2">
                        <Search className="w-8 h-8 text-slate-600 mb-1" />
                        <p className="text-sm font-bold text-slate-300">Data Tidak Ditemukan</p>
                        <p className="text-xs text-slate-500">
                          Tidak ada data kecamatan yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
                        </p>
                        {searchQuery && (
                          <button
                            onClick={() => setSearchQuery('')}
                            className="mt-2 text-xs text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Hapus filter pencarian
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* TABEL PER BULAN (Detail Bulan Lalu & Bulan Ini) */
          isMobile && !isMobileLandscape ? (
            <div className="divide-y divide-slate-700/60">
              {displayedSingleMonthRows.map((row, idx) => {
                const isTotalRow = row.isJumlah;
                return (
                  <div
                    key={row.kecamatan || idx}
                    className={`p-3 space-y-2 ${
                      isTotalRow ? "bg-teal-500/10 border-t-2 border-teal-500/40" : "bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 shrink-0 ${
                          isTotalRow ? "text-teal-300" : "text-slate-400"
                        }`}>
                          {isTotalRow ? "TOTAL" : `#${idx + 1}`}
                        </span>
                        <span className={`text-xs font-bold truncate ${
                          isTotalRow ? "text-teal-300 uppercase" : "text-slate-100"
                        }`}>
                          {row.kecamatan}
                        </span>
                      </div>
                      <span className={`text-xs font-black tabular-nums shrink-0 ${
                        row.percentage >= 80 ? "text-emerald-400" : row.percentage >= 50 ? "text-amber-400" : "text-rose-400"
                      }`}>
                        {row.percentage.toFixed(2)}%
                      </span>
                    </div>

                    <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          row.percentage >= 80 ? "bg-emerald-500" : row.percentage >= 50 ? "bg-amber-500" : "bg-rose-500"
                        }`}
                        style={{ width: `${Math.min(row.percentage, 100)}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-5 gap-1 text-center pt-1">
                      <div className="bg-slate-900/60 rounded-lg py-1 px-0.5">
                        <span className="text-[8px] text-slate-400 uppercase block">PPM</span>
                        <span className="text-[10px] font-bold text-slate-200 tabular-nums">{formatNumber(row.ppm)}</span>
                      </div>
                      <div className="bg-slate-900/60 rounded-lg py-1 px-0.5">
                        <span className="text-[8px] text-slate-400 uppercase block">Lalu</span>
                        <span className="text-[10px] font-semibold text-slate-300 tabular-nums">{formatNumber(row.blnLalu)}</span>
                      </div>
                      <div className="bg-slate-900/60 rounded-lg py-1 px-0.5">
                        <span className="text-[8px] text-sky-400 uppercase block">Ini</span>
                        <span className="text-[10px] font-bold text-sky-400 tabular-nums">{formatNumber(row.blnIni)}</span>
                      </div>
                      <div className="bg-slate-900/60 rounded-lg py-1 px-0.5">
                        <span className="text-[8px] text-teal-400 uppercase block">Jml</span>
                        <span className="text-[10px] font-black text-teal-400 tabular-nums">{formatNumber(row.jumlah)}</span>
                      </div>
                      <div className="bg-slate-900/60 rounded-lg py-1 px-0.5">
                        <span className="text-[8px] text-slate-400 uppercase block">Sisa</span>
                        <span className={`text-[10px] font-bold tabular-nums ${
                          row.sisa <= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}>
                          {formatNumber(row.sisa)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {displayedSingleMonthRows.length === 0 && (
                <div className="px-6 py-12 text-center text-slate-400 space-y-2">
                  <Search className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-300">Data Tidak Ditemukan</p>
                  <p className="text-xs text-slate-500">
                    Tidak ada data yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
                  </p>
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="mt-2 text-xs text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Hapus filter pencarian
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
          <div className={isMobile ? "w-full overflow-hidden" : "overflow-x-auto custom-scrollbar"}>
            <table className={`w-full text-left border-collapse ${isMobile ? "table-fixed" : "min-w-[850px]"}`}>
              <thead>
                <tr className={`bg-slate-900/95 font-black text-slate-400 uppercase border-b border-slate-700 ${isMobile ? "text-[9px]" : "text-[10px]"}`}>
                  <th className={isMobile ? "px-0.5 py-2 text-center w-[6%]" : "px-4 py-3.5 text-center w-10 sticky left-0 bg-slate-900 z-10"}>No</th>
                  <th className={isMobile ? "px-1 py-2 w-[25%] truncate" : "px-4 py-3.5 min-w-[150px] sticky left-10 bg-slate-900 z-10"}>Kecamatan</th>
                  <th className={isMobile ? "px-0.5 py-2 text-center w-[11%]" : "px-4 py-3.5 text-center"}>{isMobile ? "PPM" : "PPM Target"}</th>
                  <th className={isMobile ? "px-0.5 py-2 text-center w-[10%]" : "px-4 py-3.5 text-center"}>{isMobile ? "Lalu" : "Bln Lalu"}</th>
                  <th className={isMobile ? "px-0.5 py-2 text-center w-[10%]" : "px-4 py-3.5 text-center"}>{isMobile ? "Ini" : "Bln Ini"}</th>
                  <th className={isMobile ? "px-0.5 py-2 text-center w-[11%]" : "px-4 py-3.5 text-center"}>{isMobile ? "Jml" : "Jumlah Capaian"}</th>
                  <th className={isMobile ? "px-1 py-2 w-[16%]" : "px-4 py-3.5 w-[150px]"}>{isMobile ? "%" : "Prosentase"}</th>
                  <th className={isMobile ? "px-0.5 py-2 text-center w-[11%]" : "px-4 py-3.5 text-center"}>{isMobile ? "Sisa" : "Sisa Target"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/50">
                {displayedSingleMonthRows.map((row, idx) => {
                  const isTotalRow = row.isJumlah;
                  const cellPad = isMobile ? "px-0.5 py-1.5" : "px-4 py-3";
                  const numClass = isMobile ? "text-[9.5px]" : "text-xs";

                  return (
                    <tr 
                      key={row.kecamatan || idx} 
                      className={`transition-colors ${
                        isTotalRow 
                          ? 'bg-teal-500/10 font-bold border-t-2 border-slate-600 hover:bg-teal-500/15' 
                          : 'hover:bg-slate-750/50'
                      }`}
                    >
                      <td className={`${cellPad} text-center ${numClass} font-medium ${
                        isMobile ? "" : "sticky left-0 z-10"
                      } ${
                        isTotalRow ? 'bg-slate-850 text-teal-400 font-bold' : 'bg-slate-800 text-slate-500'
                      }`}>
                        {isTotalRow ? '-' : idx + 1}
                      </td>

                      <td className={`${isMobile ? "px-1 py-1.5 text-[9.5px] truncate" : "px-4 py-3 text-xs sticky left-10 z-10"} font-bold ${
                        isTotalRow ? 'bg-slate-850 text-teal-300 uppercase' : 'bg-slate-800 text-slate-200'
                      }`} title={row.kecamatan}>
                        {isMobile && isTotalRow ? 'JUMLAH KAB.' : row.kecamatan}
                      </td>

                      <td className={`${cellPad} text-center ${numClass} font-semibold text-slate-300 tabular-nums`}>
                        {formatNumber(row.ppm)}
                      </td>

                      <td className={`${cellPad} text-center ${numClass} text-slate-400 tabular-nums`}>
                        {formatNumber(row.blnLalu)}
                      </td>

                      <td className={`${cellPad} text-center ${numClass} font-semibold text-sky-400 tabular-nums`}>
                        {formatNumber(row.blnIni)}
                      </td>

                      <td className={`${cellPad} text-center ${numClass} font-black text-teal-400 tabular-nums`}>
                        {formatNumber(row.jumlah)}
                      </td>

                      <td className={isMobile ? "px-1 py-1.5" : cellPad}>
                        <div className="flex flex-col gap-0.5">
                          <div className={`flex items-center justify-between font-black text-slate-300 tabular-nums ${isMobile ? "text-[9px]" : "text-[10px]"}`}>
                            <span>{row.percentage.toFixed(isMobile ? 1 : 2)}%</span>
                            {!isMobile && row.percentage >= 100 && (
                              <span className="text-[9px] text-emerald-400 font-bold">LUNAS</span>
                            )}
                          </div>
                          <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full transition-all duration-500 ${
                                row.percentage >= 80 
                                  ? 'bg-emerald-500' 
                                  : row.percentage >= 50 
                                  ? 'bg-amber-500' 
                                  : 'bg-rose-500'
                              }`}
                              style={{ width: `${Math.min(row.percentage, 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className={`${cellPad} text-center ${numClass} font-bold tabular-nums ${
                        row.sisa <= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}>
                        {formatNumber(row.sisa)}
                      </td>
                    </tr>
                  );
                })}

                {displayedSingleMonthRows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center">
                      <div className="flex flex-col items-center justify-center text-slate-400 space-y-2">
                        <Search className="w-8 h-8 text-slate-600 mb-1" />
                        <p className="text-sm font-bold text-slate-300">Data Tidak Ditemukan</p>
                        <p className="text-xs text-slate-500">
                          Tidak ada data yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
                        </p>
                        {searchQuery && (
                          <button
                            onClick={() => setSearchQuery('')}
                            className="mt-2 text-xs text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Hapus filter pencarian
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          )
        )}
        </>
        )}
      </div>
    </div>
  );
};
