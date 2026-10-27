// src/services/invoicePdf.js
// High-precision luxury PDF invoice generator for Terrain Jewellery
// Generates official Tax Invoice with 1.5% CGST + 1.5% SGST breakdown

const PDFDocument = require('pdfkit');

/**
 * Calculates item subtotal, 1.5% CGST, 1.5% SGST, and grand total.
 */
function calculateOrderTaxes(unitPrice, quantity = 1) {
  const qty = Math.max(1, parseInt(quantity, 10) || 1);
  const subtotal = (unitPrice || 0) * qty;
  const cgst = Math.round(subtotal * 0.015);
  const sgst = Math.round(subtotal * 0.015);
  const total = subtotal + cgst + sgst;

  return {
    quantity: qty,
    unitPrice,
    subtotal,
    cgst,
    sgst,
    totalGst: cgst + sgst,
    total,
  };
}

/**
 * Formats a number to Indian currency format (e.g., INR 12,258)
 */
function formatCurrency(amount) {
  return 'INR ' + Number(amount || 0).toLocaleString('en-IN');
}

/**
 * Generates a luxury PDF invoice Buffer for a given order object.
 * @param {Object} order - Prisma order object with optional product and address relations.
 * @returns {Promise<Buffer>}
 */
function generateInvoicePdfBuffer(order) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        info: {
          Title: `Invoice_Order_${order.id}`,
          Author: 'Terrain Jewellery Studio',
          Subject: `Tax Invoice for Order #${order.id}`,
        },
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Quantities and pricing
      let quantity = 1;
      if (order.quantity) {
        quantity = parseInt(order.quantity, 10);
      } else if (order.notes) {
        const match = String(order.notes).match(/Quantity:\s*(\d+)/i);
        if (match) quantity = parseInt(match[1], 10);
      }
      quantity = Math.max(1, quantity || 1);

      const unitPrice = order.product?.priceInr || Math.round((order.totalInr || 0) / 1.03 / quantity);
      const taxCalc = calculateOrderTaxes(unitPrice, quantity);

      const orderDate = new Date(order.createdAt || Date.now()).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      const fullAddress = [
        order.street || order.address?.street,
        order.city || order.address?.city,
        order.state || order.address?.state,
        order.pincode || order.address?.pincode,
        order.country || order.address?.country || 'India',
      ].filter(Boolean).join(', ');

      const sizeLabel = order.product?.sizeLabel || order.product?.name || `${order.productId} mm`;
      const finishStyle = order.mapStyle || 'Silver Surface Relief';

      // ── COLOR PALETTE ──
      const PRIMARY_DARK = '#0f172a'; // Deep slate navy
      const TEXT_DARK    = '#1e293b';
      const TEXT_MUTED   = '#64748b';
      const ACCENT_BLUE  = '#0284c7'; // Cyan / Cerulean
      const ACCENT_GOLD  = '#b45309'; // Warm gold
      const BORDER_LIGHT = '#e2e8f0';
      const BG_LIGHT     = '#f8fafc';

      const pageWidth = doc.page.width;
      const contentWidth = pageWidth - 80;

      // ── 1. HEADER BANNER ──
      doc.rect(40, 40, contentWidth, 75).fill(PRIMARY_DARK);

      doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold')
        .text('TERRAIN JEWELLERY', 55, 54, { characterSpacing: 2 });

      doc.fillColor('#94a3b8').fontSize(9).font('Helvetica')
        .text('BESPOKE TOPOGRAPHIC SILVER JEWELLERY', 55, 78, { characterSpacing: 1 });

      doc.fillColor('#38bdf8').fontSize(11).font('Helvetica-Bold')
        .text('TAX INVOICE', 380, 56, { align: 'right', width: 160 });

      doc.fillColor('#cbd5e1').fontSize(9).font('Helvetica')
        .text(`INV-#ORD-${String(order.id).padStart(5, '0')}`, 380, 72, { align: 'right', width: 160 })
        .text(`Date: ${orderDate}`, 380, 86, { align: 'right', width: 160 });

      let cursorY = 130;

      // ── 2. CUSTOMER & ORDER INFO (2 Columns) ──
      // Left Box: Billed / Shipped To
      doc.rect(40, cursorY, (contentWidth / 2) - 8, 105).fillAndStroke(BG_LIGHT, BORDER_LIGHT);
      doc.fillColor(ACCENT_BLUE).fontSize(9).font('Helvetica-Bold')
        .text('CUSTOMER & DELIVERY DESTINATION', 52, cursorY + 10, { characterSpacing: 0.5 });

      doc.fillColor(TEXT_DARK).fontSize(11).font('Helvetica-Bold')
        .text(order.customerName || 'Valued Customer', 52, cursorY + 26);

      doc.fillColor(TEXT_MUTED).fontSize(9).font('Helvetica')
        .text(`Email: ${order.customerEmail || '—'}`, 52, cursorY + 41)
        .text(`Phone: ${order.customerPhone || 'Not provided'}`, 52, cursorY + 54);

      doc.fillColor(TEXT_DARK).fontSize(8.5).font('Helvetica')
        .text(fullAddress || 'Standard Delivery Address', 52, cursorY + 68, { width: (contentWidth / 2) - 30, lineGap: 2 });

      // Right Box: Order & Payment Info
      const rightX = 40 + (contentWidth / 2) + 8;
      doc.rect(rightX, cursorY, (contentWidth / 2) - 8, 105).fillAndStroke(BG_LIGHT, BORDER_LIGHT);
      doc.fillColor(ACCENT_GOLD).fontSize(9).font('Helvetica-Bold')
        .text('ORDER & PAYMENT SUMMARY', rightX + 12, cursorY + 10, { characterSpacing: 0.5 });

      const payType = order.paymentType === 'COD' ? 'Cash on Delivery (COD)' : (order.paymentType || 'Online UPI');
      const payStatus = order.paymentStatus || 'PENDING';

      doc.fillColor(TEXT_MUTED).fontSize(9).font('Helvetica')
        .text('Order ID:', rightX + 12, cursorY + 28)
        .text('Payment Method:', rightX + 12, cursorY + 44)
        .text('Payment Status:', rightX + 12, cursorY + 60)
        .text('Fulfillment Status:', rightX + 12, cursorY + 76);

      doc.fillColor(TEXT_DARK).font('Helvetica-Bold')
        .text(`#${order.id}`, rightX + 115, cursorY + 28)
        .text(payType, rightX + 115, cursorY + 44)
        .text(payStatus, rightX + 115, cursorY + 60)
        .text(order.status || 'PENDING', rightX + 115, cursorY + 76);

      cursorY += 120;

      // ── 3. BESPOKE MAP SPECIFICATION BOX ──
      doc.rect(40, cursorY, contentWidth, 54).fillAndStroke('#f1f5f9', '#cbd5e1');
      doc.fillColor(PRIMARY_DARK).fontSize(9).font('Helvetica-Bold')
        .text('TOPOGRAPHIC BESPOKE SPECIFICATIONS', 52, cursorY + 8);

      const specsText = [
        `Terrain Location: ${order.location}`,
        order.latitude ? `Coords: ${order.latitude}, ${order.longitude}` : null,
        `Finish: ${finishStyle}`,
        `Pendant Size: ${sizeLabel}`,
        order.engraving ? `Engraving: "${order.engraving}"` : null,
      ].filter(Boolean).join('   |   ');

      doc.fillColor(TEXT_MUTED).fontSize(8.5).font('Helvetica')
        .text(specsText, 52, cursorY + 24, { width: contentWidth - 24, lineGap: 3 });

      cursorY += 70;

      // ── 4. LINE ITEMS TABLE ──
      // Table Header
      const colX = {
        sno: 40,
        desc: 75,
        size: 260,
        qty: 335,
        rate: 390,
        amount: 470,
      };

      doc.rect(40, cursorY, contentWidth, 22).fill(PRIMARY_DARK);
      doc.fillColor('#ffffff').fontSize(8.5).font('Helvetica-Bold')
        .text('#', colX.sno + 8, cursorY + 6)
        .text('Item Description', colX.desc, cursorY + 6)
        .text('Pendant Size', colX.size, cursorY + 6)
        .text('Qty', colX.qty, cursorY + 6, { width: 40, align: 'center' })
        .text('Unit Price', colX.rate, cursorY + 6, { width: 70, align: 'right' })
        .text('Amount (INR)', colX.amount, cursorY + 6, { width: 75, align: 'right' });

      cursorY += 22;

      // Line Item Row
      doc.rect(40, cursorY, contentWidth, 40).fillAndStroke('#ffffff', BORDER_LIGHT);
      doc.fillColor(TEXT_DARK).fontSize(9).font('Helvetica')
        .text('1', colX.sno + 8, cursorY + 12)
        .font('Helvetica-Bold').text(`Custom Terrain Pendant (${order.location})`, colX.desc, cursorY + 10)
        .font('Helvetica').fontSize(7.5).fillColor(TEXT_MUTED)
        .text(`Finish: ${finishStyle}`, colX.desc, cursorY + 23)
        .fontSize(9).fillColor(TEXT_DARK)
        .text(sizeLabel, colX.size, cursorY + 12)
        .text(String(taxCalc.quantity), colX.qty, cursorY + 12, { width: 40, align: 'center' })
        .text(Number(taxCalc.unitPrice).toLocaleString('en-IN'), colX.rate, cursorY + 12, { width: 70, align: 'right' })
        .font('Helvetica-Bold')
        .text(Number(taxCalc.subtotal).toLocaleString('en-IN'), colX.amount, cursorY + 12, { width: 75, align: 'right' });

      cursorY += 45;

      // ── 5. TAX BREAKDOWN & GRAND TOTAL ──
      const summaryWidth = 240;
      const summaryX = 40 + contentWidth - summaryWidth;

      // Summary Box
      doc.rect(summaryX, cursorY, summaryWidth, 125).fillAndStroke(BG_LIGHT, BORDER_LIGHT);

      let sumY = cursorY + 10;
      const printSumRow = (label, value, isBold = false, color = TEXT_DARK) => {
        doc.fillColor(isBold ? TEXT_DARK : TEXT_MUTED).fontSize(8.5).font(isBold ? 'Helvetica-Bold' : 'Helvetica')
          .text(label, summaryX + 14, sumY);
        doc.fillColor(color).font(isBold ? 'Helvetica-Bold' : 'Helvetica')
          .text(value, summaryX + 14, sumY, { width: summaryWidth - 28, align: 'right' });
        sumY += 18;
      };

      printSumRow('Taxable Subtotal:', formatCurrency(taxCalc.subtotal));
      printSumRow('CGST (Central GST @ 1.5%):', formatCurrency(taxCalc.cgst));
      printSumRow('SGST (State GST @ 1.5%):', formatCurrency(taxCalc.sgst));
      printSumRow('Insured Shipping & Packaging:', 'FREE (₹0)', false, '#059669');

      // Divider line
      doc.moveTo(summaryX + 10, sumY).lineTo(summaryX + summaryWidth - 10, sumY).stroke(BORDER_LIGHT);
      sumY += 6;

      // Grand Total Highlight
      doc.rect(summaryX + 6, sumY, summaryWidth - 12, 28).fill(PRIMARY_DARK);
      doc.fillColor('#ffffff').fontSize(10).font('Helvetica-Bold')
        .text('TOTAL AMOUNT:', summaryX + 14, sumY + 8);
      doc.fillColor('#38bdf8').fontSize(11).font('Helvetica-Bold')
        .text(formatCurrency(taxCalc.total), summaryX + 14, sumY + 8, { width: summaryWidth - 28, align: 'right' });

      // Left of Summary: Terms & Authenticity Seal
      doc.rect(40, cursorY, contentWidth - summaryWidth - 15, 125).fillAndStroke('#ffffff', BORDER_LIGHT);
      doc.fillColor(PRIMARY_DARK).fontSize(9).font('Helvetica-Bold')
        .text('TERMS & JEWELLERY GUARANTEE', 52, cursorY + 10);

      doc.fillColor(TEXT_MUTED).fontSize(8).font('Helvetica')
        .text('• 925 Sterling Silver hallmarked artisanal jewelry.', 52, cursorY + 26)
        .text('• Individually cast from high-resolution satellite topographic elevation data.', 52, cursorY + 39)
        .text('• GST Tax Breakdown: 1.5% CGST + 1.5% SGST charged under precious metals code.', 52, cursorY + 52)
        .text('• Handcrafted with precision in our studio workshop.', 52, cursorY + 65)
        .text('• For customer support & tracking inquiries: support@terrainjewellery.com', 52, cursorY + 78);

      cursorY += 140;

      // ── 6. FOOTER ──
      doc.moveTo(40, cursorY).lineTo(40 + contentWidth, cursorY).stroke('#cbd5e1');

      doc.fillColor(TEXT_MUTED).fontSize(8).font('Helvetica')
        .text('Terrain Jewellery Workshop Ltd. • Certified Topographic Craftsmanship', 40, cursorY + 10, { align: 'center', width: contentWidth })
        .text('This is a computer-generated invoice and does not require a physical signature.', 40, cursorY + 22, { align: 'center', width: contentWidth });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  calculateOrderTaxes,
  generateInvoicePdfBuffer,
  formatCurrency,
};
