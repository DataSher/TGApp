import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system';
import { DCSReport } from './claudeService';

export async function generateExcel(report: DCSReport): Promise<string> {
  const wb = XLSX.utils.book_new();
  const summaryData = [
    ['DCS DATA REPORT'],
    [],
    ['Station', report.station],
    ['Unit', report.unit],
    ['Screen Type', report.screen_type],
    ['Screen Date/Time', report.screen_date || 'N/A'],
    ['Extracted At', new Date(report.timestamp).toLocaleString('en-IN')],
    ['Description', report.screen_description],
    [],
    ['Notes', report.raw_notes || 'None'],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary['!cols'] = [{ wch: 22 }, { wch: 50 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');
  const allRows: (string | null)[][] = [
    [report.station + ' - ' + report.unit + ' - ' + report.screen_type],
    ['Extracted: ' + new Date(report.timestamp).toLocaleString('en-IN')],
    [],
    ['Section', 'Parameter', 'Value', 'Unit', 'Alarm', 'Trip', 'Status'],
  ];
  report.parameters.forEach(p => {
    allRows.push([p.section||'', p.parameter||'', p.value||'', p.unit||'', p.alarm||'', p.trip||'', p.status||'']);
  });
  const wsAll = XLSX.utils.aoa_to_sheet(allRows);
  wsAll['!cols'] = [{ wch: 22 }, { wch: 32 }, { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, wsAll, 'All Parameters');
  const sections = [...new Set(report.parameters.map(p => p.section).filter(Boolean))];
  sections.forEach(section => {
    const sp = report.parameters.filter(p => p.section === section);
    const sr: (string | null)[][] = [
      [section],
      [report.station + ' - ' + report.unit],
      [],
      ['Parameter', 'Value', 'Unit', 'Alarm', 'Trip', 'Status'],
    ];
    sp.forEach(p => {
      sr.push([p.parameter||'', p.value||'', p.unit||'', p.alarm||'', p.trip||'', p.status||'']);
    });
    const sn = section.replace(/[\\/*?[\]:]/g, '').substring(0, 31);
    const ws = XLSX.utils.aoa_to_sheet(sr);
    ws['!cols'] = [{ wch: 32 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, ws, sn);
  });
  const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
  const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeStation = report.station.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  const safeUnit = report.unit.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  const fileName = 'DCS_' + safeStation + '_' + safeUnit + '_' + dateStr + '.xlsx';
  const fileUri = FileSystem.cacheDirectory + fileName;
  await FileSystem.writeAsStringAsync(fileUri, wbOut, { encoding: FileSystem.EncodingType.Base64 });
  return fileUri;
}
