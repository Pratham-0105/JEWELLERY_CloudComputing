// src/services/nextcloud.js
// Nextcloud Deck integration — auto-creates/moves cards for orders
//
// How it works:
//   1. On first call, creates a board "Jewellery Orders" with stacks matching order statuses
//   2. On new order  → creates a card in the PENDING stack
//   3. On status update → moves the card to the matching stack

const http = require('http');
const https = require('https');

// ── Config from env ────────────────────────────────────────────────────────────
const NC_URL    = (process.env.NEXTCLOUD_URL || 'http://localhost:8080').replace(/\/$/, '');
const NC_USER   = process.env.NEXTCLOUD_USER   || 'admin';
const NC_PASS   = process.env.NEXTCLOUD_PASSWORD || 'admin123';
const NC_PUBLIC_URL = (process.env.NEXTCLOUD_PUBLIC_URL || 'http://localhost:8080')
  .replace('http://nextcloud:80', 'http://localhost:8080')
  .replace('http://nextcloud', 'http://localhost:8080')
  .replace(/\/$/, '');

function formatPublicUrl(rawUrl) {
  if (!rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    const pub = new URL(NC_PUBLIC_URL);
    parsed.protocol = pub.protocol;
    parsed.hostname = pub.hostname;
    parsed.port = pub.port;
    return parsed.toString();
  } catch {
    return rawUrl.replace(/https?:\/\/[^\/]+/, NC_PUBLIC_URL);
  }
}

// Board/stack IDs are cached in memory after first setup
let _boardId  = null;
let _stackMap = {}; // { 'PENDING': stackId, 'CONFIRMED': stackId, ... }

// ── Stacks that map to order statuses ─────────────────────────────────────────
const STACK_ORDER = [
  'PENDING',
  'CONFIRMED',
  'IN_PRODUCTION',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
];

// ── Low-level HTTP helper (no external deps) ───────────────────────────────────
function deckRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const url   = new URL(`${NC_URL}${path}`);
    const auth  = Buffer.from(`${NC_USER}:${NC_PASS}`).toString('base64');
    const data  = body ? JSON.stringify(body) : null;

    const opts = {
      hostname: url.hostname,
      port:     url.port || (url.protocol === 'https:' ? 443 : 80),
      path:     url.pathname + url.search,
      method,
      headers: {
        Authorization:  `Basic ${auth}`,
        'OCS-APIREQUEST': 'true',
        Accept:          'application/json',
        ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
      },
    };

    const transport = url.protocol === 'https:' ? https : http;
    const req = transport.request(opts, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(raw);
          if (res.statusCode >= 400) {
            reject(new Error(`Deck API ${method} ${path} → HTTP ${res.statusCode}: ${raw}`));
          } else {
            resolve(parsed);
          }
        } catch {
          reject(new Error(`Deck API invalid JSON: ${raw}`));
        }
      });
    });

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

// ── Setup: find or create board + all stacks ───────────────────────────────────
async function setupBoard() {
  if (_boardId) return; // already initialised

  // 1. List existing boards
  const boards = await deckRequest('GET', '/index.php/apps/deck/api/v1.0/boards');
  let board = boards.find((b) => b.title === 'Jewellery Orders');

  // 2. Create board if missing
  if (!board) {
    board = await deckRequest('POST', '/index.php/apps/deck/api/v1.0/boards', {
      title: 'Jewellery Orders',
      color: 'c0392b', // deep red — jewellery brand colour
    });
    console.log('  🗂️  Nextcloud Deck: Created board "Jewellery Orders"');
  }

  _boardId = board.id;

  // 3. Fetch existing stacks
  const stacks = await deckRequest('GET', `/index.php/apps/deck/api/v1.0/boards/${_boardId}/stacks`);

  // 4. Create any missing stacks
  for (let i = 0; i < STACK_ORDER.length; i++) {
    const title = STACK_ORDER[i];
    let stack   = stacks.find((s) => s.title === title);

    if (!stack) {
      stack = await deckRequest('POST', `/index.php/apps/deck/api/v1.0/boards/${_boardId}/stacks`, {
        title,
        order: i,
      });
      console.log(`  🗂️  Nextcloud Deck: Created stack "${title}"`);
    }

    _stackMap[title] = stack.id;
  }

  console.log(`  ✅ Nextcloud Deck board ready (boardId=${_boardId})`);
}

// ── Attach a file to a Deck card via multipart/form-data ───────────────────────
async function attachFileToDeckCard(boardId, stackId, cardId, filename, buffer, mimeType = 'application/octet-stream') {
  try {
    const form = new FormData();
    form.append('type', 'file');
    const blob = new Blob([buffer], { type: mimeType });
    form.append('file', blob, filename);

    const url = `${NC_URL}/index.php/apps/deck/api/v1.0/boards/${boardId}/stacks/${stackId}/cards/${cardId}/attachments`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(`${NC_USER}:${NC_PASS}`).toString('base64'),
        'OCS-APIREQUEST': 'true',
      },
      body: form,
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn(`  ⚠️ Nextcloud Deck attach error for card #${cardId}: HTTP ${res.status}: ${errText}`);
      return null;
    }

    const data = await res.json();
    console.log(`  📎 Nextcloud Deck: Attached design file "${filename}" to Order #${cardId}`);
    return data;
  } catch (err) {
    console.warn(`  ⚠️ Nextcloud Deck: Failed to attach "${filename}" to card #${cardId} (non-fatal):`, err.message);
    return null;
  }
}

// ── Create a card for a new order ─────────────────────────────────────────────
async function createOrderCard(order) {
  try {
    await setupBoard();

    const stackId = _stackMap['PENDING'];
    if (!stackId) throw new Error('PENDING stack not found');

    // Due date: 14 days from now (production lead time)
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 14);

    // Build delivery address
    const addressLines = [];
    const street = order.street || order.address?.street;
    if (street) addressLines.push(street);

    const cityStateZip = [
      order.city || order.address?.city,
      order.state || order.address?.state,
      order.pincode || order.address?.pincode,
    ].filter(Boolean).join(', ');
    if (cityStateZip) addressLines.push(cityStateZip);

    const country = order.country || order.address?.country || 'India';
    if (country) addressLines.push(country);

    const deliveryAddress = addressLines.length > 0 
      ? addressLines.join('\n') 
      : (order.location || 'N/A');

    // Payment method formatting
    const paymentType = order.paymentType || 'COD';
    let paymentLabel = '💵 Cash on Delivery (COD)';
    if (paymentType === 'ONLINE_UPI' || paymentType === 'UPI') {
      paymentLabel = '⚡ UPI / Online Payment';
    } else if (paymentType === 'CARD') {
      paymentLabel = '💳 Credit / Debit Card';
    } else if (paymentType !== 'COD') {
      paymentLabel = paymentType;
    }

    // Quantity formatting
    let quantity = 1;
    if (order.quantity) {
      quantity = parseInt(order.quantity, 10);
    } else if (order.notes) {
      const match = String(order.notes).match(/Quantity:\s*(\d+)/i);
      if (match) quantity = parseInt(match[1], 10);
    }
    quantity = Math.max(1, quantity || 1);

    const unitPrice = order.product?.priceInr || Math.round(order.totalInr / quantity);

    const description =
      `### 📦 Order #${order.id}\n\n` +
      `**👤 Customer Information:**\n` +
      `- **Order ID:** #${order.id}\n` +
      `- **Name:** ${order.customerName}\n` +
      `- **Email:** ${order.customerEmail}\n` +
      `- **Phone:** ${order.customerPhone || 'Not provided'}\n\n` +
      `**📍 Delivery Address:**\n` +
      `${deliveryAddress}\n\n` +
      `**💳 Payment & Quantity Details:**\n` +
      `- **Quantity:** ${quantity} piece${quantity > 1 ? 's' : ''}\n` +
      `- **Unit Price:** ₹${unitPrice}\n` +
      `- **Total Amount:** ₹${order.totalInr}\n` +
      `- **Payment Type:** ${paymentLabel}\n` +
      `- **Payment Status:** ${order.paymentStatus || 'PENDING'}\n\n` +
      `**🎨 Bespoke Pendant Design (Interactive Map):**\n` +
      `- **Order ID Reference:** #${order.id}\n` +
      `- **Terrain Location:** ${order.location}\n` +
      (order.latitude ? `- **Coordinates:** ${order.latitude}, ${order.longitude}\n` : '') +
      `- **Surface Finish / Style:** ${order.mapStyle || 'Silver Surface Relief'}\n` +
      `- **Map Zoom Level:** ${order.mapZoom ? `${order.mapZoom}x Zoom` : '13x Zoom'}\n` +
      `- **Pendant Size:** ${order.product?.sizeLabel || order.productId}\n` +
      `- **Custom Engraving:** ${order.engraving ? `"${order.engraving}"` : 'None'}\n` +
      (order.designImageUrl ? `- **Terrain Map Tile URL:** [View High-Res Satellite/Relief Tile](${order.designImageUrl})\n` : '') +
      `- **Attached Design Files:** \`order_${order.id}_pendant_design.jpg\`, \`order_${order.id}_design.json\`\n\n` +
      `**Ordered On:** ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`;

    const payBadge = paymentType === 'COD' ? '[COD]' : `[${paymentType}]`;
    const qtyTag = quantity > 1 ? ` (${quantity}x)` : '';
    const cardTitle = `#${order.id} ${payBadge} — ${order.customerName} | ${order.location} (${order.product?.sizeLabel || ''}${qtyTag})`;


    const card = await deckRequest(
      'POST',
      `/index.php/apps/deck/api/v1.0/boards/${_boardId}/stacks/${stackId}/cards`,
      {
        title:       cardTitle,
        description,
        type:        'plain',
        order:       0,
        duedate:     dueDate.toISOString().split('T')[0],
      }
    );

    console.log(`  🗂️  Nextcloud Deck: Card created for order #${order.id} (cardId=${card.id})`);

    // ── Attach Pendant Design Files directly to the Nextcloud Deck Card ────────
    const designSpec = JSON.stringify({
      orderId: order.id,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      location: order.location,
      latitude: order.latitude,
      longitude: order.longitude,
      mapStyle: order.mapStyle || 'Silver Surface Relief',
      mapZoom: order.mapZoom || 13,
      size: order.product?.sizeLabel || `${order.productId}`,
      engraving: order.engraving,
      totalInr: order.totalInr,
      designImageUrl: order.designImageUrl,
      createdAt: order.createdAt || new Date().toISOString(),
    }, null, 2);

    // 1. Attach design spec JSON to Deck card
    attachFileToDeckCard(_boardId, stackId, card.id, `order_${order.id}_design.json`, Buffer.from(designSpec), 'application/json');

    // 2. Attach design snapshot preview or map tile to Deck card (Deck will show this as card cover)
    if (order.previewImage && order.previewImage.startsWith('data:image/')) {
      const matches = order.previewImage.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (matches) {
        const mime = matches[1];
        const ext = mime.includes('png') ? 'png' : 'jpg';
        const imgBuffer = Buffer.from(matches[2], 'base64');
        attachFileToDeckCard(_boardId, stackId, card.id, `order_${order.id}_pendant_preview.${ext}`, imgBuffer, mime);
      }
    } else if (order.designImageUrl && order.designImageUrl.startsWith('http')) {
      fetchRemoteBuffer(order.designImageUrl).then((remote) => {
        const ext = remote.contentType.includes('png') ? 'png' : 'jpg';
        attachFileToDeckCard(_boardId, stackId, card.id, `order_${order.id}_map_tile.${ext}`, remote.buffer, remote.contentType);
      }).catch((e) => {
        console.warn(`Could not attach map tile to Deck card #${card.id}:`, e.message);
      });
    }

    return card.id;
  } catch (err) {
    // Never crash the order API if Deck is unavailable
    console.warn('  ⚠️  Nextcloud Deck card creation failed (non-fatal):', err.message);
    return null;
  }
}

// ── Move card to matching stack when status changes ────────────────────────────
async function moveOrderCard(cardId, fromStatus, toStatus) {
  try {
    await setupBoard();

    const fromStackId = _stackMap[fromStatus];
    const toStackId   = _stackMap[toStatus];
    if (!fromStackId || !toStackId) throw new Error(`Stack not found: ${fromStatus} or ${toStatus}`);
    if (fromStackId === toStackId) return; // no-op

    await deckRequest(
      'PUT',
      `/index.php/apps/deck/api/v1.0/boards/${_boardId}/stacks/${fromStackId}/cards/${cardId}/reorder`,
      { stackId: toStackId, order: 0 }
    );

    console.log(`  🗂️  Nextcloud Deck: Card #${cardId} moved → ${toStatus}`);
  } catch (err) {
    console.warn('  ⚠️  Nextcloud Deck card move failed (non-fatal):', err.message);
  }
}

// ── Sync order statuses from Nextcloud Deck back to PostgreSQL ─────────────────
async function syncOrdersFromDeck(prismaClient) {
  try {
    await setupBoard();
    if (!_boardId) return;

    const stacks = await deckRequest('GET', `/index.php/apps/deck/api/v1.0/boards/${_boardId}/stacks`);
    if (!Array.isArray(stacks)) return;

    const validStatuses = ['PENDING', 'CONFIRMED', 'IN_PRODUCTION', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

    for (const stack of stacks) {
      const status = stack.title?.trim();
      if (!validStatuses.includes(status)) continue;
      if (!Array.isArray(stack.cards)) continue;

      for (const card of stack.cards) {
        let orderId = null;
        // Parse from card title e.g. "#10 [COD] — ..." or "#9 — ..."
        const titleMatch = (card.title || '').match(/#(\d+)/);
        if (titleMatch) {
          orderId = parseInt(titleMatch[1]);
        } else if (card.description) {
          const descMatch = card.description.match(/Order #(\d+)/i) || card.description.match(/Order ID:\s*#?(\d+)/i);
          if (descMatch) {
            orderId = parseInt(descMatch[1]);
          }
        }

        if (orderId && !isNaN(orderId)) {
          try {
            const existing = await prismaClient.order.findUnique({
              where: { id: orderId },
              include: {
                product: { select: { name: true, sizeLabel: true, priceInr: true } },
                address: true,
              },
            });
            if (existing) {
              if (existing.status !== status || existing.deckCardId !== card.id) {
                const prevStatus = existing.status;
                const updated = await prismaClient.order.update({
                  where: { id: orderId },
                  data: {
                    status: status,
                    deckCardId: card.id,
                  },
                  include: {
                    product: { select: { name: true, sizeLabel: true, priceInr: true } },
                    address: true,
                  },
                });
                console.log(`  🔄 Nextcloud Deck Sync: Order #${orderId} status updated (${prevStatus} → ${status})`);

                if (prevStatus !== status) {
                  try {
                    const { sendOrderStatusEmail } = require('./email');
                    let shareUrl = null;
                    if (status === 'DELIVERED') {
                      shareUrl = await getOrCreateInvoiceShareUrl(updated);
                    }
                    sendOrderStatusEmail(updated, prevStatus, status, shareUrl).catch((mErr) => {
                      console.warn(`  ⚠️ Failed to send status email for order #${orderId}:`, mErr.message);
                    });
                  } catch (mailImportErr) {
                    console.warn('  ⚠️ Could not trigger status update email:', mailImportErr.message);
                  }
                }
              }
            }
          } catch (e) {
            // Ignore single update error
          }
        }

      }
    }
  } catch (err) {
    console.warn('  ⚠️  Nextcloud Deck sync failed (non-fatal):', err.message);
  }
}

// ── Low-level general Nextcloud request helper (OCS, WebDAV, REST) ────────────
function ncRequest(method, path, body = null, isJson = true, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url   = new URL(`${NC_URL}${path}`);
    const auth  = Buffer.from(`${NC_USER}:${NC_PASS}`).toString('base64');
    let data = null;
    if (body) {
      data = (typeof body === 'string' || Buffer.isBuffer(body)) ? body : JSON.stringify(body);
    }

    const opts = {
      hostname: url.hostname,
      port:     url.port || (url.protocol === 'https:' ? 443 : 80),
      path:     url.pathname + url.search,
      method,
      headers: {
        Authorization:  `Basic ${auth}`,
        'OCS-APIREQUEST': 'true',
        ...extraHeaders,
      },
    };

    if (data) {
      if (!opts.headers['Content-Type']) {
        opts.headers['Content-Type'] = isJson ? 'application/json' : 'text/plain';
      }
      opts.headers['Content-Length'] = Buffer.byteLength(data);
    }

    const transport = url.protocol === 'https:' ? https : http;
    const req = transport.request(opts, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        if (isJson) {
          try {
            const parsed = JSON.parse(raw);
            resolve(parsed);
          } catch {
            resolve({ raw, statusCode: res.statusCode });
          }
        } else {
          resolve({ raw, statusCode: res.statusCode });
        }
      });
    });

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

// ── WebDAV Folder & File helpers ──────────────────────────────────────────────
async function ensureCustomerFolder() {
  try {
    await ncRequest('MKCOL', `/remote.php/dav/files/${NC_USER}/Customer_Logins`, null, false);
  } catch {
    // Already exists
  }
}

async function putWebdavFile(filename, content, contentType = 'application/json') {
  await ensureCustomerFolder();
  return ncRequest(
    'PUT',
    `/remote.php/dav/files/${NC_USER}/Customer_Logins/${filename}`,
    content,
    false,
    { 'Content-Type': contentType }
  );
}

// ── Provision user account in Nextcloud (OCS User Provisioning API) ───────────
async function provisionNextcloudUser(user) {
  try {
    const userid = (user.email || `user_${user.id}`).replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
    const tempPassword = `Terrain@Client${user.id}!2026`;

    const formParams = new URLSearchParams();
    formParams.append('userid', userid);
    formParams.append('password', tempPassword);
    formParams.append('displayName', user.name || user.email);
    formParams.append('email', user.email);

    const res = await ncRequest(
      'POST',
      '/ocs/v1.php/cloud/users',
      formParams.toString(),
      true,
      {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      }
    );

    // If user already exists (code 102), update profile info
    if (res?.ocs?.meta?.statuscode === 102) {
      const emailParams = new URLSearchParams();
      emailParams.append('key', 'email');
      emailParams.append('value', user.email);
      await ncRequest('PUT', `/ocs/v1.php/cloud/users/${userid}`, emailParams.toString(), true, {
        'Content-Type': 'application/x-www-form-urlencoded',
      });

      const nameParams = new URLSearchParams();
      nameParams.append('key', 'displayname');
      nameParams.append('value', user.name || user.email);
      await ncRequest('PUT', `/ocs/v1.php/cloud/users/${userid}`, nameParams.toString(), true, {
        'Content-Type': 'application/x-www-form-urlencoded',
      });
    }

    console.log(`  👤 Nextcloud OCS: Account synchronized for ${user.email} (userid=${userid})`);
    return userid;
  } catch (err) {
    console.warn(`  ⚠️ Nextcloud user provisioning failed for ${user.email} (non-fatal):`, err.message);
    return null;
  }
}

// ── Save user login info & session to Nextcloud Files & Users ─────────────────
async function saveUserToNextcloud(user, authMethod = 'PASSWORD', prismaInstance = null) {
  try {
    if (!user || !user.email) return;

    // 1. Provision user in Nextcloud
    await provisionNextcloudUser(user);

    // 2. Prepare user record
    const userPayload = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone || null,
      role: user.role || 'CUSTOMER',
      authMethod,
      registeredAt: user.createdAt || new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
      nextcloudUsername: user.email.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase(),
    };

    // 3. Save individual user JSON to Nextcloud Files: /Customer_Logins/user_<id>.json
    const userFilename = `user_${user.id}_${user.email.replace(/[^a-zA-Z0-9]/g, '_')}.json`;
    await putWebdavFile(userFilename, JSON.stringify(userPayload, null, 2));

    console.log(`  📁 Saved client login details to Nextcloud: Customer_Logins/${userFilename}`);

    // 4. Update master directory files if prisma is provided
    if (prismaInstance) {
      await syncAllUsersToNextcloud(prismaInstance);
    }
  } catch (err) {
    console.warn('  ⚠️ Failed to save user info to Nextcloud (non-fatal):', err.message);
  }
}

// ── Sync all users from DB to Nextcloud directory & directory files ───────────
async function syncAllUsersToNextcloud(prismaClient) {
  try {
    const users = await prismaClient.user.findMany({
      include: {
        _count: { select: { orders: true } },
      },
      orderBy: { id: 'asc' },
    });

    if (!users || users.length === 0) return;

    await ensureCustomerFolder();

    const accountsList = [];

    let markdown = `# 👥 Terrain Jewellery — Client Accounts & Login Directory\n\n`;
    markdown += `*Automatically synchronized with Terrain Jewellery E-Commerce Database*\n\n`;
    markdown += `**Total Registered Customers:** ${users.length}\n\n`;
    markdown += `**Last Sync:** ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}\n\n`;
    markdown += `| ID | Client Name | Email | Phone | Role | Orders Placed | Nextcloud User |\n`;
    markdown += `| :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n`;

    for (const u of users) {
      await provisionNextcloudUser(u);

      const username = (u.email || '').replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
      const userRecord = {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone || null,
        role: u.role,
        registeredAt: u.createdAt,
        totalOrders: u._count?.orders || 0,
        nextcloudUsername: username,
      };
      accountsList.push(userRecord);

      markdown += `| #${u.id} | **${u.name}** | \`${u.email}\` | ${u.phone || '—'} | ${u.role} | ${u._count?.orders || 0} order(s) | \`${username}\` |\n`;

      const userFilename = `user_${u.id}_${u.email.replace(/[^a-zA-Z0-9]/g, '_')}.json`;
      await putWebdavFile(userFilename, JSON.stringify(userRecord, null, 2));
    }

    markdown += `\n\n---\n*Files stored in Nextcloud WebDAV under \`/Customer_Logins/\`*`;

    // Save master directory JSON and Markdown
    await putWebdavFile('customer_accounts.json', JSON.stringify({
      totalUsers: accountsList.length,
      lastUpdated: new Date().toISOString(),
      users: accountsList,
    }, null, 2));

    await putWebdavFile('CUSTOMER_DIRECTORY.md', markdown, 'text/markdown');

    console.log(`  ✅ Synced ${users.length} client login accounts to Nextcloud (Customer_Logins/)`);
  } catch (err) {
    console.warn('  ⚠️ Failed to sync users to Nextcloud (non-fatal):', err.message);
  }
}

// ── Pendant Design Storage in Nextcloud Files (WebDAV) ────────────────────────
async function ensureDesignsFolder() {
  try {
    await ncRequest('MKCOL', `/remote.php/dav/files/${NC_USER}/Pendant_Designs`, null, false);
  } catch {
    // Directory already exists
  }
}

function fetchRemoteBuffer(urlStr) {
  return new Promise((resolve, reject) => {
    try {
      const url = new URL(urlStr);
      const transport = url.protocol === 'https:' ? https : http;
      transport.get(urlStr, (res) => {
        if (res.statusCode >= 400) {
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const chunks = [];
        res.on('data', (d) => chunks.push(d));
        res.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType: res.headers['content-type'] || 'image/jpeg' }));
      }).on('error', reject);
    } catch (e) {
      reject(e);
    }
  });
}

async function saveOrderDesignToNextcloud(order) {
  try {
    await ensureDesignsFolder();

    const designMeta = {
      orderId: order.id,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      location: order.location,
      latitude: order.latitude,
      longitude: order.longitude,
      mapStyle: order.mapStyle || 'Silver Surface Relief',
      mapZoom: order.mapZoom || 13,
      sizeLabel: order.product?.sizeLabel || `${order.productId}`,
      engraving: order.engraving || null,
      totalInr: order.totalInr,
      designImageUrl: order.designImageUrl || null,
      orderedAt: order.createdAt || new Date().toISOString(),
    };

    // 1. Save JSON metadata to Nextcloud WebDAV
    await ncRequest(
      'PUT',
      `/remote.php/dav/files/${NC_USER}/Pendant_Designs/order_${order.id}_design.json`,
      JSON.stringify(designMeta, null, 2),
      false,
      { 'Content-Type': 'application/json' }
    );

    // 2. If previewImage base64 is present, save the binary image
    if (order.previewImage && order.previewImage.startsWith('data:image/')) {
      const matches = order.previewImage.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (matches) {
        const mime = matches[1];
        const ext = mime.includes('png') ? 'png' : 'jpg';
        const imgBuffer = Buffer.from(matches[2], 'base64');
        await ncRequest(
          'PUT',
          `/remote.php/dav/files/${NC_USER}/Pendant_Designs/order_${order.id}_preview.${ext}`,
          imgBuffer,
          false,
          { 'Content-Type': mime }
        );
        console.log(`  🎨 Saved pendant snapshot preview to Nextcloud: Pendant_Designs/order_${order.id}_preview.${ext}`);
      }
    }

    // 3. If designImageUrl is a remote URL, download and save the map tile
    if (order.designImageUrl && order.designImageUrl.startsWith('http')) {
      try {
        const remote = await fetchRemoteBuffer(order.designImageUrl);
        const ext = remote.contentType.includes('png') ? 'png' : 'jpg';
        await ncRequest(
          'PUT',
          `/remote.php/dav/files/${NC_USER}/Pendant_Designs/order_${order.id}_map_tile.${ext}`,
          remote.buffer,
          false,
          { 'Content-Type': remote.contentType }
        );
        console.log(`  🗺️ Saved terrain tile to Nextcloud: Pendant_Designs/order_${order.id}_map_tile.${ext}`);
      } catch (tileErr) {
        console.warn(`  ⚠️ Could not download map tile for order #${order.id} (non-fatal):`, tileErr.message);
      }
    }

    console.log(`  ✅ Successfully saved custom pendant design for Order #${order.id} to Nextcloud (Pendant_Designs/)`);
  } catch (err) {
    console.warn(`  ⚠️ Failed to save order design to Nextcloud for #${order.id} (non-fatal):`, err.message);
  }
}

// ── WebDAV Customer Orders & PDF Invoices ─────────────────────────────────────
async function ensureCustomerOrdersFolder(userFolder = null) {
  try {
    await ncRequest('MKCOL', `/remote.php/dav/files/${NC_USER}/Customer_Orders`, null, false);
  } catch {
    // Already exists
  }

  if (userFolder) {
    try {
      await ncRequest('MKCOL', `/remote.php/dav/files/${NC_USER}/Customer_Orders/${userFolder}`, null, false);
    } catch {
      // Already exists
    }
  }
}

/**
 * Saves generated PDF invoice and order summary JSON to the customer's orders folder in Nextcloud WebDAV,
 * and attaches the PDF to the order's Nextcloud Deck Kanban card.
 */
async function saveOrderInvoicePdfToNextcloud(order, pdfBuffer = null) {
  try {
    if (!pdfBuffer) {
      const { generateInvoicePdfBuffer } = require('./invoicePdf');
      pdfBuffer = await generateInvoicePdfBuffer(order);
    }

    const cleanEmail = (order.customerEmail || 'user').replace(/[^a-zA-Z0-9_]/g, '_');
    const userFolder = order.userId 
      ? `User_${order.userId}_${cleanEmail}` 
      : `Customer_${cleanEmail}`;

    await ensureCustomerOrdersFolder(userFolder);

    // 1. Upload PDF invoice to user's order folder
    const pdfFilename = `order_${order.id}_invoice.pdf`;
    await ncRequest(
      'PUT',
      `/remote.php/dav/files/${NC_USER}/Customer_Orders/${userFolder}/${pdfFilename}`,
      pdfBuffer,
      false,
      { 'Content-Type': 'application/pdf' }
    );
    console.log(`  📁 Saved PDF Invoice to Nextcloud: Customer_Orders/${userFolder}/${pdfFilename}`);

    // 2. Also save order JSON summary with CGST 1.5% + SGST 1.5%
    const { calculateOrderTaxes } = require('./invoicePdf');
    let quantity = 1;
    if (order.quantity) {
      quantity = parseInt(order.quantity, 10);
    } else if (order.notes) {
      const match = String(order.notes).match(/Quantity:\s*(\d+)/i);
      if (match) quantity = parseInt(match[1], 10);
    }
    const unitPrice = order.product?.priceInr || Math.round((order.totalInr || 0) / 1.03 / quantity);
    const taxCalc = calculateOrderTaxes(unitPrice, quantity);

    const summaryData = {
      orderId: order.id,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      location: order.location,
      pendantSize: order.product?.sizeLabel || `${order.productId}`,
      quantity: taxCalc.quantity,
      unitPriceInr: taxCalc.unitPrice,
      taxableSubtotalInr: taxCalc.subtotal,
      cgstInr: taxCalc.cgst, // 1.5% CGST
      sgstInr: taxCalc.sgst, // 1.5% SGST
      totalInr: taxCalc.total,
      shipping: 'FREE',
      paymentType: order.paymentType,
      paymentStatus: order.paymentStatus,
      status: order.status,
      shippingAddress: {
        street: order.street,
        city: order.city,
        state: order.state,
        pincode: order.pincode,
        country: order.country,
      },
      invoiceFile: pdfFilename,
      createdAt: order.createdAt || new Date().toISOString(),
    };

    await ncRequest(
      'PUT',
      `/remote.php/dav/files/${NC_USER}/Customer_Orders/${userFolder}/order_${order.id}_summary.json`,
      JSON.stringify(summaryData, null, 2),
      false,
      { 'Content-Type': 'application/json' }
    );

    // 3. If Deck card exists, attach PDF to card
    if (order.deckCardId && _boardId) {
      const stackId = _stackMap[order.status] || _stackMap['PENDING'];
      if (stackId) {
        await attachFileToDeckCard(_boardId, stackId, order.deckCardId, pdfFilename, pdfBuffer, 'application/pdf');
      }
    }

    const shareUrl = await getOrCreateInvoiceShareUrl(order);

    return {
      success: true,
      userFolder,
      shareUrl,
      path: `/Customer_Orders/${userFolder}/${pdfFilename}`,
    };
  } catch (err) {
    console.warn(`  ⚠️ Failed to save PDF Invoice to Nextcloud (Order #${order?.id}):`, err.message);
    return null;
  }
}

/**
 * Gets or creates a public Nextcloud share URL for an order's stored invoice PDF.
 */
async function getOrCreateInvoiceShareUrl(order) {
  try {
    const cleanEmail = (order.customerEmail || 'user').replace(/[^a-zA-Z0-9_]/g, '_');
    const userFolder = order.userId 
      ? `User_${order.userId}_${cleanEmail}` 
      : `Customer_${cleanEmail}`;
    const pdfFilename = `order_${order.id}_invoice.pdf`;
    const relPath = `/Customer_Orders/${userFolder}/${pdfFilename}`;

    // 1. Check existing shares
    const existing = await ncRequest('GET', `/ocs/v2.php/apps/files_sharing/api/v1/shares?path=${encodeURIComponent(relPath)}&reshares=true`, null, true);
    const shares = existing?.ocs?.data;
    if (Array.isArray(shares) && shares.length > 0 && shares[0].url) {
      return formatPublicUrl(shares[0].url);
    }

    // 2. Create new public link share
    const params = new URLSearchParams();
    params.append('path', relPath);
    params.append('shareType', '3'); // 3 = public link
    params.append('permissions', '1'); // 1 = read-only

    const created = await ncRequest(
      'POST',
      '/ocs/v2.php/apps/files_sharing/api/v1/shares',
      params.toString(),
      true,
      { 'Content-Type': 'application/x-www-form-urlencoded' }
    );

    if (created?.ocs?.data?.url) {
      return formatPublicUrl(created.ocs.data.url);
    }
  } catch (err) {
    console.warn('  ⚠️ Could not generate Nextcloud share URL:', err.message);
  }

  const cleanEmail = (order.customerEmail || 'user').replace(/[^a-zA-Z0-9_]/g, '_');
  const userFolder = order.userId ? `User_${order.userId}_${cleanEmail}` : `Customer_${cleanEmail}`;
  return `${NC_PUBLIC_URL}/index.php/apps/files/files?dir=/Customer_Orders/${encodeURIComponent(userFolder)}`;
}

module.exports = {
  createOrderCard,
  moveOrderCard,
  syncOrdersFromDeck,
  saveUserToNextcloud,
  syncAllUsersToNextcloud,
  saveOrderDesignToNextcloud,
  saveOrderInvoicePdfToNextcloud,
  getOrCreateInvoiceShareUrl,
  ensureCustomerOrdersFolder,
};



