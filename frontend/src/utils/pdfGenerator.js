/**
 * Escapes text for use inside PDF literal strings: ( ... )
 */
function esc(str) {
  if (!str) return '';
  return String(str)
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function formatShortDate(isoStr) {
  if (!isoStr) return '______';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = String(d.getUTCFullYear()).slice(-2);
  return `${day}/${month}/${year}`;
}

function formatFullDate(isoStr) {
  if (!isoStr) return '______';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

function getShiftedDate(isoStr, offsetDays) {
  if (!isoStr) return '______';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '______';
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return formatShortDate(d.toISOString());
}

function cleanRankAndName(name, designation) {
  let cleanName = (name || '').replace(/\(Dev\)/gi, '').trim();
  let rank = (designation || 'NK').trim();

  const rankMatch = cleanName.match(/^(Nk\.?|Sep\.?|L\/Nk\.?|Hav\.?|Sub\.?|Capt\.?|Maj\.?|Col\.?)\s+/i);
  if (rankMatch) {
    if (!rank || rank === 'Signalman' || rank === 'Radio Operator') {
      rank = rankMatch[1].replace('.', '').toUpperCase();
    }
    cleanName = cleanName.slice(rankMatch[0].length).trim();
  }

  return { rank: rank || 'NK', name: cleanName || 'Personnel' };
}

const BLANK = '__________';
const orBlank = (v) => (v && String(v).trim()) || BLANK;

/**
 * Certificate values taken straight from the applicant's profile and the application.
 * Anything not filled in prints as a blank line to be completed by hand, never a guess.
 */
export function getCertificateFields(application) {
  const { rank, name } = cleanRankAndName(application.applicant_name, application.applicant_designation);
  const leavePhone = String(application.contact_during_leave || '').split('|')[0].trim();
  return {
    rank,
    name,
    father: orBlank(application.applicant_father_name),
    tele: orBlank(application.applicant_contact || leavePhone),
    vill: orBlank(application.applicant_addr_village),
    po: orBlank(application.applicant_addr_po),
    teh: orBlank(application.applicant_addr_tehsil),
    dist: orBlank(application.applicant_addr_district),
    state: orBlank(application.applicant_addr_state),
    pin: orBlank(application.applicant_addr_pin),
    nrs: orBlank(application.nrs),
  };
}

/**
 * Generates and downloads the authentic Army Leave Certificate PDF (Landscape Slip)
 */
export function downloadLeaveCertificatePdf(application) {
  if (!application) return;

  const addr = getCertificateFields(application);
  const { rank, name } = addr;

  const startDate = formatShortDate(application.start_date);
  const endDate = formatShortDate(application.end_date);
  const prefixDate = getShiftedDate(application.start_date, -1);
  const suffixDate = getShiftedDate(application.end_date, 1);
  const reportingDate = suffixDate;

  const sanctionDate = formatFullDate(application.completed_at || application.updated_at);
  const unitText = application.applicant_unit || 'MCEME';

  let stationText = 'Secunderabad - 15';
  if (unitText.includes(',')) {
    const parts = unitText.split(',');
    stationText = parts[parts.length - 1].trim();
  }

  const approvedOfficer = (application.assignments || [])
    .filter((a) => a.decision_status === 'Approved')
    .sort((a, b) => b.stage_order - a.stage_order)[0] || { officer_name: 'Officer Commanding' };

  // Landscape A4 dimensions: 841.89 x 595.28 points
  const stream = [];

  // Outer border
  stream.push(
    'q',
    '0 0 0 RG',
    '1.5 w',
    '36 36 770 523 re S', // Outer box
    'Q'
  );

  // Title: LEAVE CERTIFICATE
  stream.push(
    'BT',
    '0 0 0 rg',
    '/F2 16 Tf',
    '1 0 0 1 330 525 Tm (LEAVE CERTIFICATE) Tj',
    'ET',
    'q',
    '0 0 0 RG',
    '1.2 w',
    '330 521 m 512 521 l S', // Underline title
    'Q'
  );

  // Line 1: Gtd ... Days ... From ... to ... TJRA ... LRA ...
  stream.push(
    'BT',
    '/F1 11 Tf 0 0 0 rg',
    '1 0 0 1 55 490 Tm (Gtd ) Tj',
    '/F2 12 Tf',
    `(${esc(String(application.total_days))}) Tj`,
    '/F1 11 Tf',
    ' ( Days ) Tj',
    '/F2 12 Tf',
    `(${esc(application.category_code || 'CL')}) Tj`,
    '/F1 11 Tf',
    ' (   From ) Tj',
    '/F2 12 Tf',
    ` (${esc(startDate)}) Tj`,
    '/F1 11 Tf',
    ' (   to ) Tj',
    '/F2 12 Tf',
    ` (${esc(endDate)}) Tj`,
    '/F1 11 Tf',
    ' (   TJRA  _________   LRA  _________) Tj',
    'ET'
  );

  // Line 2: with permission to prefix ... & suffix ... being Sunday/holiday.
  stream.push(
    'BT',
    '/F1 11 Tf 0 0 0 rg',
    '1 0 0 1 55 466 Tm (with permission to prefix  ) Tj',
    '/F2 11 Tf',
    `(${esc(prefixDate)}) Tj`,
    '/F1 11 Tf',
    ' (   & suffix  ) Tj',
    '/F2 11 Tf',
    `(${esc(suffixDate)}) Tj`,
    '/F1 11 Tf',
    ' (   being Sunday/holiday.) Tj',
    'ET'
  );

  // Line 3: Army No ... Rank/Trade ... Name ...
  stream.push(
    'BT',
    '/F1 11 Tf 0 0 0 rg',
    '1 0 0 1 55 438 Tm (Army No  ) Tj',
    '/F2 12 Tf',
    `(${esc(application.applicant_personnel_id)}) Tj`,
    '/F1 11 Tf',
    ' (     Rank/Trade  ) Tj',
    '/F2 12 Tf',
    `(${esc(rank)}) Tj`,
    '/F1 11 Tf',
    ' (     Name  ) Tj',
    '/F2 12 Tf',
    `(${esc(name)}) Tj`,
    'ET'
  );

  // Line 4: Unit : ... Staff/Course No. ...
  stream.push(
    'BT',
    '/F1 11 Tf 0 0 0 rg',
    '1 0 0 1 55 412 Tm (Unit :  ) Tj',
    '/F2 11 Tf',
    `(${esc(unitText)}) Tj`,
    '/F1 11 Tf',
    ' (   Staff/Course No.  ) Tj',
    '/F2 11 Tf',
    '(SDD) Tj',
    'ET'
  );

  // Line 5: S/O Shri ... Tele No ...
  stream.push(
    'BT',
    '/F1 11 Tf 0 0 0 rg',
    '1 0 0 1 55 386 Tm (S/O Shri  ) Tj',
    '/F2 11 Tf',
    `(${esc(addr.father)}) Tj`,
    '/F1 11 Tf',
    ' (     Tele No  ) Tj',
    '/F2 11 Tf',
    `(${esc(addr.tele)}) Tj`,
    'ET'
  );

  // Line 6: Vill ... PO ... Teh ...
  stream.push(
    'BT',
    '/F1 11 Tf 0 0 0 rg',
    '1 0 0 1 55 360 Tm (Vill  ) Tj',
    '/F2 11 Tf',
    `(${esc(addr.vill)}) Tj`,
    '/F1 11 Tf',
    ' (   PO  ) Tj',
    '/F2 11 Tf',
    `(${esc(addr.po)}) Tj`,
    '/F1 11 Tf',
    ' (     Teh  ) Tj',
    '/F2 11 Tf',
    `(${esc(addr.teh)}) Tj`,
    'ET'
  );

  // Line 7: Dist ... State ... Pin ...
  stream.push(
    'BT',
    '/F1 11 Tf 0 0 0 rg',
    '1 0 0 1 55 334 Tm (Dist  ) Tj',
    '/F2 11 Tf',
    `(${esc(addr.dist)}) Tj`,
    '/F1 11 Tf',
    ' (     State  ) Tj',
    '/F2 11 Tf',
    `(${esc(addr.state)}) Tj`,
    '/F1 11 Tf',
    ' (     Pin  ) Tj',
    '/F2 11 Tf',
    `(${esc(addr.pin)}) Tj`,
    'ET'
  );

  // Line 8: CV/FRW & Family No ... Date ... NRS ...
  stream.push(
    'BT',
    '/F1 11 Tf 0 0 0 rg',
    '1 0 0 1 55 308 Tm (CV/FRW & Family No  ______________________     Date  ____________     NRS  ) Tj',
    '/F2 11 Tf',
    `(${esc(addr.nrs)}) Tj`,
    'ET'
  );

  // Dividing line before Note
  stream.push(
    'q',
    '0.5 0.5 0.5 RG',
    '0.5 w',
    '55 292 m 785 292 l S',
    'Q'
  );

  // Note Section (exact text from certificate)
  stream.push(
    'BT',
    '/F2 9.5 Tf 0 0 0 rg',
    '1 0 0 1 55 276 Tm (Note :- ) Tj',
    '/F1 9.5 Tf',
    '(1. During journey period, if any problems/difficulties is being faced, you can report to nearest MCO/GRPF for necessary help.) Tj',
    '1 0 0 1 55 262 Tm (You have been instructed for safe custody of the I/Card and Pay book during journey and also during the leave period. Please open joint) Tj',
    '1 0 0 1 55 248 Tm (account in a Nationalised Bank with NOK. Your report is on  ) Tj',
    '/F2 10 Tf',
    `(${esc(reportingDate)}) Tj`,
    '/F1 9.5 Tf',
    ' (  at 1800 hrs.) Tj',
    'ET'
  );

  // I/Card check line
  stream.push(
    'BT',
    '/F2 10 Tf 0 0 0 rg',
    '1 0 0 1 55 224 Tm (INDIVIDUAL I/CARD HAS BEEN CHECKED AND FOUND CORRECT : BHM) Tj',
    'ET'
  );

  // Liquor quota line
  stream.push(
    'BT',
    '/F1 9.5 Tf 0 0 0 rg',
    '1 0 0 1 55 204 Tm (2. The above indl has been drawn the quota of liquor for the month of  ____________) Tj',
    'ET'
  );

  // Bottom dividing line
  stream.push(
    'q',
    '0.5 0.5 0.5 RG',
    '0.5 w',
    '55 186 m 785 186 l S',
    'Q'
  );

  // Bottom Row Left: Unit, Station, Dated
  stream.push(
    'BT',
    '/F1 10.5 Tf 0 0 0 rg',
    '1 0 0 1 55 160 Tm (Unit     : ) Tj',
    '/F2 10.5 Tf',
    `(${esc(unitText.split(',')[0])}) Tj`,
    '/F1 10.5 Tf',
    '1 0 0 1 55 142 Tm (Station  : ) Tj',
    '/F2 10.5 Tf',
    `(${esc(stationText)}) Tj`,
    '/F1 10.5 Tf',
    '1 0 0 1 55 124 Tm (Dated    : ) Tj',
    '/F2 10.5 Tf',
    `(${esc(sanctionDate)}) Tj`,
    'ET'
  );

  // Bottom Row Right: Officer Commanding Signature block
  stream.push(
    'BT',
    '/F2 11 Tf 0 0 0 rg',
    `1 0 0 1 610 160 Tm (${esc(approvedOfficer.officer_name || 'Officer Commanding')}) Tj`,
    '1 0 0 1 600 124 Tm (Officer Commanding) Tj',
    '/F1 9.5 Tf',
    '1 0 0 1 595 108 Tm (\\(Signature of OC Unit\\)) Tj',
    'ET'
  );

  const streamContent = stream.join('\n');
  const streamBytes = streamContent.length;

  const header = '%PDF-1.4\n%ALMS\n';

  const obj1 = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  const obj2 = '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n';
  const obj3 =
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>\nendobj\n';
  const obj4 = `4 0 obj\n<< /Length ${streamBytes} >>\nstream\n${streamContent}\nendstream\nendobj\n`;
  const obj5 =
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n';
  const obj6 =
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n';

  const objects = [obj1, obj2, obj3, obj4, obj5, obj6];
  const offsets = [0];
  let curOffset = header.length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(curOffset);
    curOffset += objects[i].length;
  }

  const startxref = curOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF\n`;

  const fullPdf = header + objects.join('') + xref + trailer;

  const blob = new Blob([fullPdf], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Leave_Certificate_${application.application_id}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
