import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatINRPlain, paiseToIndianWords } from '../lib/money';
import type { Bill, BillItem, CompanySettings, Participant, Receipt, Vendor } from '../types/models';

async function loadLogoDataUrl(settings: CompanySettings): Promise<string | null> {
  if (settings.logoDataUrl) return settings.logoDataUrl;
  try {
    const res = await fetch('/brand/bs-logo.jpg');
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function drawFooter(doc: jsPDF, settings: CompanySettings, footerText: string) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  const y = pageHeight - 22;

  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.4);
  doc.line(14, y - 4, pageWidth - 14, y - 4);

  doc.setFontSize(8);
  doc.setTextColor(70, 70, 70);
  doc.text(settings.address, pageWidth / 2, y, { align: 'center' });
  doc.text(
    `${settings.email}  |  ${settings.website}`,
    pageWidth / 2,
    y + 4.5,
    { align: 'center' }
  );
  doc.text(
    `${settings.phone1}  |  ${settings.phone2}`,
    pageWidth / 2,
    y + 9,
    { align: 'center' }
  );
  if (footerText) {
    doc.setFontSize(7.5);
    doc.setTextColor(110, 110, 110);
    doc.text(footerText, pageWidth / 2, y + 14, { align: 'center' });
  }
}

export async function generateInvoicePdf(
  bill: Bill,
  items: BillItem[],
  participant: Participant | undefined,
  settings: CompanySettings,
  vendor?: Vendor
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const logoData = await loadLogoDataUrl(settings);

  // Header
  if (logoData) {
    try {
      doc.addImage(logoData, 'JPEG', pageWidth - 52, 10, 38, 22);
    } catch {
      // Ignore image decode errors
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(200, 30, 30);
  doc.text(settings.companyName, 14, 18);

  doc.setFontSize(8.5);
  doc.setTextColor(30, 30, 30);
  doc.text(settings.tagline, 14, 23);

  if (settings.gstin) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(80, 80, 80);
    doc.text(`GSTIN: ${settings.gstin}`, 14, 28);
  }

  doc.setDrawColor(200, 30, 30);
  doc.setLineWidth(0.7);
  doc.line(14, 35, pageWidth - 14, 35);

  // Title & Meta
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(20, 20, 20);
  doc.text('TAX INVOICE', 14, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Invoice No: ${bill.billNumber}`, pageWidth - 14, 42, { align: 'right' });
  doc.text(`Invoice Date: ${bill.billDate}`, pageWidth - 14, 47, { align: 'right' });
  doc.text(`Due Date: ${bill.dueDate}`, pageWidth - 14, 52, { align: 'right' });

  // Bill To & Event Details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('BILL TO:', 14, 54);
  doc.setFont('helvetica', 'normal');
  doc.text(bill.participantName, 14, 59);
  let leftY = 64;
  const recipient = bill.recipientType === 'VENDOR' ? vendor : participant;
  if (recipient?.phone) {
    doc.text(`Phone: ${recipient.phone}`, 14, leftY);
    leftY += 4.5;
  }
  if (recipient?.address) {
    doc.text(recipient.address, 14, leftY, { maxWidth: 85 });
    leftY += 9;
  }
  if (recipient?.gstin) {
    doc.text(`GSTIN: ${recipient.gstin}`, 14, leftY);
  }

  doc.setFont('helvetica', 'bold');
  doc.text('EVENT DETAILS:', 115, 59);
  doc.setFont('helvetica', 'normal');
  doc.text(`Event: ${bill.eventName}`, 115, 64);
  if (bill.eventType) doc.text(`Type: ${bill.eventType}`, 115, 68.5);
  if (bill.eventDate) doc.text(`Date: ${bill.eventDate}`, 115, 73);
  if (bill.venue) doc.text(`Venue: ${bill.venue}`, 115, 77.5);

  // Line Items Table
  autoTable(doc, {
    startY: 86,
    head: [['#', 'Description', 'Qty', 'Rate (INR)', 'Amount (INR)']],
    body: items.map((item, idx) => [
      String(idx + 1),
      item.description,
      String(item.quantity),
      formatINRPlain(item.ratePaise),
      formatINRPlain(item.amountPaise),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [200, 30, 30], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      2: { cellWidth: 18, halign: 'right' },
      3: { cellWidth: 32, halign: 'right' },
      4: { cellWidth: 34, halign: 'right' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // Totals Summary
  const summaryRows: Array<[string, string]> = [
    ['Subtotal', `INR ${formatINRPlain(bill.subtotalPaise)}`],
  ];
  if (bill.discountAmountPaise > 0) {
    summaryRows.push(['Discount', `- INR ${formatINRPlain(bill.discountAmountPaise)}`]);
  }
  if (bill.voucherDiscountPaise > 0) {
    summaryRows.push([
      `Voucher (${bill.voucherCode || 'Applied'})`,
      `- INR ${formatINRPlain(bill.voucherDiscountPaise)}`,
    ]);
  }
  if (bill.gstMode === 'cgst_sgst') {
    summaryRows.push([
      `CGST (${(bill.cgstRateBps / 100).toFixed(1)}%)`,
      `INR ${formatINRPlain(bill.cgstAmountPaise)}`,
    ]);
    summaryRows.push([
      `SGST (${(bill.sgstRateBps / 100).toFixed(1)}%)`,
      `INR ${formatINRPlain(bill.sgstAmountPaise)}`,
    ]);
  } else if (bill.gstMode === 'igst') {
    summaryRows.push([
      `IGST (${(bill.igstRateBps / 100).toFixed(1)}%)`,
      `INR ${formatINRPlain(bill.igstAmountPaise)}`,
    ]);
  }
  summaryRows.push(['Grand Total', `INR ${formatINRPlain(bill.grandTotalPaise)}`]);
  summaryRows.push(['Amount Paid', `INR ${formatINRPlain(bill.paidAmountPaise)}`]);
  summaryRows.push(['Balance Due', `INR ${formatINRPlain(bill.balancePaise)}`]);

  let sumY = finalY;
  summaryRows.forEach(([label, val], idx) => {
    const isBold = idx >= summaryRows.length - 3;
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(isBold ? 10 : 9);
    doc.setTextColor(idx === summaryRows.length - 1 ? 200 : 20, 20, 20);
    doc.text(label, 130, sumY);
    doc.text(val, pageWidth - 14, sumY, { align: 'right' });
    sumY += 5.5;
  });

  // Terms & Signature
  const termsY = Math.max(finalY, sumY + 6);
  if (bill.terms || settings.defaultTerms) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(40, 40, 40);
    doc.text('Terms & Conditions:', 14, termsY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(bill.terms || settings.defaultTerms, 14, termsY + 4.5, { maxWidth: 110 });
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(settings.authorizedSignatory, pageWidth - 14, termsY + 18, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`For ${settings.companyName}`, pageWidth - 14, termsY + 22.5, { align: 'right' });

  drawFooter(doc, settings, settings.invoiceFooter);
  return doc;
}

export async function generateReceiptPdf(
  receipt: Receipt,
  settings: CompanySettings
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const logoData = await loadLogoDataUrl(settings);

  if (logoData) {
    try {
      doc.addImage(logoData, 'JPEG', pageWidth - 52, 10, 38, 22);
    } catch {
      // Ignore
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(200, 30, 30);
  doc.text(settings.companyName, 14, 18);

  doc.setFontSize(8.5);
  doc.setTextColor(30, 30, 30);
  doc.text(settings.tagline, 14, 23);

  doc.setDrawColor(200, 30, 30);
  doc.setLineWidth(0.7);
  doc.line(14, 35, pageWidth - 14, 35);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(20, 20, 20);
  doc.text('PAYMENT RECEIPT', 14, 45);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Receipt No: ${receipt.receiptNumber}`, pageWidth - 14, 42, { align: 'right' });
  doc.text(`Issue Date: ${receipt.issueDate}`, pageWidth - 14, 47, { align: 'right' });
  doc.text(`Invoice No: ${receipt.billNumber}`, pageWidth - 14, 52, { align: 'right' });

  autoTable(doc, {
    startY: 60,
    body: [
      ['Received From', receipt.participantName],
      ['Payment Date', receipt.paymentDate],
      ['Payment Method', receipt.paymentMethod.toUpperCase()],
      ['Transaction Reference', receipt.transactionReference || 'N/A'],
      ['Amount Received', `INR ${formatINRPlain(receipt.amountReceivedPaise)}`],
      ['Amount in Words', paiseToIndianWords(receipt.amountReceivedPaise)],
      ['Previous Balance', `INR ${formatINRPlain(receipt.previousBalancePaise)}`],
      ['Remaining Balance', `INR ${formatINRPlain(receipt.remainingBalancePaise)}`],
    ],
    theme: 'grid',
    styles: { fontSize: 10, cellPadding: 4 },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 55, fillColor: [248, 250, 252] },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(settings.authorizedSignatory, pageWidth - 14, finalY, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`For ${settings.companyName}`, pageWidth - 14, finalY + 5, { align: 'right' });

  drawFooter(doc, settings, settings.receiptFooter);
  return doc;
}
