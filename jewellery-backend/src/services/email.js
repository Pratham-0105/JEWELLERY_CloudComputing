// src/services/email.js
// Nodemailer email service for Terrain Jewellery
// Handles:
//   1. Sending order invoice emails upon order placement with attached PDF invoice & 1.5% CGST + 1.5% SGST breakdown
//   2. Sending status update notifications when order status changes on Nextcloud Deck / Kanban board
//   3. Attaching the official Tax Invoice PDF when order status reaches DELIVERED

const nodemailer = require('nodemailer');
const { calculateOrderTaxes, generateInvoicePdfBuffer } = require('./invoicePdf');

// ── Status metadata & descriptions ───────────────────────────────────────────
const STATUS_META = {
  PENDING: {
    title: 'Order Received & In Review',
    badge: 'Pending Review',
    color: '#d97706', // warm amber
    bgColor: '#fef3c7',
    description: 'Your bespoke order has been recorded in our workshop queue. Our master artisans are reviewing your custom terrain coordinates.',
  },
  CONFIRMED: {
    title: 'Order Confirmed',
    badge: 'Confirmed',
    color: '#2563eb', // royal blue
    bgColor: '#dbeafe',
    description: 'Your order has been officially confirmed! Our silversmiths have reserved the precious metal stock for your pendant.',
  },
  IN_PRODUCTION: {
    title: 'Crafting in Progress',
    badge: 'In Production',
    color: '#7c3aed', // artisanal purple
    bgColor: '#ede9fe',
    description: 'Your custom terrain pendant is currently being cast and hand-carved in our studio with high-precision topographic contours.',
  },
  SHIPPED: {
    title: 'Dispatched & On The Way',
    badge: 'Shipped',
    color: '#0891b2', // teal
    bgColor: '#cffafe',
    description: 'Your bespoke jewellery has been carefully packaged in our luxury keepsake presentation box and handed over to our courier partner.',
  },
  DELIVERED: {
    title: 'Successfully Delivered',
    badge: 'Delivered',
    color: '#059669', // emerald green
    bgColor: '#d1fae5',
    description: 'Your bespoke terrain pendant has been safely delivered! Your official Tax Invoice PDF is attached to this email.',
  },
  CANCELLED: {
    title: 'Order Cancelled',
    badge: 'Cancelled',
    color: '#dc2626', // crimson red
    bgColor: '#fee2e2',
    description: 'Your order has been cancelled. If this was not intentional, please reply to this email or contact our support team.',
  },
};

// ── In-memory cache to prevent duplicate status update emails ────────────────
const _lastNotifiedStatus = new Map(); // key: `${orderId}:${status}` -> timestamp

let _transporterPromise = null;

async function getTransporter() {
  if (_transporterPromise) return _transporterPromise;

  _transporterPromise = (async () => {
    // 1. If explicit SMTP credentials are provided in env
    if (process.env.SMTP_HOST && process.env.SMTP_USER) {
      console.log(`  📧 Nodemailer: Using custom SMTP (${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587})`);
      return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_SECURE === 'true' || process.env.SMTP_PORT === '465',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
    }

    // 2. If Gmail credentials are provided
    if (process.env.GMAIL_USER && process.env.GMAIL_PASS) {
      console.log(`  📧 Nodemailer: Using Gmail (${process.env.GMAIL_USER})`);
      return nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.GMAIL_USER,
          pass: process.env.GMAIL_PASS,
        },
      });
    }

    // 3. Fallback: Automatically generate an Ethereal test account (provides clickable preview URL)
    try {
      console.log('  📧 Nodemailer: No SMTP configured. Creating Ethereal test mail account for previewing...');
      const testAccount = await nodemailer.createTestAccount();
      console.log(`  ✨ Nodemailer Ethereal account created: ${testAccount.user}`);
      return nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
    } catch (err) {
      console.warn('  ⚠️ Nodemailer: Failed to create Ethereal account, falling back to JSON stream logger:', err.message);
      return nodemailer.createTransport({
        jsonTransport: true,
      });
    }
  })();

  return _transporterPromise;
}

const FROM_EMAIL = process.env.EMAIL_FROM || '"Terrain Jewellery" <orders@terrainjewellery.com>';

function formatPriceINR(amount) {
  return '₹' + Number(amount || 0).toLocaleString('en-IN');
}

/**
 * Sends a luxury HTML invoice email to customer when an order is created,
 * including 1.5% CGST + 1.5% SGST breakdown and attached PDF invoice.
 */
async function sendOrderInvoiceEmail(order, existingPdfBuffer = null) {
  if (!order || !order.customerEmail) {
    console.warn('  ⚠️ sendOrderInvoiceEmail: Missing customer email');
    return;
  }

  try {
    const transporter = await getTransporter();

    // Extract quantity from notes or order property (defaults to 1)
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

    const sizeName = order.product?.sizeLabel || order.product?.name || `${order.productId} mm`;
    const finishStyle = order.mapStyle || 'Silver Surface Relief';
    const orderDate = new Date(order.createdAt || Date.now()).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const fullAddress = [
      order.street || order.address?.street,
      order.city || order.address?.city,
      order.state || order.address?.state,
      order.pincode || order.address?.pincode,
      order.country || order.address?.country || 'India',
    ].filter(Boolean).join(', ');

    const paymentLabel = order.paymentType === 'COD' 
      ? 'Cash on Delivery (COD)' 
      : 'Online Payment / UPI';

    // Generate PDF invoice buffer if not already passed
    let pdfBuffer = existingPdfBuffer;
    if (!pdfBuffer) {
      try {
        pdfBuffer = await generateInvoicePdfBuffer(order);
      } catch (pdfErr) {
        console.warn(`  ⚠️ Failed to generate invoice PDF for email (Order #${order.id}):`, pdfErr.message);
      }
    }

    const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Invoice #${order.id} — Terrain Jewellery</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0b0f17; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e2e8f0; }
    .wrapper { max-width: 620px; margin: 30px auto; background-color: #111827; border-radius: 12px; overflow: hidden; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 10px 35px rgba(0,0,0,0.5); }
    .header { background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 36px 32px 28px; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.08); }
    .brand-title { font-size: 22px; letter-spacing: 4px; text-transform: uppercase; color: #f8fafc; font-weight: 700; margin: 0; }
    .brand-sub { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #94a3b8; margin-top: 6px; }
    .invoice-title { margin-top: 24px; font-size: 14px; letter-spacing: 1.5px; text-transform: uppercase; color: #38bdf8; font-weight: 600; }
    .order-number { font-size: 26px; color: #ffffff; font-weight: 800; margin: 4px 0 0; }
    .content { padding: 32px; }
    .greeting { font-size: 16px; line-height: 1.6; color: #cbd5e1; margin-bottom: 24px; }
    .details-table { width: 100%; border-collapse: collapse; margin: 24px 0; background: #0f172a; border-radius: 8px; overflow: hidden; }
    .details-table th { background: #1e293b; color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; padding: 12px 16px; text-align: left; }
    .details-table td { padding: 14px 16px; border-bottom: 1px solid rgba(255,255,255,0.05); font-size: 14px; color: #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .item-desc { font-weight: 600; color: #ffffff; }
    .item-sub { font-size: 12px; color: #94a3b8; margin-top: 4px; }
    .total-box { background: rgba(56, 189, 248, 0.06); border: 1px solid rgba(56, 189, 248, 0.2); border-radius: 8px; padding: 18px 20px; margin: 24px 0; }
    .meta-grid { width: 100%; margin: 24px 0; }
    .meta-box { background: #0f172a; padding: 16px; border-radius: 8px; vertical-align: top; width: 48%; }
    .meta-title { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #94a3b8; margin-bottom: 6px; }
    .meta-val { font-size: 13px; line-height: 1.5; color: #e2e8f0; }
    .footer { background: #0f172a; padding: 24px 32px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid rgba(255,255,255,0.06); }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
    .badge-pending { background: rgba(217, 119, 6, 0.15); color: #fbbf24; border: 1px solid rgba(217, 119, 6, 0.3); }
    .pdf-badge { background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 8px; padding: 12px 16px; margin: 20px 0; font-size: 13px; color: #10b981; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <div class="brand-title">TERRAIN JEWELLERY</div>
      <div class="brand-sub">Bespoke Topographic Silver Pendants</div>
      <div class="invoice-title">Tax Invoice & Order Receipt</div>
      <div class="order-number">#ORDER-${order.id}</div>
      <div style="font-size: 12px; color: #94a3b8; margin-top: 6px;">Placed on: ${orderDate}</div>
    </div>

    <div class="content">
      <div class="greeting">
        Dear <strong>${order.customerName}</strong>,<br>
        Thank you for your order! We are delighted to begin handcrafting your bespoke topographic pendant. Below is your official purchase invoice with 1.5% CGST + 1.5% SGST tax calculation and delivery summary.
      </div>

      <div class="pdf-badge">
        📎 <strong>Official PDF Attached:</strong> Your downloadable Tax Invoice (<code>Invoice_Order_${order.id}.pdf</code>) is attached to this email and archived in your Nextcloud customer folder.
      </div>

      <!-- Line Items Table -->
      <table class="details-table">
        <thead>
          <tr>
            <th>Item Details</th>
            <th style="text-align: center;">Qty</th>
            <th style="text-align: right;">Unit Price</th>
            <th style="text-align: right;">Taxable Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <div class="item-desc">Custom Terrain Pendant (${sizeName})</div>
              <div class="item-sub">📍 Location: <strong>${order.location}</strong></div>
              <div class="item-sub">✨ Finish: <strong>${finishStyle}</strong></div>
              ${order.engraving ? `<div class="item-sub">🖋️ Engraving: <em>"${order.engraving}"</em></div>` : ''}
            </td>
            <td style="text-align: center; font-weight: 600;">${taxCalc.quantity}</td>
            <td style="text-align: right; color: #cbd5e1;">${formatPriceINR(taxCalc.unitPrice)}</td>
            <td style="text-align: right; font-weight: 700; color: #ffffff;">${formatPriceINR(taxCalc.subtotal)}</td>
          </tr>
        </tbody>
      </table>

      <!-- Grand Total Summary with CGST & SGST -->
      <div class="total-box">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="color: #94a3b8; font-size: 13px; padding-bottom: 6px;">Taxable Subtotal (${taxCalc.quantity} ${taxCalc.quantity === 1 ? 'item' : 'items'}):</td>
            <td style="text-align: right; color: #e2e8f0; font-size: 13px; padding-bottom: 6px;">${formatPriceINR(taxCalc.subtotal)}</td>
          </tr>
          <tr>
            <td style="color: #94a3b8; font-size: 13px; padding-bottom: 6px;">CGST (Central GST @ 1.5%):</td>
            <td style="text-align: right; color: #38bdf8; font-size: 13px; padding-bottom: 6px;">+ ${formatPriceINR(taxCalc.cgst)}</td>
          </tr>
          <tr>
            <td style="color: #94a3b8; font-size: 13px; padding-bottom: 6px;">SGST (State GST @ 1.5%):</td>
            <td style="text-align: right; color: #38bdf8; font-size: 13px; padding-bottom: 6px;">+ ${formatPriceINR(taxCalc.sgst)}</td>
          </tr>
          <tr>
            <td style="color: #94a3b8; font-size: 13px; padding-bottom: 6px;">Insured Express Shipping:</td>
            <td style="text-align: right; color: #10b981; font-size: 13px; padding-bottom: 6px;">FREE (₹0)</td>
          </tr>
          <tr style="border-top: 1px solid rgba(255,255,255,0.1);">
            <td style="color: #ffffff; font-size: 16px; font-weight: 700; padding-top: 10px;">Total Amount Payable:</td>
            <td style="text-align: right; color: #38bdf8; font-size: 20px; font-weight: 800; padding-top: 10px;">${formatPriceINR(taxCalc.total)}</td>
          </tr>
        </table>
      </div>

      <!-- Shipping and Payment Details -->
      <table class="meta-grid" style="border-collapse: separate; border-spacing: 12px 0; margin-left: -12px; margin-right: -12px;">
        <tr>
          <td class="meta-box">
            <div class="meta-title">📦 Shipping Destination</div>
            <div class="meta-val">
              <strong>${order.customerName}</strong><br>
              ${fullAddress || 'Address on file'}<br>
              📞 ${order.customerPhone || 'Not provided'}
            </div>
          </td>
          <td class="meta-box">
            <div class="meta-title">💳 Payment Method</div>
            <div class="meta-val">
              <strong>${paymentLabel}</strong><br>
              Status: <span class="badge badge-pending">${order.paymentStatus || 'PENDING'}</span><br>
              ${order.paymentType === 'COD' ? '<small style="color: #94a3b8;">Payable upon courier delivery</small>' : '<small style="color: #10b981;">Online Verification</small>'}
            </div>
          </td>
        </tr>
      </table>

      <div style="background: rgba(255,255,255,0.03); border-radius: 8px; padding: 14px 18px; font-size: 13px; color: #94a3b8; line-height: 1.5; margin-top: 20px;">
        💡 <strong>Live Workshop Sync:</strong> As each piece is individually cast from 3D topographic data, production takes 10 to 14 days. You will receive real-time email notifications whenever your order status advances on our workshop Kanban board.
      </div>
    </div>

    <div class="footer">
      <div>Terrain Jewellery — Crafted with precision & devotion</div>
      <div style="margin-top: 6px;">Questions? Contact us at support@terrainjewellery.com</div>
      <div style="margin-top: 4px; font-size: 11px; color: #475569;">Order ID: #${order.id} • Nextcloud Deck & Storage Sync</div>
    </div>
  </div>
</body>
</html>
    `;

    const mailOptions = {
      from: FROM_EMAIL,
      to: order.customerEmail,
      subject: `✨ Invoice & Order Confirmation #${order.id} | Terrain Jewellery`,
      text: `Thank you for your order #${order.id} at Terrain Jewellery! Total Amount: ${formatPriceINR(taxCalc.total)} (incl. 1.5% CGST & 1.5% SGST) for ${taxCalc.quantity}x ${order.location} pendant. Status: ${order.status}`,
      html: htmlContent,
      attachments: pdfBuffer ? [
        {
          filename: `Invoice_Order_${order.id}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ] : [],
    };

    const info = await transporter.sendMail(mailOptions);

    console.log(`  📧 Invoice sent to ${order.customerEmail} for Order #${order.id} (messageId: ${info.messageId})`);
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`  🔗 Ethereal Invoice Preview URL: ${previewUrl}`);
    }

    return info;
  } catch (err) {
    console.error(`  ❌ Failed to send order invoice email for Order #${order?.id}:`, err.message);
  }
}

/**
 * Sends a notification email to the customer when the order status changes on Nextcloud Deck / Kanban board.
 * - For intermediate statuses (PENDING, CONFIRMED, IN_PRODUCTION, SHIPPED, CANCELLED):
 *   Sends ONLY the current status update. NO billing tables or attached invoices are included.
 * - When status is DELIVERED:
 *   Sends the official delivery notification, attaches the Tax Invoice PDF, and displays the direct Nextcloud URL
 *   where the invoice is securely archived.
 */
async function sendOrderStatusEmail(order, previousStatus, newStatus, nextcloudInvoiceUrl = null) {
  if (!order || !order.customerEmail) return;

  const orderId = order.id;
  const dedupeKey = `${orderId}:${newStatus}`;

  // Prevent sending duplicate emails for the same status within 30 seconds
  const now = Date.now();
  if (_lastNotifiedStatus.has(dedupeKey)) {
    const lastTime = _lastNotifiedStatus.get(dedupeKey);
    if (now - lastTime < 30000) {
      return; // Skip duplicate notification
    }
  }
  _lastNotifiedStatus.set(dedupeKey, now);

  try {
    const transporter = await getTransporter();
    const meta = STATUS_META[newStatus] || {
      title: `Status: ${newStatus}`,
      badge: newStatus,
      color: '#38bdf8',
      bgColor: '#e0f2fe',
      description: `Your order status has been updated to ${newStatus}.`,
    };

    let quantity = 1;
    if (order.quantity) {
      quantity = parseInt(order.quantity, 10);
    } else if (order.notes) {
      const match = String(order.notes).match(/Quantity:\s*(\d+)/i);
      if (match) quantity = parseInt(match[1], 10);
    }
    quantity = Math.max(1, quantity || 1);

    const isDelivered = (newStatus === 'DELIVERED');
    let attachments = [];
    let invoiceUrl = nextcloudInvoiceUrl;

    // Only for DELIVERED: attach PDF invoice and fetch Nextcloud share link
    if (isDelivered) {
      try {
        const pdfBuffer = await generateInvoicePdfBuffer(order);
        attachments.push({
          filename: `Invoice_Order_${order.id}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        });
        console.log(`  📎 Attached Invoice PDF to DELIVERED email for Order #${order.id}`);
      } catch (pdfErr) {
        console.warn(`  ⚠️ Could not generate PDF invoice for DELIVERED email:`, pdfErr.message);
      }

      if (!invoiceUrl) {
        try {
          const { getOrCreateInvoiceShareUrl } = require('./nextcloud');
          invoiceUrl = await getOrCreateInvoiceShareUrl(order);
        } catch (ncErr) {
          console.warn('  ⚠️ Could not fetch Nextcloud share URL for invoice:', ncErr.message);
        }
      }

      if (!invoiceUrl) {
        const cleanEmail = (order.customerEmail || 'user').replace(/[^a-zA-Z0-9_]/g, '_');
        const userFolder = order.userId ? `User_${order.userId}_${cleanEmail}` : `Customer_${cleanEmail}`;
        invoiceUrl = `http://localhost:8080/index.php/apps/files/files?dir=/Customer_Orders/${encodeURIComponent(userFolder)}`;
      }
    }

    const unitPrice = order.product?.priceInr || Math.round((order.totalInr || 0) / 1.03 / quantity);
    const taxCalc = calculateOrderTaxes(unitPrice, quantity);

    let htmlContent = '';
    let emailSubject = '';
    let emailPlainText = '';

    if (!isDelivered) {
      // ─────────────────────────────────────────────────────────────────────────────
      // Pure Status Update Email (Intermediate Milestones)
      // Contains ONLY the status notification. NO invoices or billing tables.
      // ─────────────────────────────────────────────────────────────────────────────
      emailSubject = `✨ Order #${order.id} Status: ${meta.badge} | Terrain Jewellery`;
      emailPlainText = `Hello ${order.customerName},\n\nYour order #${order.id} status is now: ${meta.badge}.\n${meta.description}\n\nOrder ID: #${order.id}\nItem: ${order.product?.sizeLabel || 'Custom Pendant'} (${order.location})\nStatus: ${meta.badge}\n\nOur workshop will continue updating you at each step. Your official tax invoice will be sent upon delivery.`;

      htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Order #${order.id} Status: ${meta.badge} — Terrain Jewellery</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0b0f17; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e2e8f0; }
    .wrapper { max-width: 600px; margin: 30px auto; background-color: #111827; border-radius: 12px; overflow: hidden; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 10px 35px rgba(0,0,0,0.5); }
    .header { background: #0f172a; padding: 32px 28px 24px; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.08); }
    .brand-title { font-size: 20px; letter-spacing: 4px; text-transform: uppercase; color: #f8fafc; font-weight: 700; margin: 0; }
    .brand-sub { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #94a3b8; margin-top: 4px; }
    .content { padding: 28px; }
    .status-banner { margin: 20px 0; padding: 20px 22px; background: rgba(255,255,255,0.03); border-radius: 10px; border-left: 4px solid ${meta.color}; }
    .status-pill { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: ${meta.color}; background: rgba(255,255,200,0.06); border: 1px solid ${meta.color}; margin-bottom: 8px; }
    .status-heading { font-size: 20px; font-weight: 800; color: #ffffff; margin: 0 0 6px; }
    .status-desc { font-size: 14px; line-height: 1.6; color: #cbd5e1; margin: 0; }
    .info-card { background: #0f172a; border-radius: 8px; padding: 18px 20px; margin-top: 20px; border: 1px solid rgba(255,255,255,0.06); }
    .info-title { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #94a3b8; margin-bottom: 12px; font-weight: 700; }
    .info-table { width: 100%; border-collapse: collapse; font-size: 14px; }
    .info-table td { padding: 6px 0; }
    .info-label { color: #94a3b8; }
    .info-val { text-align: right; color: #e2e8f0; font-weight: 500; }
    .footer { background: #0f172a; padding: 20px 28px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid rgba(255,255,255,0.06); }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <div class="brand-title">TERRAIN JEWELLERY</div>
      <div class="brand-sub">Workshop Status Notification</div>
    </div>

    <div class="content">
      <p style="font-size: 15px; color: #e2e8f0; margin-top: 0;">
        Hello <strong>${order.customerName}</strong>,
      </p>
      <p style="font-size: 14px; color: #94a3b8; line-height: 1.6;">
        Here is the latest live milestone update for your bespoke order:
      </p>

      <div class="status-banner">
        <div class="status-pill">${meta.badge}</div>
        <div class="status-heading">${meta.title}</div>
        <div class="status-desc">${meta.description}</div>
      </div>

      <div class="info-card">
        <div class="info-title">Order Reference</div>
        <table class="info-table">
          <tr>
            <td class="info-label">Order Number:</td>
            <td class="info-val">#ORDER-${order.id}</td>
          </tr>
          <tr>
            <td class="info-label">Pendant:</td>
            <td class="info-val">${order.product?.sizeLabel || 'Custom Size'} (${order.location})</td>
          </tr>
          <tr>
            <td class="info-label">Quantity:</td>
            <td class="info-val">${quantity} piece${quantity > 1 ? 's' : ''}</td>
          </tr>
          <tr>
            <td class="info-label">Current Status:</td>
            <td class="info-val" style="color: ${meta.color}; font-weight: 700;">${meta.badge}</td>
          </tr>
        </table>
      </div>

      <p style="font-size: 13px; color: #64748b; line-height: 1.6; margin-top: 24px;">
        💡 <em>Our workshop will continue to notify you at each milestone of crafting and dispatch. Your official Tax Invoice will be emailed to you with your Nextcloud storage link upon delivery.</em>
      </p>
    </div>

    <div class="footer">
      <div>Terrain Jewellery Workshop • Live Order Status Tracking</div>
      <div style="margin-top: 4px; font-size: 11px;">If you have any questions, simply reply to this email.</div>
    </div>
  </div>
</body>
</html>
      `;
    } else {
      // ─────────────────────────────────────────────────────────────────────────────
      // DELIVERED Status Email (With PDF Invoice Attached & Nextcloud URL Link)
      // ─────────────────────────────────────────────────────────────────────────────
      emailSubject = `🎁 Delivered! Your Official Tax Invoice #${order.id} | Terrain Jewellery`;
      emailPlainText = `Hello ${order.customerName},\n\nYour bespoke topographic pendant has been successfully DELIVERED!\n\nYour official Tax Invoice PDF is attached to this email and archived in Nextcloud.\nNextcloud Stored Invoice URL: ${invoiceUrl}\n\nOrder #${order.id} Summary:\n- Item: ${order.product?.sizeLabel || 'Custom Size'} (${order.location})\n- Quantity: ${quantity}\n- Subtotal: ${formatPriceINR(taxCalc.subtotal)}\n- CGST (1.5%): ${formatPriceINR(taxCalc.cgst)}\n- SGST (1.5%): ${formatPriceINR(taxCalc.sgst)}\n- Total Paid: ${formatPriceINR(taxCalc.total)}\n\nThank you for choosing Terrain Jewellery!`;

      htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Delivered & Official Tax Invoice #${order.id} — Terrain Jewellery</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0b0f17; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e2e8f0; }
    .wrapper { max-width: 620px; margin: 30px auto; background-color: #111827; border-radius: 12px; overflow: hidden; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 10px 35px rgba(0,0,0,0.5); }
    .header { background: linear-gradient(135deg, #064e3b 0%, #0f172a 100%); padding: 36px 32px 28px; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.08); }
    .brand-title { font-size: 22px; letter-spacing: 4px; text-transform: uppercase; color: #f8fafc; font-weight: 700; margin: 0; }
    .brand-sub { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #6ee7b7; margin-top: 4px; }
    .content { padding: 32px; }
    .status-banner { margin: 20px 0; padding: 20px 22px; background: rgba(16, 185, 129, 0.08); border-radius: 10px; border-left: 4px solid #10b981; }
    .status-pill { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #10b981; background: rgba(16, 185, 129, 0.15); border: 1px solid #10b981; margin-bottom: 8px; }
    .status-heading { font-size: 22px; font-weight: 800; color: #ffffff; margin: 0 0 6px; }
    .status-desc { font-size: 14px; line-height: 1.6; color: #cbd5e1; margin: 0; }
    .pdf-alert-box { background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 8px; padding: 14px 18px; margin: 20px 0; color: #6ee7b7; font-size: 13.5px; line-height: 1.5; }
    .nextcloud-box { background: #0f172a; border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 10px; padding: 22px; margin: 24px 0; text-align: center; }
    .nc-btn { display: inline-block; background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); color: #ffffff !important; text-decoration: none; padding: 13px 28px; border-radius: 8px; font-weight: 700; font-size: 14px; letter-spacing: 0.5px; box-shadow: 0 4px 14px rgba(2, 132, 199, 0.4); margin: 12px 0 10px; }
    .summary-card { background: #0f172a; border-radius: 8px; padding: 20px; margin-top: 24px; border: 1px solid rgba(255,255,255,0.06); }
    .summary-card h4 { margin: 0 0 14px; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: #94a3b8; }
    .summary-row { display: flex; justify-content: space-between; font-size: 13.5px; margin-bottom: 8px; }
    .summary-label { color: #94a3b8; }
    .summary-val { color: #e2e8f0; font-weight: 500; }
    .footer { background: #0f172a; padding: 24px 32px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid rgba(255,255,255,0.06); }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <div class="brand-title">TERRAIN JEWELLERY</div>
      <div class="brand-sub">Order Delivered & Official Tax Invoice</div>
    </div>

    <div class="content">
      <p style="font-size: 15px; color: #e2e8f0; margin-top: 0;">
        Hello <strong>${order.customerName}</strong>,
      </p>
      <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">
        We are thrilled to announce that your bespoke topographic pendant has been safely delivered!
      </p>

      <div class="status-banner">
        <div class="status-pill">DELIVERED</div>
        <div class="status-heading">Successfully Delivered</div>
        <div class="status-desc">Your handcrafted jewellery has arrived. Your official purchase tax invoice is attached below and permanently archived in Nextcloud.</div>
      </div>

      <!-- PDF Attached Notice -->
      <div class="pdf-alert-box">
        📎 <strong>Official PDF Attached:</strong> Your downloadable Tax Invoice (<code>Invoice_Order_${order.id}.pdf</code>) is attached to this email with the complete 1.5% CGST + 1.5% SGST tax breakdown.
      </div>

      <!-- Nextcloud Storage Vault & Share URL -->
      <div class="nextcloud-box">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #38bdf8; font-weight: 700; margin-bottom: 6px;">
          ☁️ NEXTCLOUD CLOUD STORAGE VAULT
        </div>
        <div style="font-size: 13.5px; color: #e2e8f0; line-height: 1.5;">
          Your purchase invoice is permanently archived in your Nextcloud customer folder. You can view or download it anytime:
        </div>
        <div>
          <a href="${invoiceUrl}" target="_blank" class="nc-btn">
            📥 View / Download Stored Invoice on Nextcloud
          </a>
        </div>
        <div style="font-size: 12px; color: #94a3b8; word-break: break-all; margin-top: 8px;">
          Direct Nextcloud URL: <a href="${invoiceUrl}" target="_blank" style="color: #38bdf8; text-decoration: underline;">${invoiceUrl}</a>
        </div>
      </div>

      <!-- Tax & Payment Details Summary -->
      <div class="summary-card">
        <h4>Purchase & Tax Breakdown</h4>
        <div class="summary-row">
          <span class="summary-label">Order Number:</span>
          <span class="summary-val">#ORDER-${order.id}</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">Terrain Location:</span>
          <span class="summary-val">${order.location}</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">Pendant Size & Qty:</span>
          <span class="summary-val">${order.product?.sizeLabel || 'Custom'} (${quantity}x)</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">Taxable Subtotal:</span>
          <span class="summary-val">${formatPriceINR(taxCalc.subtotal)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">CGST (1.5% Central GST):</span>
          <span class="summary-val" style="color: #38bdf8;">+ ${formatPriceINR(taxCalc.cgst)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">SGST (1.5% State GST):</span>
          <span class="summary-val" style="color: #38bdf8;">+ ${formatPriceINR(taxCalc.sgst)}</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">Insured Express Delivery:</span>
          <span class="summary-val" style="color: #10b981;">FREE (₹0)</span>
        </div>
        <div class="summary-row" style="border-top: 1px solid rgba(255,255,255,0.1); padding-top: 10px; margin-top: 6px;">
          <span class="summary-label" style="color: #ffffff; font-weight: 700; font-size: 15px;">Total Amount:</span>
          <span class="summary-val" style="color: #38bdf8; font-size: 18px; font-weight: 800;">${formatPriceINR(taxCalc.total)}</span>
        </div>
        <div class="summary-row" style="margin-top: 10px; margin-bottom: 0;">
          <span class="summary-label">Delivered To:</span>
          <span class="summary-val">${[order.street, order.city, order.state, order.pincode, order.country || 'India'].filter(Boolean).join(', ') || 'Address on file'}</span>
        </div>
      </div>

      <p style="font-size: 13px; color: #94a3b8; line-height: 1.6; margin-top: 24px;">
        Thank you for choosing Terrain Jewellery! We hope your bespoke topographic pendant brings lifetime memories. If you have any feedback or care questions, our team is always here to assist.
      </p>
    </div>

    <div class="footer">
      <div>Terrain Jewellery Workshop • Nextcloud Cloud Vault Sync</div>
      <div style="margin-top: 4px; font-size: 11px;">Questions? Simply reply to this email or contact support@terrainjewellery.com</div>
    </div>
  </div>
</body>
</html>
      `;
    }

    const info = await transporter.sendMail({
      from: FROM_EMAIL,
      to: order.customerEmail,
      subject: emailSubject,
      text: emailPlainText,
      html: htmlContent,
      attachments,
    });

    console.log(`  📧 Status update email (${previousStatus || 'INIT'} → ${newStatus}) sent to ${order.customerEmail} for Order #${order.id}${isDelivered ? ' [INVOICE ATTACHED + NEXTCLOUD LINK]' : ' [STATUS ONLY]'}`);
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`  🔗 Ethereal Preview URL: ${previewUrl}`);
    }

    return info;
  } catch (err) {
    console.error(`  ❌ Failed to send status update email for Order #${order?.id}:`, err.message);
  }
}

module.exports = {
  getTransporter,
  sendOrderInvoiceEmail,
  sendOrderStatusEmail,
};
