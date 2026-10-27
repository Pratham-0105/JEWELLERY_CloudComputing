// js/main.js — Nextcloud Customers App Client Logic
document.addEventListener('DOMContentLoaded', function() {
  const dataEl = document.getElementById('customers-data');
  if (!dataEl) return;

  let allCustomers = [];
  try {
    allCustomers = JSON.parse(dataEl.textContent) || [];
  } catch (e) {
    console.error('Failed to parse customers data JSON:', e);
  }

  let selectedCustomerId = allCustomers.length > 0 ? allCustomers[0].id : null;

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function updateMetrics(list) {
    document.getElementById('stat-total-clients').textContent = list.length;
    let totalOrders = 0;
    let totalRevenue = 0;
    list.forEach(c => {
      totalOrders += (c.totalOrders || (c.orders ? c.orders.length : 0));
      totalRevenue += (c.totalSpent || 0);
    });
    document.getElementById('stat-total-orders').textContent = totalOrders;
    document.getElementById('stat-total-revenue').textContent = '₹' + totalRevenue.toLocaleString('en-IN');
  }

  function renderSidebar(customersToRender) {
    const container = document.getElementById('customers-list-container');
    if (!container) return;
    container.innerHTML = '';

    if (customersToRender.length === 0) {
      container.innerHTML = '<div style="padding: 24px; text-align: center; color: #64748b; font-size: 13px;">No clients found matching search.</div>';
      return;
    }

    customersToRender.forEach(c => {
      const card = document.createElement('div');
      card.className = 'customer-card-item' + (c.id === selectedCustomerId ? ' active' : '');
      
      const initials = (c.name || c.email || 'U').split(' ').map(p => p[0]).join('').substring(0, 2).toUpperCase();
      const orderCount = c.orders ? c.orders.length : (c.totalOrders || 0);

      card.innerHTML = `
        <div class="customer-avatar">${initials}</div>
        <div class="customer-item-info">
          <div class="customer-item-name">${escapeHtml(c.name || 'Client #' + c.id)}</div>
          <div class="customer-item-email">${escapeHtml(c.email)}</div>
        </div>
        <div class="customer-item-badge">${orderCount} ${orderCount === 1 ? 'Order' : 'Orders'}</div>
      `;

      card.onclick = () => {
        selectedCustomerId = c.id;
        renderSidebar(customersToRender);
        renderDetail(c);
      };

      container.appendChild(card);
    });
  }

  function renderDetail(customer) {
    const emptyState = document.getElementById('empty-state');
    const detailContent = document.getElementById('detail-content');
    if (!customer) {
      if (emptyState) emptyState.style.display = 'flex';
      if (detailContent) detailContent.style.display = 'none';
      return;
    }

    if (emptyState) emptyState.style.display = 'none';
    if (detailContent) detailContent.style.display = 'block';

    const initials = (customer.name || customer.email || 'U').split(' ').map(p => p[0]).join('').substring(0, 2).toUpperCase();
    const ncUsername = (customer.email || '').replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();

    document.getElementById('detail-avatar').textContent = initials;
    document.getElementById('detail-name').textContent = customer.name || 'Client #' + customer.id;
    document.getElementById('detail-email').textContent = customer.email;
    document.getElementById('detail-phone').textContent = customer.phone || 'Phone: Not provided';
    document.getElementById('detail-nc-user').textContent = 'Nextcloud: @' + ncUsername;
    document.getElementById('detail-joined').textContent = 'Joined: ' + (customer.createdAt ? new Date(customer.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recently');
    document.getElementById('detail-total-spent').textContent = '₹' + (customer.totalSpent || 0).toLocaleString('en-IN');
    
    const orders = customer.orders || [];
    document.getElementById('detail-order-count').textContent = orders.length + (orders.length === 1 ? ' Order' : ' Orders');

    // Saved Addresses
    const addrContainer = document.getElementById('detail-addresses-list');
    addrContainer.innerHTML = '';
    const addresses = customer.addresses || [];
    if (addresses.length === 0) {
      addrContainer.innerHTML = '<div style="color: #64748b; font-size: 13px;">No saved shipping addresses in address book.</div>';
    } else {
      addresses.forEach(a => {
        const item = document.createElement('div');
        item.className = 'subgrid-card';
        item.innerHTML = `
          <div class="subgrid-card-label">${a.isDefault ? '🌟 Default Delivery Destination' : '📍 Shipping Destination'}</div>
          <div>${escapeHtml(a.street)}</div>
          <div style="color: #94a3b8;">${escapeHtml(a.city)}, ${escapeHtml(a.state || '')} - ${escapeHtml(a.pincode)}</div>
          <div style="color: #64748b; font-size: 11px;">${escapeHtml(a.country || 'India')}</div>
        `;
        addrContainer.appendChild(item);
      });
    }

    // Orders & Bespoke Map Designs
    const ordersContainer = document.getElementById('detail-orders-list');
    ordersContainer.innerHTML = '';

    if (orders.length === 0) {
      ordersContainer.innerHTML = '<div class="subgrid-card" style="text-align: center; color: #64748b; padding: 24px;">No bespoke pendant orders placed yet.</div>';
    } else {
      orders.forEach(o => {
        const orderCard = document.createElement('div');
        orderCard.className = 'order-card-box';

        const isCancelled = o.status === 'CANCELLED';
        const isDelivered = o.status === 'DELIVERED';
        const statusColor = isCancelled ? '#fca5a5' : isDelivered ? '#6ee7b7' : '#38bdf8';
        const statusBg = isCancelled ? 'rgba(239, 68, 68, 0.15)' : isDelivered ? 'rgba(16, 185, 129, 0.15)' : 'rgba(56, 189, 248, 0.15)';

        const deckUrl = o.deckCardId 
          ? `/index.php/apps/deck/#/board/2/card/${o.deckCardId}` 
          : `/index.php/apps/deck/`;

        const designImg = o.previewImage || o.designImageUrl || '';

        const cleanEmail = (customer.email || o.customerEmail || 'user').replace(/[^a-zA-Z0-9_]/g, '_');
        const userFolder = o.userFolder || (o.userId ? `User_${o.userId}_${cleanEmail}` : `Customer_${cleanEmail}`);
        const filesVaultUrl = o.nextcloudFolderUrl || `/index.php/apps/files/files?dir=/Customer_Orders/${encodeURIComponent(userFolder)}`;
        const invoiceDownloadUrl = o.invoiceDownloadUrl || `/index.php/apps/customers/api/invoice/${o.id}`;

        const qty = o.quantity || 1;
        const subtotal = o.subtotal || Math.round((o.totalInr || 0) / 1.03);
        const cgst = o.cgst || Math.round((o.totalInr || 0) * 0.015 / 1.03);
        const sgst = o.sgst || Math.round((o.totalInr || 0) * 0.015 / 1.03);

        orderCard.innerHTML = `
          <div class="order-top-row">
            <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
              <span class="order-id-badge">Order #${String(o.id).padStart(5, '0')}</span>
              <span style="font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 20px; background: ${statusBg}; color: ${statusColor}; border: 1px solid ${statusColor};">
                ● ${escapeHtml(o.status.replace('_', ' '))}
              </span>
              <span style="font-size: 11px; color: #94a3b8;">
                Placed: ${new Date(o.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
              <button class="btn-show-invoice" data-order-id="${o.id}">
                📄 Show Invoice
              </button>
              <a href="${deckUrl}" target="_blank" class="deck-link-btn">
                🗂️ View on Deck ↗
              </a>
            </div>
          </div>

          <!-- Bespoke Map Pendant Design Info -->
          <div class="order-design-grid">
            ${designImg ? `
              <div class="pendant-thumb-frame">
                <img src="${escapeHtml(designImg)}" alt="Pendant Design" />
              </div>
            ` : `
              <div class="pendant-thumb-frame" style="display: flex; align-items: center; justify-content: center; font-size: 24px;">
                💍
              </div>
            `}

            <div class="design-specs-list">
              <div class="design-location-title">
                📍 ${escapeHtml(o.location || 'Custom Terrain')}
              </div>
              
              <div class="spec-badges-row">
                ${o.mapStyle ? `<span class="spec-badge cyan">Finish: ${escapeHtml(o.mapStyle)}</span>` : '<span class="spec-badge cyan">Silver Surface Relief</span>'}
                ${o.mapZoom ? `<span class="spec-badge">${o.mapZoom}x Zoom</span>` : ''}
                <span class="spec-badge">Size: ${escapeHtml(o.product?.sizeLabel || (o.product?.name) || '18 mm')}</span>
                ${o.latitude && o.longitude ? `<span class="spec-badge">GPS: ${o.latitude.toFixed(4)}°, ${o.longitude.toFixed(4)}°</span>` : ''}
                ${o.engraving ? `<span class="spec-badge engrave">Engraving: &ldquo;${escapeHtml(o.engraving)}&rdquo;</span>` : ''}
              </div>

              ${o.designImageUrl ? `
                <div style="margin-top: 6px;">
                  <a href="${escapeHtml(o.designImageUrl)}" target="_blank" style="font-size: 11px; color: #38bdf8; text-decoration: underline;">
                    🗺️ Open High-Resolution Map Relief Tile ↗
                  </a>
                </div>
              ` : ''}
            </div>
          </div>

          <!-- Payment & Destination Subgrid -->
          <div class="payment-shipping-subgrid">
            <div class="subgrid-card">
              <div class="subgrid-card-label">💳 Payment Information</div>
              <div>Method: <strong>${escapeHtml(o.paymentType || 'COD')}</strong></div>
              <div>Status: <span style="color: #6ee7b7; font-weight: 600;">${escapeHtml(o.paymentStatus || 'PENDING')}</span></div>
              <div style="font-size: 15px; font-weight: 700; color: #ffffff; margin-top: 4px;">
                Amount: ₹${(o.totalInr || 0).toLocaleString('en-IN')}
              </div>
            </div>

            <div class="subgrid-card">
              <div class="subgrid-card-label">🚚 Delivery Destination</div>
              <div>${escapeHtml(o.street || o.address?.street || 'No street provided')}</div>
              <div style="color: #94a3b8;">
                ${escapeHtml(o.city || o.address?.city || '')}${(o.state || o.address?.state) ? ', ' + escapeHtml(o.state || o.address?.state) : ''}${(o.pincode || o.address?.pincode) ? ' - ' + escapeHtml(o.pincode || o.address?.pincode) : ''}
              </div>
              <div style="color: #64748b; font-size: 11px;">${escapeHtml(o.country || o.address?.country || 'India')}</div>
            </div>
          </div>

          <!-- Invoice Quick Bar -->
          <div class="order-invoice-bar">
            <div style="display: flex; align-items: center; gap: 10px;">
              <span class="invoice-badge-icon">🧾</span>
              <div>
                <div class="invoice-file-title">Tax Invoice: order_${o.id}_invoice.pdf</div>
                <div class="invoice-tax-breakdown">
                  Subtotal: ₹${subtotal.toLocaleString('en-IN')} + 1.5% CGST (₹${cgst.toLocaleString('en-IN')}) + 1.5% SGST (₹${sgst.toLocaleString('en-IN')})
                </div>
              </div>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button class="btn-show-invoice" data-order-id="${o.id}">
                🔍 View Invoice
              </button>
              <a href="${invoiceDownloadUrl}" target="_blank" download="Invoice_Order_${o.id}.pdf" class="btn-download-invoice">
                📥 Download PDF
              </a>
              <a href="${filesVaultUrl}" target="_blank" class="btn-files-vault">
                ☁️ Files Vault ↗
              </a>
            </div>
          </div>
        `;

        ordersContainer.appendChild(orderCard);
      });
    }

    // Payment & Transaction Table
    const paymentsContainer = document.getElementById('detail-payments-list');
    paymentsContainer.innerHTML = '';

    if (orders.length === 0) {
      paymentsContainer.innerHTML = '<div class="subgrid-card" style="text-align: center; color: #64748b; padding: 20px;">No transaction records found.</div>';
    } else {
      let tableHtml = `
        <div style="background: #141822; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; overflow: hidden;">
          <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 13px;">
            <thead>
              <tr style="background: rgba(255, 255, 255, 0.04); border-bottom: 1px solid rgba(255, 255, 255, 0.08); color: #94a3b8; font-size: 11px; text-transform: uppercase;">
                <th style="padding: 12px 16px;">Order ID</th>
                <th style="padding: 12px 16px;">Transaction Date</th>
                <th style="padding: 12px 16px;">Payment Method</th>
                <th style="padding: 12px 16px;">Status</th>
                <th style="padding: 12px 16px;">Amount</th>
              </tr>
            </thead>
            <tbody>
      `;

      orders.forEach(o => {
        tableHtml += `
          <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.04);">
            <td style="padding: 14px 16px; font-weight: 600; color: #ffffff;">#${String(o.id).padStart(5, '0')}</td>
            <td style="padding: 14px 16px; color: #cbd5e1;">${new Date(o.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
            <td style="padding: 14px 16px; color: #38bdf8;">${escapeHtml(o.paymentType || 'COD')}</td>
            <td style="padding: 14px 16px;">
              <span style="font-size: 11px; padding: 2px 8px; border-radius: 4px; background: rgba(16, 185, 129, 0.15); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.3);">
                ${escapeHtml(o.paymentStatus || 'PENDING')}
              </span>
            </td>
            <td style="padding: 14px 16px; font-weight: 700; color: #ffffff;">₹${(o.totalInr || 0).toLocaleString('en-IN')}</td>
          </tr>
        `;
      });

      tableHtml += `
            </tbody>
          </table>
        </div>
      `;
      paymentsContainer.innerHTML = tableHtml;
    }
  }

  // Bind Search input
  const searchInput = document.getElementById('customer-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', function(e) {
      const q = e.target.value.toLowerCase().trim();
      if (!q) {
        renderSidebar(allCustomers);
        return;
      }
      const filtered = allCustomers.filter(c => {
        const nameMatch = (c.name || '').toLowerCase().includes(q);
        const emailMatch = (c.email || '').toLowerCase().includes(q);
        const phoneMatch = (c.phone || '').toLowerCase().includes(q);
        const locMatch = (c.orders || []).some(o => (o.location || '').toLowerCase().includes(q));
        return nameMatch || emailMatch || phoneMatch || locMatch;
      });
      renderSidebar(filtered);
    });
  }

  // Bind Refresh button
  const refreshBtn = document.getElementById('btn-refresh');
  if (refreshBtn) {
    refreshBtn.onclick = function() {
      this.textContent = '⏳ Syncing...';
      fetch('/index.php/apps/customers/api/customers')
        .then(res => res.json())
        .then(data => {
          if (data && data.data) {
            allCustomers = data.data;
          } else if (Array.isArray(data)) {
            allCustomers = data;
          }
          updateMetrics(allCustomers);
          renderSidebar(allCustomers);
          const current = allCustomers.find(c => c.id === selectedCustomerId) || allCustomers[0];
          renderDetail(current);
          this.textContent = '✅ Synced!';
          setTimeout(() => { this.textContent = '🔄 Refresh Live Sync'; }, 1500);
        })
        .catch(err => {
          this.textContent = '❌ Sync Failed';
          setTimeout(() => { this.textContent = '🔄 Refresh Live Sync'; }, 2000);
        });
    };
  }

  // ── Interactive Tax Invoice Modal Handler ──────────────────────────────────
  function openInvoiceModal(order, customer) {
    const overlay = document.getElementById('invoice-modal-overlay');
    const titleEl = document.getElementById('modal-invoice-title');
    const bodyEl = document.getElementById('modal-invoice-body');
    const pathEl = document.getElementById('modal-nc-path');
    const downloadBtn = document.getElementById('modal-download-btn');
    const vaultBtn = document.getElementById('modal-vault-btn');
    if (!overlay || !bodyEl) return;

    const cleanEmail = (customer?.email || order?.customerEmail || 'user').replace(/[^a-zA-Z0-9_]/g, '_');
    const userFolder = order.userFolder || (order.userId ? `User_${order.userId}_${cleanEmail}` : `Customer_${cleanEmail}`);
    const nextcloudFolderUrl = `/index.php/apps/files/files?dir=/Customer_Orders/${encodeURIComponent(userFolder)}`;
    const invoicePdfUrl = `/index.php/apps/customers/api/invoice/${order.id}`;

    if (titleEl) titleEl.textContent = `Tax Invoice #ORDER-${order.id} — Terrain Jewellery Atelier`;
    if (pathEl) pathEl.textContent = `📁 Stored in Nextcloud WebDAV: /Customer_Orders/${userFolder}/order_${order.id}_invoice.pdf`;
    if (downloadBtn) {
      downloadBtn.href = invoicePdfUrl;
      downloadBtn.setAttribute('download', `Invoice_Order_${order.id}.pdf`);
    }
    if (vaultBtn) vaultBtn.href = nextcloudFolderUrl;

    const qty = order.quantity || 1;
    const subtotal = order.subtotal || Math.round((order.totalInr || 0) / 1.03);
    const cgst = order.cgst || Math.round((order.totalInr || 0) * 0.015 / 1.03);
    const sgst = order.sgst || Math.round((order.totalInr || 0) * 0.015 / 1.03);
    const total = order.totalInr || (subtotal + cgst + sgst);
    const orderDate = new Date(order.createdAt).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    bodyEl.innerHTML = `
      <div class="invoice-meta-grid">
        <div class="subgrid-card">
          <div class="subgrid-card-label">👤 Customer Information</div>
          <div style="font-weight: 700; color: #ffffff;">${escapeHtml(customer?.name || order.customerName || 'Client')}</div>
          <div style="color: #38bdf8;">${escapeHtml(customer?.email || order.customerEmail)}</div>
          <div style="color: #94a3b8; font-size: 11px;">📞 ${escapeHtml(customer?.phone || order.customerPhone || 'Not provided')}</div>
        </div>

        <div class="subgrid-card">
          <div class="subgrid-card-label">📦 Order & Milestone Details</div>
          <div>Order Ref: <strong>#ORDER-${order.id}</strong></div>
          <div>Placed: <span style="color: #cbd5e1;">${orderDate}</span></div>
          <div>Status: <span style="color: #10b981; font-weight: 700;">● ${escapeHtml(order.status)}</span></div>
        </div>

        <div class="subgrid-card">
          <div class="subgrid-card-label">📍 Delivery Destination</div>
          <div>${escapeHtml(order.street || order.address?.street || 'Address on file')}</div>
          <div style="color: #94a3b8;">${escapeHtml(order.city || order.address?.city || '')}, ${escapeHtml(order.state || order.address?.state || '')} ${escapeHtml(order.pincode || order.address?.pincode || '')}</div>
          <div style="color: #64748b; font-size: 11px;">${escapeHtml(order.country || order.address?.country || 'India')}</div>
        </div>
      </div>

      <table class="invoice-table">
        <thead>
          <tr>
            <th>Bespoke Item Details</th>
            <th style="text-align: center;">Qty</th>
            <th style="text-align: right;">Unit Price</th>
            <th style="text-align: right;">Taxable Subtotal</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <div style="font-weight: 700; color: #ffffff;">Custom Terrain Pendant (${escapeHtml(order.product?.sizeLabel || '18 mm')})</div>
              <div style="font-size: 12px; color: #94a3b8; margin-top: 2px;">📍 Terrain: <strong>${escapeHtml(order.location)}</strong></div>
              <div style="font-size: 12px; color: #94a3b8;">✨ Finish: <strong>${escapeHtml(order.mapStyle || 'Silver Surface Relief')}</strong></div>
              ${order.engraving ? `<div style="font-size: 12px; color: #f59e0b;">🖋️ Engraving: <em>&ldquo;${escapeHtml(order.engraving)}&rdquo;</em></div>` : ''}
            </td>
            <td style="text-align: center; font-weight: 700;">${qty}</td>
            <td style="text-align: right; color: #cbd5e1;">₹${(order.unitPrice || Math.round(subtotal / qty)).toLocaleString('en-IN')}</td>
            <td style="text-align: right; font-weight: 700; color: #ffffff;">₹${subtotal.toLocaleString('en-IN')}</td>
          </tr>
        </tbody>
      </table>

      <div class="invoice-tax-box">
        <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
          <tr>
            <td style="color: #94a3b8; padding: 4px 0;">Taxable Subtotal (${qty} item):</td>
            <td style="text-align: right; color: #e2e8f0;">₹${subtotal.toLocaleString('en-IN')}</td>
          </tr>
          <tr>
            <td style="color: #94a3b8; padding: 4px 0;">Central GST (CGST @ 1.5%):</td>
            <td style="text-align: right; color: #38bdf8; font-weight: 600;">+ ₹${cgst.toLocaleString('en-IN')}</td>
          </tr>
          <tr>
            <td style="color: #94a3b8; padding: 4px 0;">State GST (SGST @ 1.5%):</td>
            <td style="text-align: right; color: #38bdf8; font-weight: 600;">+ ₹${sgst.toLocaleString('en-IN')}</td>
          </tr>
          <tr>
            <td style="color: #94a3b8; padding: 4px 0;">Insured Express Courier:</td>
            <td style="text-align: right; color: #10b981; font-weight: 600;">FREE (₹0)</td>
          </tr>
          <tr style="border-top: 1px solid rgba(255, 255, 255, 0.1);">
            <td style="color: #ffffff; font-weight: 800; font-size: 15px; padding-top: 8px;">Total Amount Payable:</td>
            <td style="text-align: right; color: #38bdf8; font-size: 18px; font-weight: 800; padding-top: 8px;">₹${total.toLocaleString('en-IN')}</td>
          </tr>
        </table>
      </div>

      <div style="margin-top: 20px;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #94a3b8; margin-bottom: 8px; font-weight: 700;">
          📄 Live PDF Invoice Document:
        </div>
        <iframe src="${invoicePdfUrl}" class="invoice-pdf-frame"></iframe>
      </div>
    `;

    overlay.style.display = 'flex';
  }

  // Delegated click handler for Show Invoice buttons and modal close
  document.addEventListener('click', function(e) {
    const btn = e.target.closest('.btn-show-invoice');
    if (btn) {
      const orderId = parseInt(btn.getAttribute('data-order-id'), 10);
      const currentCustomer = allCustomers.find(c => c.id === selectedCustomerId) || allCustomers[0];
      if (currentCustomer && currentCustomer.orders) {
        const order = currentCustomer.orders.find(o => o.id === orderId);
        if (order) {
          openInvoiceModal(order, currentCustomer);
        }
      }
      return;
    }

    if (e.target.id === 'modal-close-btn' || e.target.id === 'modal-close-btn-bottom' || e.target.id === 'invoice-modal-overlay') {
      const overlay = document.getElementById('invoice-modal-overlay');
      if (overlay) overlay.style.display = 'none';
    }
  });

  // Initial render
  updateMetrics(allCustomers);
  renderSidebar(allCustomers);
  if (allCustomers.length > 0) {
    renderDetail(allCustomers[0]);
  }
});
