const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken } = require('../middleware/auth');
const { syncOrdersFromDeck } = require('../services/nextcloud');

const router = express.Router();
const prisma = new PrismaClient();

const { calculateOrderTaxes } = require('../services/invoicePdf');

function enrichOrder(o) {
  let quantity = 1;
  if (o.quantity) {
    quantity = parseInt(o.quantity, 10);
  } else if (o.notes) {
    const match = String(o.notes).match(/Quantity:\s*(\d+)/i);
    if (match) quantity = parseInt(match[1], 10);
  }
  quantity = Math.max(1, quantity || 1);
  const unitPrice = o.product?.priceInr || Math.round((o.totalInr || 0) / 1.03 / quantity);
  const taxes = calculateOrderTaxes(unitPrice, quantity);
  const cleanEmail = (o.customerEmail || 'user').replace(/[^a-zA-Z0-9_]/g, '_');
  const userFolder = o.userId ? `User_${o.userId}_${cleanEmail}` : `Customer_${cleanEmail}`;

  return {
    ...o,
    quantity,
    unitPrice: taxes.unitPrice,
    subtotal: taxes.subtotal,
    cgst: taxes.cgst,
    sgst: taxes.sgst,
    totalAmount: taxes.total,
    userFolder,
    invoiceFilename: `order_${o.id}_invoice.pdf`,
    invoiceDownloadUrl: `/index.php/apps/customers/api/invoice/${o.id}`,
    nextcloudFolderUrl: `/index.php/apps/files/files?dir=/Customer_Orders/${encodeURIComponent(userFolder)}`,
  };
}

// ── GET /api/users/all-customers (For Nextcloud Customers App & Admin) ─────────
router.get('/all-customers', async (req, res) => {
  try {
    await syncOrdersFromDeck(prisma);

    const users = await prisma.user.findMany({
      include: {
        addresses: true,
        orders: {
          include: {
            product: { select: { name: true, sizeLabel: true, priceInr: true } },
            address: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { id: 'asc' },
    });

    // Also fetch all orders where userId is null (e.g. guest checkouts)
    const guestOrders = await prisma.order.findMany({
      where: { userId: null },
      include: {
        product: { select: { name: true, sizeLabel: true, priceInr: true } },
        address: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const userEmails = new Set(users.map((u) => (u.email || '').toLowerCase()));

    // Attach guest orders to matching registered user by email if possible
    guestOrders.forEach((o) => {
      const email = (o.customerEmail || '').toLowerCase();
      const matchedUser = users.find((u) => (u.email || '').toLowerCase() === email);
      if (matchedUser) {
        if (!matchedUser.orders.some((existing) => existing.id === o.id)) {
          matchedUser.orders.push(o);
        }
      }
    });

    const enriched = users.map((u) => {
      const rawOrders = u.orders || [];
      rawOrders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const orders = rawOrders.map(enrichOrder);
      const totalSpent = orders.reduce((sum, o) => sum + (o.totalInr || 0), 0);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        createdAt: u.createdAt,
        totalOrders: orders.length,
        totalSpent,
        addresses: u.addresses || [],
        orders,
      };
    });

    // Group any remaining unlinked guest orders into guest customer entries
    const guestMap = new Map();
    guestOrders.forEach((o) => {
      const email = (o.customerEmail || '').toLowerCase();
      if (!userEmails.has(email)) {
        if (!guestMap.has(email)) {
          guestMap.set(email, {
            id: 'guest_' + o.id,
            name: o.customerName || 'Guest Customer',
            email: o.customerEmail,
            phone: o.customerPhone || null,
            role: 'GUEST',
            createdAt: o.createdAt,
            addresses: o.street ? [{
              street: o.street,
              city: o.city,
              state: o.state,
              pincode: o.pincode,
              country: o.country || 'India',
              isDefault: true,
            }] : [],
            orders: [],
          });
        }
        const g = guestMap.get(email);
        g.orders.push(o);
      }
    });

    guestMap.forEach((g) => {
      g.orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const orders = g.orders.map(enrichOrder);
      g.orders = orders;
      g.totalOrders = orders.length;
      g.totalSpent = orders.reduce((sum, o) => sum + (o.totalInr || 0), 0);
      enriched.push(g);
    });

    res.json({ success: true, data: enriched });
  } catch (error) {
    console.error('Error fetching all customers:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch customer directory' });
  }
});

// Protect customer-specific routes below
router.use(authenticateToken);

// ── GET /api/users/me ────────────────────────────────────────────────────────
router.get('/me', async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { addresses: true },
    });
    
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });
    
    delete user.otp; // Hide sensitive data
    delete user.otpExpiry;
    
    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch profile' });
  }
});

// ── GET /api/users/my-orders ─────────────────────────────────────────────────
router.get('/my-orders', async (req, res) => {
  try {
    // Sync live order statuses from Nextcloud Deck in case admin moved cards
    await syncOrdersFromDeck(prisma);

    const orders = await prisma.order.findMany({
      where: { userId: req.user.id },
      include: { 
        product: { select: { name: true, sizeLabel: true, priceInr: true } },
        address: true
      },
      orderBy: { createdAt: 'desc' }
    });
    
    res.json({ success: true, data: orders });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch orders' });
  }
});

module.exports = router;
