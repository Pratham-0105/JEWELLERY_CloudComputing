// jewellery-backend/src/index.js
// Main Express server entry point

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const productsRouter = require('./routes/products');
const galleryRouter = require('./routes/gallery');
const faqRouter = require('./routes/faq');
const ordersRouter = require('./routes/orders');
const authRouter = require('./routes/auth');
const usersRouter = require('./routes/users');

const app = express();
const PORT = process.env.PORT || 4000;

const path = require('path');
const fs = require('fs');

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '../public/uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/uploads', express.static(uploadsDir));

// ── Health Check ──────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: '✨ Terrain Jewellery API is running',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/products', productsRouter);
app.use('/api/gallery', galleryRouter);
app.use('/api/faq', faqRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);

// ── 404 Handler ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
});

// ── Global Error Handler ──────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error('Server error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { syncOrdersFromDeck, syncAllUsersToNextcloud } = require('./services/nextcloud');

app.listen(PORT, () => {
  console.log('');
  console.log('  ✨ Terrain Jewellery API');
  console.log(`  🚀 Server running at http://localhost:${PORT}`);
  console.log(`  🗄️  Database: PostgreSQL via Prisma`);
  console.log('');
  console.log('  Endpoints:');
  console.log(`    GET  http://localhost:${PORT}/api/products`);
  console.log(`    GET  http://localhost:${PORT}/api/gallery`);
  console.log(`    GET  http://localhost:${PORT}/api/faq`);
  console.log(`    POST http://localhost:${PORT}/api/orders`);
  console.log('');

  // Initial Nextcloud Deck Sync & User Accounts Sync
  syncOrdersFromDeck(prisma).catch(() => {});
  syncAllUsersToNextcloud(prisma).catch(() => {});

  // 5-second background sync interval for live Deck status
  setInterval(() => {
    syncOrdersFromDeck(prisma).catch(() => {});
  }, 5000);
});
