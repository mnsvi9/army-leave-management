import { formatDate, formatDateTime } from './formatters';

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

/**
 * Truncates string to a max length with ellipsis
 */
function truncate(str, max = 80) {
  if (!str) return '';
  const s = String(str);
  return s.length > max ? s.slice(0, max - 3) + '...' : s;
}

/**
 * Generates and downloads a valid PDF-1.4 Leave Certificate
 *
 * @param {Object} application – full leave application data
 * @param {Object} [balance] – optional balance record with remaining_days
 */
export function downloadLeaveCertificatePdf(application, balance = null) {
  if (!application) return;

  const currentYear = new Date().getFullYear();
  const certNumber = `CERT/${application.application_id}/${currentYear}`;
  const issueDate = application.completed_at || application.updated_at || new Date().toISOString();

  const remainingDays =
    balance?.remaining_days != null
      ? balance.remaining_days
      : application.balance?.remaining_days != null
      ? application.balance.remaining_days
      : 'N/A';

  const approvedOfficer = (application.assignments || [])
    .filter((a) => a.decision_status === 'Approved')
    .sort((a, b) => b.stage_order - a.stage_order)[0] || {
    officer_name: 'Designated Approving Officer',
    officer_designation: 'Approving Authority',
    decision_at: issueDate,
    officer_remarks: 'Application sanctioned in accordance with unit establishment rules.',
  };

  // Build PDF content stream
  const stream = [];

  // 1. Double Border
  stream.push(
    'q',
    '0.294 0.325 0.125 RG', // stroke color
    '2 w',
    '36 36 523 770 re S',   // outer border
    '0.75 w',
    '40 40 515 762 re S',   // inner border
    'Q'
  );

  // 2. Top Header Box
  stream.push(
    'q',
    '0.169 0.192 0.039 rg', // fill deep army green #2B310A
    '41 732 513 68 re f',
    'Q',
    'BT',
    '1 1 1 rg',
    '/F2 8.5 Tf',
    '1 0 0 1 115 780 Tm (INDIAN ARMY LEAVE MANAGEMENT SYSTEM - LAN PROTOTYPE) Tj',
    '/F2 18 Tf',
    '1 0 0 1 190 757 Tm (LEAVE CERTIFICATE) Tj',
    '/F1 9.5 Tf',
    `1 0 0 1 205 742 Tm (${esc(application.applicant_unit || 'Unit Headquarters')}) Tj`,
    'ET'
  );

  // 3. Certificate Meta Ribbon
  stream.push(
    'q',
    '0.957 0.961 0.925 rg', // #F4F5EC
    '41 708 513 22 re f',
    '0.784 0.800 0.690 RG',
    '0.5 w',
    '41 708 m 554 708 l S',
    'Q',
    'BT',
    '0.169 0.192 0.039 rg',
    '/F2 8.5 Tf',
    `1 0 0 1 54 715 Tm (CERTIFICATE NO: ${esc(certNumber)}) Tj`,
    `1 0 0 1 365 715 Tm (ISSUE DATE: ${esc(formatDate(issueDate))}) Tj`,
    'ET'
  );

  // 4. Preamble Notice
  stream.push(
    'BT',
    '0.25 0.25 0.25 rg',
    '/F1 8.5 Tf',
    '1 0 0 1 52 692 Tm (This is to certify that the personnel described below has been officially sanctioned leave) Tj',
    '1 0 0 1 52 681 Tm (as recorded in the Central Leave Management System. All details below are verified and valid.) Tj',
    'ET'
  );

  // 5. Section 1 Header: PERSONNEL PARTICULARS
  stream.push(
    'q',
    '0.294 0.325 0.125 rg', // #4B5320
    '48 656 499 17 re f',
    'Q',
    'BT',
    '1 1 1 rg',
    '/F2 9 Tf',
    '1 0 0 1 56 661 Tm (1. PERSONNEL PARTICULARS) Tj',
    'ET'
  );

  // Section 1 Content Fields
  stream.push(
    'BT',
    // Row 1 (y = 640)
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 640 Tm (FULL NAME:) Tj',
    '/F2 9.5 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 115 640 Tm (${esc(application.applicant_name)}) Tj`,
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 310 640 Tm (PERSONNEL ID:) Tj',
    '/F2 9.5 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 390 640 Tm (${esc(application.applicant_personnel_id)}) Tj`,

    // Row 2 (y = 622)
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 622 Tm (DESIGNATION:) Tj',
    '/F1 9 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 130 622 Tm (${esc(application.applicant_designation)}) Tj`,
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 310 622 Tm (UNIT / DEPT:) Tj',
    '/F1 9 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 380 622 Tm (${esc(truncate(application.applicant_unit, 30))}) Tj`,

    // Row 3 (y = 604)
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 604 Tm (CONTACT NO:) Tj',
    '/F1 9 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 125 604 Tm (${esc(application.applicant_contact || 'N/A')}) Tj`,
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 310 604 Tm (LEAVES LEFT:) Tj',
    '/F2 9.5 Tf 0.294 0.325 0.125 rg',
    `1 0 0 1 385 604 Tm (${esc(String(remainingDays))} Day\\(s\\) Remaining) Tj`,

    // Row 4 (y = 586) - Permanent Address
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 586 Tm (PERMANENT ADDRESS:) Tj',
    '/F1 8.5 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 165 586 Tm (${esc(truncate(application.applicant_permanent_address || 'As per unit personnel records', 68))}) Tj`,
    'ET'
  );

  // 6. Section 2 Header: LEAVE PARTICULARS
  stream.push(
    'q',
    '0.294 0.325 0.125 rg',
    '48 556 499 17 re f',
    'Q',
    'BT',
    '1 1 1 rg',
    '/F2 9 Tf',
    '1 0 0 1 56 561 Tm (2. LEAVE PARTICULARS & STATION DETAILS) Tj',
    'ET'
  );

  // Section 2 Content Fields
  stream.push(
    'BT',
    // Row 1 (y = 540)
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 540 Tm (LEAVE TYPE:) Tj',
    '/F2 9 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 120 540 Tm (${esc(application.category_name)} [${esc(application.category_code)}]) Tj`,
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 310 540 Tm (APPLICATION ID:) Tj',
    '/F2 9 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 395 540 Tm (${esc(application.application_id)}) Tj`,

    // Row 2 (y = 522)
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 522 Tm (START DATE:) Tj',
    '/F2 9 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 120 522 Tm (${esc(formatDate(application.start_date))}) Tj`,
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 310 522 Tm (END DATE:) Tj',
    '/F2 9 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 370 522 Tm (${esc(formatDate(application.end_date))}) Tj`,

    // Row 3 (y = 504)
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 504 Tm (DURATION:) Tj',
    '/F2 10 Tf 0.294 0.325 0.125 rg',
    `1 0 0 1 115 504 Tm (${esc(String(application.total_days))} Day\\(s\\)) Tj`,
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 310 504 Tm (STATUS:) Tj',
    '/F2 10 Tf 0.12 0.55 0.12 rg',
    '1 0 0 1 360 504 Tm (APPROVED) Tj',

    // Row 4 (y = 486)
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 486 Tm (LEAVE REASON:) Tj',
    '/F1 8.5 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 135 486 Tm (${esc(truncate(application.reason, 75))}) Tj`,
    'ET'
  );

  // Present Address Box (during leave)
  stream.push(
    'BT',
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 468 Tm (PRESENT ADDRESS / CONTACT DURING LEAVE:) Tj',
    'ET',
    'q',
    '0.957 0.961 0.925 rg',
    '52 443 491 18 re f',
    '0.784 0.800 0.690 RG 0.5 w',
    '52 443 491 18 re S',
    'Q',
    'BT',
    '0.169 0.192 0.039 rg',
    '/F2 8.5 Tf',
    `1 0 0 1 58 448 Tm (${esc(truncate(application.contact_during_leave, 85))}) Tj`,
    'ET'
  );

  // 7. Section 3 Header: APPROVAL AUTHORITY RECORD
  stream.push(
    'q',
    '0.294 0.325 0.125 rg',
    '48 415 499 17 re f',
    'Q',
    'BT',
    '1 1 1 rg',
    '/F2 9 Tf',
    '1 0 0 1 56 420 Tm (3. APPROVAL AUTHORITY & SANCTION RECORD) Tj',
    'ET'
  );

  // Section 3 Content Fields
  stream.push(
    'BT',
    // Row 1 (y = 398)
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 398 Tm (APPROVED BY:) Tj',
    '/F2 9 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 130 398 Tm (${esc(approvedOfficer.officer_name)}) Tj`,
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 310 398 Tm (DESIGNATION:) Tj',
    '/F1 9 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 385 398 Tm (${esc(truncate(approvedOfficer.officer_designation, 28))}) Tj`,

    // Row 2 (y = 380)
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 380 Tm (SANCTION DATE:) Tj',
    '/F1 9 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 135 380 Tm (${esc(formatDateTime(approvedOfficer.decision_at))}) Tj`,
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 310 380 Tm (SANCTION TYPE:) Tj',
    '/F2 9 Tf 0.12 0.55 0.12 rg',
    '1 0 0 1 390 380 Tm (SANCTIONED IN FULL) Tj',

    // Row 3 (y = 362)
    '/F2 8 Tf 0.4 0.4 0.4 rg',
    '1 0 0 1 55 362 Tm (OFFICER REMARKS:) Tj',
    '/F1 8.5 Tf 0.1 0.1 0.1 rg',
    `1 0 0 1 145 362 Tm (${esc(truncate(approvedOfficer.officer_remarks || 'Application verified and sanctioned.', 72))}) Tj`,
    'ET'
  );

  // 8. Signatures Block
  stream.push(
    'q',
    '0.784 0.800 0.690 RG 0.5 w',
    '52 335 m 543 335 l S', // dividing line
    '0.2 0.2 0.2 RG 1 w',
    '75 255 m 230 255 l S', // applicant signature line
    '365 255 m 520 255 l S', // officer signature line
    'Q',
    'BT',
    // Applicant Signature block
    '0.2 0.2 0.2 rg',
    '/F2 8.5 Tf',
    '1 0 0 1 105 242 Tm (Applicant\\\'s Signature) Tj',
    '/F1 8 Tf 0.4 0.4 0.4 rg',
    `1 0 0 1 95 230 Tm (${esc(application.applicant_name)}) Tj`,

    // Approving Officer Signature block
    '0.2 0.2 0.2 rg',
    '/F2 8.5 Tf',
    '1 0 0 1 385 242 Tm (Sanctioning Officer Signature) Tj',
    '/F1 8 Tf 0.4 0.4 0.4 rg',
    `1 0 0 1 380 230 Tm (${esc(approvedOfficer.officer_name)}) Tj`,
    `1 0 0 1 370 218 Tm (${esc(truncate(approvedOfficer.officer_designation, 30))}) Tj`,
    'ET'
  );

  // 9. Official System Seal & Footer
  stream.push(
    'q',
    '0.957 0.961 0.925 rg',
    '52 110 491 60 re f',
    '0.784 0.800 0.690 RG 0.5 w',
    '52 110 491 60 re S',
    'Q',
    'BT',
    '/F2 8 Tf 0.169 0.192 0.039 rg',
    '1 0 0 1 60 156 Tm (SYSTEM AUTHENTICATION & VALIDATION NOTICE:) Tj',
    '/F1 7.5 Tf 0.3 0.3 0.3 rg',
    '1 0 0 1 60 144 Tm (1. This is a system-generated leave certificate issued via the Army Leave Management System.) Tj',
    '1 0 0 1 60 133 Tm (2. The personnel is sanctioned to proceed on leave for the stated period and destination station.) Tj',
    '1 0 0 1 60 122 Tm (3. The personnel must report back to duty station on or before the sanctioned expiration date.) Tj',
    '1 0 0 1 60 114 Tm (4. Internal Prototype Prototype - For administrative testing and reference.) Tj',

    // Bottom-most copyright line
    '/F1 7 Tf 0.5 0.5 0.5 rg',
    '1 0 0 1 145 48 Tm (Army Leave Management System - Local Area Network Deployment - All Rights Reserved) Tj',
    'ET'
  );

  const streamContent = stream.join('\n');
  const streamBytes = streamContent.length;

  // Build the complete PDF document
  const header = '%PDF-1.4\n%ALMS\n';

  const obj1 = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  const obj2 = '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n';
  const obj3 =
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>\nendobj\n';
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

  // Trigger browser download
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
