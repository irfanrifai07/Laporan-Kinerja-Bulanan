/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import writeXlsxFile, { type Row, type SheetData } from 'write-excel-file/browser';
import { RawDataRow, MONTHS, KECAMATAN_LIST } from '../types';
import { getOfficialPpm, PpmTargetMap } from '../data/ppmData';
import { getPreviousMonth } from './dataManager';

interface ExportTableOptions {
  data: RawDataRow[];
  selectedMonth: string;
  activeCategory: string;
  tableMode?: 'month' | 'year';
  currentPpmTargets?: PpmTargetMap;
  currentYear?: string;
}

function toCells(rows: (string | number)[][], headerRowIdx: number, totalRowIdx: number): SheetData {
  return rows.map((row, rowIdx): Row => {
    const isTitle = rowIdx === 0;
    const isHeader = rowIdx === headerRowIdx;
    const isTotal = rowIdx === totalRowIdx;
    return row.map((val) => {
      if (typeof val === 'number') {
        return {
          type: Number,
          value: val,
          fontWeight: isHeader || isTotal ? 'bold' : undefined,
        };
      }
      return {
        type: String,
        value: String(val ?? ''),
        fontWeight: isTitle || isHeader || isTotal ? 'bold' : undefined,
      };
    });
  });
}

/**
 * Downloads purely the data table as a native Excel file (.xlsx)
 */
export async function exportTableToExcel({
  data,
  selectedMonth,
  activeCategory,
  tableMode = 'month',
  currentPpmTargets,
  currentYear = '2026',
}: ExportTableOptions): Promise<void> {
  const matchCat = activeCategory.toUpperCase().trim();
  const activeYear = (currentYear || data?.[0]?.[9] || '2026').toString().trim();

  // 1. Data Per Bulan (Single Month)
  const singleMonthRows = data.filter(row => {
    if (!Array.isArray(row)) return false;
    const rowCategory = row[7]?.toString().toUpperCase().trim();
    const categoryMatch = matchCat === 'SEMUA METODE'
      ? rowCategory === 'SEMUA METODE'
      : rowCategory === matchCat;
    const rowMonth = row[8]?.toString().trim();
    return categoryMatch && rowMonth === selectedMonth;
  });

  const monthSheetRows: (string | number)[][] = [
    ['TABEL CAPAIAN PELAYANAN KB - KABUPATEN BOJONEGORO'],
    [`Periode Bulan: ${selectedMonth} ${activeYear} | Metode: ${activeCategory}`],
    [`Tanggal Unduh: ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`],
    [], // Blank line
    [
      'No',
      'Kecamatan',
      'Metode Kontrasepsi',
      'Bulan',
      'Target PPM',
      'Capaian Bulan Lalu',
      'Capaian Bulan Ini',
      'Total Capaian',
      'Prosentase (%)',
      'Sisa Target'
    ]
  ];

  let sumPpm = 0;
  let sumBlnLalu = 0;
  let sumBlnIni = 0;
  let sumJumlah = 0;

  const prevMonthName = getPreviousMonth(selectedMonth);

  // Process 28 kecamatan
  KECAMATAN_LIST.forEach((kec, idx) => {
    const cleanKec = kec.toUpperCase().trim();
    const row = singleMonthRows.find(r =>
      r[0]?.toString().toUpperCase().trim() === cleanKec
    );

    let blnLalu = row ? (parseFloat(String(row[2])) || 0) : 0;
    if (prevMonthName) {
      const prevRow = data.find(r => {
        if (!Array.isArray(r)) return false;
        const rowCategory = r[7]?.toString().toUpperCase().trim();
        const categoryMatch = matchCat === 'SEMUA METODE'
          ? rowCategory === 'SEMUA METODE'
          : rowCategory === matchCat;
        return (
          r[0]?.toString().toUpperCase().trim() === cleanKec &&
          categoryMatch &&
          r[8]?.toString().trim() === prevMonthName
        );
      });
      if (prevRow) {
        const prevLalu = parseFloat(String(prevRow[2])) || 0;
        const prevIni = parseFloat(String(prevRow[3])) || 0;
        const prevJumlah = parseFloat(String(prevRow[4]));
        blnLalu = !isNaN(prevJumlah) ? prevJumlah : (prevLalu + prevIni);
      }
    }

    const officialPpm = getOfficialPpm(kec, activeCategory, currentPpmTargets);
    const ppm = officialPpm > 0 ? officialPpm : (row ? (parseFloat(String(row[1])) || 0) : 0);
    const blnIni = row ? (parseFloat(String(row[3])) || 0) : 0;
    const jumlah = blnLalu + blnIni;
    const sisa = ppm - jumlah;
    const percentage = ppm > 0 ? (jumlah / ppm) * 100 : 0;

    sumPpm += ppm;
    sumBlnLalu += blnLalu;
    sumBlnIni += blnIni;
    sumJumlah += jumlah;

    monthSheetRows.push([
      idx + 1,
      kec,
      activeCategory,
      selectedMonth,
      ppm,
      blnLalu,
      blnIni,
      jumlah,
      Number(percentage.toFixed(2)),
      sisa
    ]);
  });

  // Total Kabupaten Row - Target PPM selalu mengacu ke data PPM resmi
  const officialKabPpm = getOfficialPpm('JUMLAH', activeCategory, currentPpmTargets);
  const totalPpm = officialKabPpm > 0 ? officialKabPpm : sumPpm;
  const totalPercentage = totalPpm > 0 ? (sumJumlah / totalPpm) * 100 : 0;
  const totalSisa = totalPpm - sumJumlah;

  monthSheetRows.push([
    '-',
    'JUMLAH KABUPATEN BOJONEGORO',
    activeCategory,
    selectedMonth,
    totalPpm,
    sumBlnLalu,
    sumBlnIni,
    sumJumlah,
    Number(totalPercentage.toFixed(2)),
    totalSisa
  ]);

  // 2. Data Rekap 12 Bulan (Januari - Desember)
  const yearlySheetRows: (string | number)[][] = [
    ['REKAPITULASI CAPAIAN 12 BULAN (JANUARI S/D DESEMBER) - KABUPATEN BOJONEGORO'],
    [`Metode Kontrasepsi: ${activeCategory}`],
    [`Tahun Laporan: ${activeYear}`],
    [],
    [
      'No',
      'Kecamatan',
      'Metode',
      'Target PPM',
      ...MONTHS,
      'Total Capaian (Jan-Des)',
      'Prosentase (%)',
      'Sisa Target'
    ]
  ];

  let ySumPpm = 0;
  const yMonthlySums: { [m: string]: number } = {};
  MONTHS.forEach(m => { yMonthlySums[m] = 0; });
  let ySumTotalCapaian = 0;

  KECAMATAN_LIST.forEach((kec, idx) => {
    const officialPpm = getOfficialPpm(kec, activeCategory, currentPpmTargets);
    const sampleRow = data.find(r =>
      r[0]?.toString().toUpperCase().trim() === kec.toUpperCase().trim() &&
      (matchCat === 'SEMUA METODE'
        ? r[7]?.toString().toUpperCase().trim() === 'SEMUA METODE'
        : r[7]?.toString().toUpperCase().trim() === matchCat)
    );
    const ppm = officialPpm > 0 ? officialPpm : (sampleRow ? (parseFloat(String(sampleRow[1])) || 0) : 0);
    ySumPpm += ppm;

    const monthlyVals = MONTHS.map(m => {
      const row = data.find(r =>
        r[0]?.toString().toUpperCase().trim() === kec.toUpperCase().trim() &&
        (matchCat === 'SEMUA METODE'
          ? r[7]?.toString().toUpperCase().trim() === 'SEMUA METODE'
          : r[7]?.toString().toUpperCase().trim() === matchCat) &&
        r[8]?.toString().trim() === m
      );
      const val = row ? (parseFloat(String(row[3])) || 0) : 0;
      yMonthlySums[m] += val;
      return val;
    });

    const totalCapaian = monthlyVals.reduce((acc, v) => acc + v, 0);
    ySumTotalCapaian += totalCapaian;
    const percentage = ppm > 0 ? (totalCapaian / ppm) * 100 : 0;
    const sisa = ppm - totalCapaian;

    yearlySheetRows.push([
      idx + 1,
      kec,
      activeCategory,
      ppm,
      ...monthlyVals,
      totalCapaian,
      Number(percentage.toFixed(2)),
      sisa
    ]);
  });

  const yOfficialKabPpm = getOfficialPpm('JUMLAH', activeCategory, currentPpmTargets);
  const yFinalTotalPpm = yOfficialKabPpm > 0 ? yOfficialKabPpm : ySumPpm;
  const yTotalPercentage = yFinalTotalPpm > 0 ? (ySumTotalCapaian / yFinalTotalPpm) * 100 : 0;
  const yTotalSisa = yFinalTotalPpm - ySumTotalCapaian;

  yearlySheetRows.push([
    '-',
    'JUMLAH KABUPATEN BOJONEGORO',
    activeCategory,
    yFinalTotalPpm,
    ...MONTHS.map(m => yMonthlySums[m]),
    ySumTotalCapaian,
    Number(yTotalPercentage.toFixed(2)),
    yTotalSisa
  ]);

  const cleanCategory = activeCategory.replace(/\s+/g, '_');
  const fileName = tableMode === 'year'
    ? `Tabel_KB_12_Bulan_${cleanCategory}_${activeYear}.xlsx`
    : `Tabel_KB_${cleanCategory}_${selectedMonth}_${activeYear}.xlsx`;

  await writeXlsxFile([
    {
      sheet: `Tabel ${selectedMonth.slice(0, 15)}`,
      data: toCells(monthSheetRows, 4, monthSheetRows.length - 1),
      columns: [
        { width: 6 },
        { width: 28 },
        { width: 20 },
        { width: 14 },
        { width: 14 },
        { width: 18 },
        { width: 18 },
        { width: 16 },
        { width: 16 },
        { width: 14 },
      ],
    },
    {
      sheet: 'Rekap 12 Bulan',
      data: toCells(yearlySheetRows, 4, yearlySheetRows.length - 1),
      columns: [
        { width: 6 },
        { width: 28 },
        { width: 18 },
        { width: 14 },
        ...MONTHS.map(() => ({ width: 10 })),
        { width: 22 },
        { width: 16 },
        { width: 14 },
      ],
    },
  ]).toFile(fileName);
}
