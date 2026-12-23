/**
 * Pure Node.js A4 PDF 1.4 generator for MediQ Official Digital Prescriptions.
 * Zero external dependencies; renders a single-page A4 prescription matching the modal letterhead.
 */

function escapePdfText(value) {
  return String(value ?? '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text, maxChars) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return ['—'];
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatPrescriptionFilename(prescription) {
  const docSlug = String(prescription.doctorName || 'Doctor')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const isoDate = String(prescription.issuedAt || new Date().toISOString()).slice(0, 10);
  return `Prescription_${docSlug || 'Doctor'}_${isoDate}.pdf`;
}

function generatePrescriptionPdf(prescription) {
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const ops = [];

  const setColorRgb = (r, g, b) => ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
  const setStrokeRgb = (r, g, b) => ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);

  const drawText = (x, y, text, font = 'F1', size = 10, color = [0.06, 0.09, 0.16]) => {
    setColorRgb(color[0], color[1], color[2]);
    ops.push(`BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdfText(text)}) Tj ET`);
  };

  const drawLine = (x1, y1, x2, y2, width = 1, color = [0.8, 0.84, 0.88]) => {
    setStrokeRgb(color[0], color[1], color[2]);
    ops.push(`${width} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  };

  const drawRect = (x, y, w, h, fillColor) => {
    setColorRgb(fillColor[0], fillColor[1], fillColor[2]);
    ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  };

  const teal = [0.059, 0.463, 0.431];
  const ink = [0.059, 0.090, 0.165];
  const slate = [0.392, 0.455, 0.545];
  const muted = [0.580, 0.639, 0.722];

  // Top teal header banner
  drawRect(margin, pageHeight - margin - 34, contentWidth, 34, teal);
  drawText(margin + 14, pageHeight - margin - 21, 'Rx  OFFICIAL DIGITAL PRESCRIPTION', 'F2', 12, [1, 1, 1]);

  let y = pageHeight - margin - 58;

  // Hospital info (left) & Doctor info (right)
  drawText(margin, y, 'MEDI-QUEUE ADVANCED HOSPITAL', 'F2', 13, teal);
  drawText(margin, y - 14, 'NABH Accredited Multi-Speciality Outpatient Center', 'F1', 8.5, slate);
  drawText(margin, y - 26, '104 Health Boulevard, Metro Medical District  |  Phone: (022) 2490-8800', 'F1', 8, muted);

  const docName = prescription.doctorName || 'Treating Physician';
  const docDept = prescription.department || 'General Medicine';
  const docMeta = `Reg. No: ${prescription.regNo || 'MCI-101556'}  |  Room ${prescription.room || '101'}`;
  drawText(pageWidth - margin - 180, y, docName, 'F2', 11, ink);
  drawText(pageWidth - margin - 180, y - 14, docDept, 'F2', 9.5, teal);
  drawText(pageWidth - margin - 180, y - 26, docMeta, 'F1', 8, slate);

  y -= 40;
  drawLine(margin, y, pageWidth - margin, y, 1.5, teal);
  y -= 24;

  // Patient summary bar
  drawRect(margin, y - 8, contentWidth, 26, [0.973, 0.980, 0.988]);
  const issuedDate = String(prescription.issuedAt || '').slice(0, 10) || 'Today';
  drawText(margin + 10, y + 1, `Patient: ${prescription.patientName || 'Patient'}`, 'F2', 9.5, ink);
  drawText(margin + 185, y + 1, `Token: ${prescription.appointmentId || '—'}`, 'F2', 9.5, teal);
  drawText(margin + 285, y + 1, `Age/Sex: ${prescription.patientAgeSex || 'Adult'}`, 'F1', 9, ink);
  drawText(margin + 395, y + 1, `Date: ${issuedDate}`, 'F1', 9, ink);
  y -= 30;

  // Diagnosis
  drawText(margin, y, 'DIAGNOSIS', 'F2', 8, slate);
  y -= 14;
  for (const line of wrapText(prescription.diagnosis || 'Clinical examination', 85)) {
    drawText(margin, y, line, 'F2', 11, ink);
    y -= 14;
  }

  const extraFields = Array.isArray(prescription.extraFields)
    ? prescription.extraFields.filter(f => f && f.value)
    : [];
  if (extraFields.length) {
    const extraLine = extraFields.map(f => `${f.label}: ${f.value}`).join('   |   ');
    for (const line of wrapText(extraLine, 92)) {
      drawText(margin, y, line, 'F1', 9, slate);
      y -= 13;
    }
  }
  y -= 10;

  // Medicines table header
  const cols = [
    { label: '#', x: margin + 4, width: 22 },
    { label: 'MEDICINE NAME', x: margin + 26, width: 155 },
    { label: 'DOSAGE', x: margin + 184, width: 65 },
    { label: 'FREQUENCY', x: margin + 252, width: 70 },
    { label: 'DURATION', x: margin + 325, width: 65 },
    { label: 'INSTRUCTIONS', x: margin + 393, width: 118 }
  ];

  drawLine(margin, y + 10, pageWidth - margin, y + 10, 1.2, [0.796, 0.835, 0.882]);
  for (const col of cols) {
    drawText(col.x, y, col.label, 'F2', 8, slate);
  }
  y -= 8;
  drawLine(margin, y, pageWidth - margin, y, 1.2, [0.796, 0.835, 0.882]);
  y -= 16;

  const meds = Array.isArray(prescription.medicines) ? prescription.medicines : [];
  if (meds.length === 0) {
    drawText(margin + 4, y, 'No medications prescribed.', 'F1', 9, slate);
    y -= 18;
  } else {
    meds.forEach((med, index) => {
      if (y < 140) return;
      drawText(cols[0].x, y, String(index + 1), 'F1', 9, slate);
      drawText(cols[1].x, y, String(med.name || '').slice(0, 30), 'F2', 9, ink);
      drawText(cols[2].x, y, String(med.dosage || med.dose || '—').slice(0, 14), 'F1', 9, ink);
      drawText(cols[3].x, y, String(med.frequency || med.freq || '—').slice(0, 14), 'F1', 9, ink);
      drawText(cols[4].x, y, String(med.duration || med.dur || '—').slice(0, 14), 'F1', 9, ink);
      drawText(cols[5].x, y, String(med.instructions || med.inst || '—').slice(0, 24), 'F1', 9, slate);
      y -= 8;
      drawLine(margin, y, pageWidth - margin, y, 0.5, [0.945, 0.961, 0.976]);
      y -= 14;
    });
  }

  y -= 10;

  // Investigations
  const investigations = Array.isArray(prescription.investigations) ? prescription.investigations : [];
  drawText(margin, y, 'INVESTIGATIONS ORDERED', 'F2', 8, slate);
  y -= 13;
  const invText = investigations.length ? investigations.join(', ') : 'None indicated at this stage.';
  for (const line of wrapText(invText, 92)) {
    drawText(margin, y, line, 'F1', 9.5, ink);
    y -= 13;
  }

  y -= 10;

  // Doctor's Advice
  drawText(margin, y, "DOCTOR'S ADVICE", 'F2', 8, slate);
  y -= 13;
  for (const line of wrapText(prescription.advice || 'Routine clinical advice.', 92)) {
    drawText(margin, y, line, 'F1', 9.5, ink);
    y -= 13;
  }

  // Follow-up & Digital Signature row
  const sigY = Math.max(85, y - 34);
  const followUp = prescription.followUpAfterDays || 'As required';
  drawText(margin, sigY, `Follow-up: ${followUp}`, 'F2', 9.5, ink);

  drawText(pageWidth - margin - 150, sigY + 14, '[DIGITALLY SIGNED]', 'F2', 10, teal);
  drawLine(pageWidth - margin - 160, sigY + 6, pageWidth - margin, sigY + 6, 0.8, muted);
  drawText(pageWidth - margin - 125, sigY - 6, 'Treating Physician', 'F1', 8, slate);

  const streamContent = ops.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

module.exports = {
  generatePrescriptionPdf,
  formatPrescriptionFilename
};
