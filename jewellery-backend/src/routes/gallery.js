// src/routes/gallery.js
// Gallery API: GET, POST, PUT, DELETE showcase pieces for website & Nextcloud Gallery Manager

const express = require('express');
const path = require('path');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');

const router = express.Router();
const prisma = new PrismaClient();

const uploadsDir = path.join(__dirname, '../../public/uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// ── GET /api/gallery — list gallery items ─────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const showAll = req.query.all === 'true';
    const where = showAll ? {} : { isActive: true };

    const items = await prisma.galleryItem.findMany({
      where,
      orderBy: { index: 'asc' },
    });
    res.json({ success: true, data: items });
  } catch (error) {
    console.error('Error fetching gallery:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch gallery' });
  }
});

// ── GET /api/gallery/:id — single gallery item ────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const item = await prisma.galleryItem.findUnique({
      where: { id: parseInt(req.params.id) },
    });
    if (!item) {
      return res.status(404).json({ success: false, error: 'Gallery item not found' });
    }
    res.json({ success: true, data: item });
  } catch (error) {
    console.error('Error fetching gallery item:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch gallery item' });
  }
});

// ── POST /api/gallery — create a new gallery item ─────────────────────────────
router.post('/', async (req, res) => {
  try {
    const { name, subtitle, index, imageUrl, bgColor, darkPendant, isActive } = req.body;

    if (!name || name.trim().length === 0) {
      return res.status(400).json({ success: false, error: 'Piece name is required' });
    }

    let finalImageUrl = null;

    if (imageUrl) {
      const trimmed = imageUrl.trim();
      if (trimmed.startsWith('data:image/')) {
        const matches = trimmed.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
        if (matches) {
          const mime = matches[1];
          const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
          const filename = `gallery_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;
          const destPath = path.join(uploadsDir, filename);
          fs.writeFileSync(destPath, Buffer.from(matches[2], 'base64'));
          finalImageUrl = `http://localhost:4000/uploads/${filename}`;
        }
      } else {
        finalImageUrl = trimmed;
      }
    }

    // Determine index display order
    let targetIndex = parseInt(index);
    if (isNaN(targetIndex) || targetIndex <= 0) {
      const count = await prisma.galleryItem.count();
      targetIndex = count + 1;
    }

    const item = await prisma.galleryItem.create({
      data: {
        name: name.trim(),
        subtitle: subtitle ? subtitle.trim() : 'Handmade terrain',
        index: targetIndex,
        imageUrl: finalImageUrl,
        bgColor: bgColor ? bgColor.trim() : '#d7d5cb',
        darkPendant: darkPendant === true || darkPendant === 'true',
        isActive: isActive !== false && isActive !== 'false',
      },
    });

    res.status(201).json({ success: true, data: item });
  } catch (error) {
    console.error('Error creating gallery item:', error);
    res.status(500).json({ success: false, error: 'Failed to create gallery item: ' + error.message });
  }
});

// ── PUT /api/gallery/:id — update a gallery item ──────────────────────────────
router.put('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { name, subtitle, index, imageUrl, bgColor, darkPendant, isActive } = req.body;

    let finalImageUrl = undefined;
    if (imageUrl !== undefined) {
      if (imageUrl && imageUrl.trim().startsWith('data:image/')) {
        const matches = imageUrl.trim().match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
        if (matches) {
          const mime = matches[1];
          const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
          const filename = `gallery_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;
          const destPath = path.join(uploadsDir, filename);
          fs.writeFileSync(destPath, Buffer.from(matches[2], 'base64'));
          finalImageUrl = `http://localhost:4000/uploads/${filename}`;
        }
      } else {
        finalImageUrl = imageUrl ? imageUrl.trim() : null;
      }
    }

    const item = await prisma.galleryItem.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(subtitle !== undefined ? { subtitle: subtitle.trim() } : {}),
        ...(index !== undefined ? { index: parseInt(index) } : {}),
        ...(finalImageUrl !== undefined ? { imageUrl: finalImageUrl } : {}),
        ...(bgColor !== undefined ? { bgColor: bgColor.trim() } : {}),
        ...(darkPendant !== undefined ? { darkPendant: darkPendant === true || darkPendant === 'true' } : {}),
        ...(isActive !== undefined ? { isActive: isActive === true || isActive === 'true' } : {}),
      },
    });

    res.json({ success: true, data: item });
  } catch (error) {
    console.error('Error updating gallery item:', error);
    res.status(500).json({ success: false, error: 'Failed to update gallery item' });
  }
});

// ── DELETE /api/gallery/:id — delete a gallery item ───────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await prisma.galleryItem.delete({
      where: { id },
    });
    res.json({ success: true, message: 'Gallery item deleted successfully' });
  } catch (error) {
    console.error('Error deleting gallery item:', error);
    res.status(500).json({ success: false, error: 'Failed to delete gallery item' });
  }
});

module.exports = router;
