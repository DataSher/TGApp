import { Linking } from 'react-native';
import { DCSReport } from './claudeService';
import APP_CONFIG from '../config/appConfig';

export async function sendReportEmail(excelFileUri: string, report: DCSReport): Promise<void> {
  const alarmParams = report.parameters.filter(p => p.status === 'alarm' || p.status === 'trip');
  const subject = encodeURIComponent(
    APP_CONFIG.EMAIL_SUBJECT_PREFIX + ' | ' + report.station + ' - ' + report.unit + ' | ' + report.screen_type
  );
  const bodyLines = [
    'Station  : ' + report.station,
    'Unit     : ' + report.unit,
    'Screen   : ' + report.screen_type,
    'Date     : ' + (report.screen_date || 'N/A'),
    'Sent At  : ' + new Date(report.timestamp).toLocaleString('en-IN'),
    '',
    report.screen_description,
    '',
    'Total Parameters Captured : ' + report.parameters.length,
  ];
  if (alarmParams.length > 0) {
    bodyLines.push('');
    bodyLines.push('ALARM/TRIP CONDITIONS: ' + alarmParams.length);
    alarmParams.forEach(p => {
      bodyLines.push('[' + (p.status || '').toUpperCase() + '] ' + p.section + ' - ' + p.parameter + ': ' + p.value + ' ' + p.unit);
    });
  } else {
    bodyLines.push('No alarm or trip conditions detected.');
  }
  bodyLines.push('');
  bodyLines.push('Excel file saved at: ' + excelFileUri);
  bodyLines.push('Please attach it to this email before sending.');
  const body = encodeURIComponent(bodyLines.join('\n'));
  const mailto = 'mailto:' + APP_CONFIG.ANALYST_EMAIL + '?subject=' + subject + '&body=' + body;
  const canOpen = await Linking.canOpenURL(mailto);
  if (!canOpen) {
    throw new Error('No email app found. Please install Gmail and try again.');
  }
  await Linking.openURL(mailto);
}
