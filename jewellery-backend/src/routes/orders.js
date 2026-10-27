// src/routes/orders.js
// POST /api/orders          — create a new pendant order
// GET  /api/orders          — list all orders (admin)
// GET  /api/orders/:id      — get single order
// PATCH /api/orders/:id/status — update order status

const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { body, validationResult } = require('express-validator');
const {
  createOrderCard,
  moveOrderCard,
  syncOrdersFromDeck,
  saveOrderDesignToNextcloud,
  saveOrderInvoicePdfToNextcloud,
  getOrCreateInvoiceShareUrl,
} = require('../services/nextcloud');
const { sendOrderInvoiceEmail, sendOrderStatusEmail } = require('../services/email');
const { calculateOrderTaxes, generateInvoicePdfBuffer } = require('../services/invoicePdf');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// ── Validation rules for creating an order ────────────────────────────────────
const orderValidation = [
  body('customerName')
    .trim()
    .notEmpty().withMessage('Customer name is required')
    .isLength({ max: 100 }).withMessage('Name must be less than 100 characters'),

  body('customerEmail')
    .trim()
    .notEmpty().withMessage('Email address is required')
    .isEmail().withMessage('Please enter a valid email address'),

  body('customerPhone')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ min: 6, max: 25 }).withMessage('Please enter a valid phone number (6-25 digits)'),

  body('location')
    .trim()
    .notEmpty().withMessage('Location is required')
    .isLength({ max: 200 }).withMessage('Location must be less than 200 characters'),

  body('productId')
    .notEmpty().withMessage('Pendant size is required')
    .isInt({ min: 1 }).withMessage('Invalid product selection'),

  body('quantity')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: 100 }).withMessage('Quantity must be between 1 and 100'),

  body('engraving')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 40 }).withMessage('Engraving must be 40 characters or less'),

  body('latitude')
    .optional({ values: 'falsy' })
    .isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),

  body('longitude')
    .optional({ values: 'falsy' })
    .isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),

  body('street')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 255 }).withMessage('Street address must be less than 255 characters'),

  body('city')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 100 }).withMessage('City must be less than 100 characters'),

  body('state')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 100 }).withMessage('State must be less than 100 characters'),

  body('pincode')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ min: 3, max: 20 }).withMessage('Please enter a valid postal code'),

  body('country')
    .optional({ values: 'falsy' })
    .trim(),

  body('paymentType')
    .optional({ values: 'falsy' })
    .trim(),

  body('mapStyle')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 100 }),

  body('mapZoom')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: 25 }),

  body('designImageUrl')
    .optional({ values: 'falsy' })
    .trim(),

  body('previewImage')
    .optional({ values: 'falsy' }),
];

// ── POST /api/orders — create order (Authenticated or Guest) ─────────────────
router.post('/', optionalAuth, orderValidation, async (req, res) => {
  // Check validation errors
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorList = errors.array().map((e) => ({ field: e.path, message: e.msg }));
    return res.status(422).json({
      success: false,
      error: errorList.map((e) => e.message).join('. '),
      errors: errorList,
    });
  }

  const {
    customerName,
    customerEmail,
    customerPhone,
    street,
    city,
    state,
    pincode,
    country,
    paymentType,
    addressId,
    location,
    latitude,
    longitude,
    engraving,
    productId,
    mapStyle,
    mapZoom,
    designImageUrl,
    previewImage,
  } = req.body;

  try {
    // Verify product exists and is active
    const product = await prisma.product.findUnique({
      where: { id: parseInt(productId) },
    });

    if (!product || !product.isActive) {
      return res.status(404).json({
        success: false,
        error: 'Selected pendant size not found or unavailable',
      });
    }

    // Resolve address if addressId provided or create address if street provided
    let resolvedAddressId = addressId ? parseInt(addressId) : null;
    let resolvedStreet = street ? street.trim() : null;
    let resolvedCity = city ? city.trim() : null;
    let resolvedState = state ? state.trim() : null;
    let resolvedPincode = pincode ? pincode.trim() : null;
    let resolvedCountry = country ? country.trim() : 'India';

    if (resolvedAddressId) {
      const existingAddr = await prisma.address.findUnique({
        where: { id: resolvedAddressId },
      });
      if (existingAddr) {
        resolvedStreet = resolvedStreet || existingAddr.street;
        resolvedCity = resolvedCity || existingAddr.city;
        resolvedState = resolvedState || existingAddr.state;
        resolvedPincode = resolvedPincode || existingAddr.pincode;
        resolvedCountry = resolvedCountry || existingAddr.country;
      }
    } else if (req.user?.id && resolvedStreet && resolvedCity) {
      try {
        const newAddr = await prisma.address.create({
          data: {
            userId: req.user.id,
            street: resolvedStreet,
            city: resolvedCity,
            state: resolvedState || '',
            pincode: resolvedPincode || '',
            country: resolvedCountry || 'India',
          },
        });
        resolvedAddressId = newAddr.id;
      } catch (addrErr) {
        console.warn('Could not auto-save address to user book:', addrErr.message);
      }
    }

    const normPaymentType = (paymentType || 'COD').trim().toUpperCase();

    // ── Calculate quantity and total amount with 1.5% CGST + 1.5% SGST ────────
    const quantity = req.body.quantity ? Math.max(1, parseInt(req.body.quantity, 10)) : 1;
    const taxCalc = calculateOrderTaxes(product.priceInr, quantity);
    const totalAmount = taxCalc.total;

    // Create order in database, linked to authenticated user if logged in
    const order = await prisma.order.create({
      data: {
        userId: req.user?.id || null, // Linked from JWT token if logged in
        addressId: resolvedAddressId,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim().toLowerCase(),
        customerPhone: customerPhone ? customerPhone.trim() : null,
        street: resolvedStreet,
        city: resolvedCity,
        state: resolvedState,
        pincode: resolvedPincode,
        country: resolvedCountry,
        paymentType: normPaymentType,
        paymentStatus: 'PENDING',
        location: location.trim(),
        latitude: latitude ? parseFloat(latitude) : null,
        longitude: longitude ? parseFloat(longitude) : null,
        engraving: engraving ? engraving.trim() : null,
        mapStyle: mapStyle ? mapStyle.trim() : null,
        mapZoom: mapZoom ? parseInt(mapZoom) : null,
        designImageUrl: designImageUrl ? designImageUrl.trim() : null,
        previewImage: previewImage || null,
        productId: product.id,
        totalInr: totalAmount,
        notes: `Quantity: ${quantity} | Subtotal: ₹${taxCalc.subtotal} | CGST (1.5%): ₹${taxCalc.cgst} | SGST (1.5%): ₹${taxCalc.sgst} | Total: ₹${totalAmount}`,
        status: 'PENDING',
      },
      include: {
        product: {
          select: { name: true, sizeLabel: true, priceInr: true },
        },
        address: true,
      },
    });

    // Attach quantity and taxCalc properties to the order object for handlers
    order.quantity = quantity;
    order.taxCalc = taxCalc;

    // ── Generate PDF Invoice & Archive to Nextcloud (invoice email only sent on DELIVERY) ────
    generateInvoicePdfBuffer(order)
      .then(async (pdfBuffer) => {
        // Save PDF Invoice to Nextcloud under the user's specific order folder
        saveOrderInvoicePdfToNextcloud(order, pdfBuffer).catch((ncErr) => {
          console.warn('  ⚠️ Nextcloud failed to save PDF invoice:', ncErr.message);
        });
      })
      .catch((pdfErr) => {
        console.warn('  ⚠️ Could not generate invoice PDF immediately (non-fatal):', pdfErr.message);
      });

    // Send pure status notification for PENDING order placement (invoice sent only upon DELIVERED)
    sendOrderStatusEmail(order, null, 'PENDING').catch((mailErr) => {
      console.warn('  ⚠️ Nodemailer failed to send initial status email:', mailErr.message);
    });

    // ── Nextcloud Deck: create a card for this order (non-blocking) ────────────
    createOrderCard(order).then(async (cardId) => {
      if (cardId) {
        await prisma.order.update({
          where: { id: order.id },
          data:  { deckCardId: cardId },
        });
      }
    });

    // ── Nextcloud Files (WebDAV): save custom pendant map design (non-blocking)
    saveOrderDesignToNextcloud(order);

    res.status(201).json({
      success: true,
      message: 'Order placed successfully! 1.5% CGST + 1.5% SGST calculated, PDF invoice generated and stored in Nextcloud.',
      data: order,
    });
  } catch (error) {
    console.error('Error creating order in DB:', error);
    res.status(500).json({ success: false, error: 'Database error: Failed to place order' });
  }
});

// ── GET /api/orders — list all orders (admin) ─────────────────────────────────
router.get('/', async (req, res) => {
  try {
    await syncOrdersFromDeck(prisma);

    const orders = await prisma.order.findMany({
      include: {
        product: { select: { name: true, sizeLabel: true, priceInr: true } },
        address: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: orders, count: orders.length });
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch orders' });
  }
});

// ── GET /api/orders/:id — single order ───────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: parseInt(req.params.id) },
      include: {
        product: { select: { name: true, sizeLabel: true, priceInr: true } },
        address: true,
      },
    });

    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }

    res.json({ success: true, data: order });
  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch order' });
  }
});

// ── PATCH /api/orders/:id/status — update order status ───────────────────────
router.patch('/:id/status', async (req, res) => {
  const { status } = req.body;
  const validStatuses = ['PENDING', 'CONFIRMED', 'IN_PRODUCTION', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

  if (!validStatuses.includes(status)) {
    return res.status(422).json({
      success: false,
      error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
    });
  }

  try {
    // Fetch old order first (need previous status + deckCardId for Deck move)
    const existing = await prisma.order.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }

    const order = await prisma.order.update({
      where: { id: parseInt(req.params.id) },
      data: { status },
      include: {
        product: { select: { name: true, sizeLabel: true, priceInr: true } },
        address: true,
      },
    });

    // ── Nextcloud Deck: move card to new stack (non-blocking) ─────────────────
    if (existing.deckCardId) {
      moveOrderCard(existing.deckCardId, existing.status, status);
    }

    // ── Nodemailer: send status update email to customer ─────────────────────
    if (existing.status !== status) {
      (async () => {
        let shareUrl = null;
        if (status === 'DELIVERED') {
          shareUrl = await getOrCreateInvoiceShareUrl(order);
        }
        await sendOrderStatusEmail(order, existing.status, status, shareUrl);
      })().catch((err) => {
        console.warn('  ⚠️ Nodemailer status update email failed:', err.message);
      });
    }

    res.json({ success: true, data: order });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }
    res.status(500).json({ success: false, error: 'Failed to update order' });
  }
});

// ── GET /api/orders/:id/invoice — preview/download PDF invoice ────────────────
router.get('/:id/invoice', async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: parseInt(req.params.id) },
      include: {
        product: { select: { name: true, sizeLabel: true, priceInr: true } },
        address: true,
      },
    });

    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }

    const pdfBuffer = await generateInvoicePdfBuffer(order);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="Invoice_Order_${order.id}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Error generating invoice PDF:', error);
    res.status(500).json({ success: false, error: 'Failed to generate PDF invoice' });
  }
});

module.exports = router;

