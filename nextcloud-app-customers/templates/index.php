<?php
// templates/index.php — Terrain Jewellery Atelier Client Directory & Order Intelligence Portal
script('customers', 'main');
style('customers', 'style');

$ch = curl_init('http://backend:4000/api/users/all-customers');
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_TIMEOUT, 6);
$apiResponse = curl_exec($ch);
curl_close($ch);

$decoded = json_decode($apiResponse, true);
$customers = ($decoded && isset($decoded['data'])) ? $decoded['data'] : [];

$totalClients = count($customers);
$totalOrders = 0;
$totalRevenue = 0;

foreach ($customers as $c) {
    $cOrders = isset($c['orders']) ? $c['orders'] : [];
    $totalOrders += count($cOrders);
    $totalRevenue += isset($c['totalSpent']) ? $c['totalSpent'] : 0;
}

$firstCustomer = !empty($customers) ? $customers[0] : null;
?>
<script id="customers-data" type="application/json"><?php echo json_encode($customers, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP); ?></script>

<div id="app-customers">
  <!-- Top Bar: Atelier Header & Real-Time Metrics -->
  <div class="customers-top-bar">
    <div class="brand-section">
      <div class="brand-logo-gem">💍</div>
      <div>
        <h1 class="brand-title">Terrain Jewellery Atelier</h1>
        <span class="brand-subtitle">Client Intelligence &amp; Bespoke Order Directory</span>
      </div>
    </div>

    <div class="stats-container" id="stats-bar">
      <div class="stat-pill">
        <span class="stat-pill-label">Total Clients:</span>
        <span class="stat-pill-value" id="stat-total-clients"><?php echo $totalClients; ?></span>
      </div>
      <div class="stat-pill">
        <span class="stat-pill-label">Total Orders:</span>
        <span class="stat-pill-value" id="stat-total-orders"><?php echo $totalOrders; ?></span>
      </div>
      <div class="stat-pill">
        <span class="stat-pill-label">Total Revenue:</span>
        <span class="stat-pill-value" id="stat-total-revenue">₹<?php echo number_format($totalRevenue); ?></span>
      </div>
      <button id="btn-refresh" class="deck-link-btn" style="cursor: pointer; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); color: #cbd5e1;">
        🔄 Refresh Live Sync
      </button>
    </div>
  </div>

  <!-- Workspace Layout: Two-Column Master-Detail -->
  <div class="customers-workspace">
    <!-- Left Sidebar: Customer Search & List -->
    <div class="customers-sidebar">
      <div class="sidebar-search-box">
        <input
          type="text"
          id="customer-search-input"
          class="sidebar-search-input"
          placeholder="🔍 Search by client name, email, phone..."
        />
      </div>

      <div class="customers-list" id="customers-list-container">
        <?php foreach ($customers as $idx => $c): ?>
          <?php
            $initials = strtoupper(substr($c['name'] ?: $c['email'], 0, 2));
            $orderCount = isset($c['orders']) ? count($c['orders']) : 0;
            $isActive = ($idx === 0) ? ' active' : '';
          ?>
          <div class="customer-card-item<?php echo $isActive; ?>" data-id="<?php echo $c['id']; ?>">
            <div class="customer-avatar"><?php echo htmlspecialchars($initials); ?></div>
            <div class="customer-item-info">
              <div class="customer-item-name"><?php echo htmlspecialchars($c['name'] ?: 'Client #' . $c['id']); ?></div>
              <div class="customer-item-email"><?php echo htmlspecialchars($c['email']); ?></div>
            </div>
            <div class="customer-item-badge"><?php echo $orderCount . ' ' . ($orderCount === 1 ? 'Order' : 'Orders'); ?></div>
          </div>
        <?php endforeach; ?>
      </div>
    </div>

    <!-- Right Detail Panel: Full Customer Info, Orders, Designs & Payments -->
    <div class="customer-detail-panel" id="customer-detail-container">
      <div class="empty-selection-placeholder" id="empty-state" style="<?php echo $firstCustomer ? 'display: none;' : 'display: flex;'; ?>">
        <div style="font-size: 42px;">👥</div>
        <div style="font-size: 16px; font-weight: 600; color: #cbd5e1;">Select a client from the directory</div>
        <div style="font-size: 13px; max-width: 320px;">Click on any customer to inspect their full profile, bespoke pendant map designs, and payment history.</div>
      </div>

      <div id="detail-content" style="<?php echo $firstCustomer ? 'display: block;' : 'display: none;'; ?>">
        <?php if ($firstCustomer): ?>
          <?php
            $fInitials = strtoupper(substr($firstCustomer['name'] ?: $firstCustomer['email'], 0, 2));
            $fNcUsername = preg_replace('/[^a-zA-Z0-9_]/', '_', strtolower($firstCustomer['email']));
            $fOrders = isset($firstCustomer['orders']) ? $firstCustomer['orders'] : [];
            $fAddresses = isset($firstCustomer['addresses']) ? $firstCustomer['addresses'] : [];
          ?>
          <!-- Profile Banner -->
          <div class="panel-header-banner">
            <div class="profile-main-info">
              <div class="profile-large-avatar" id="detail-avatar"><?php echo htmlspecialchars($fInitials); ?></div>
              <div class="profile-names-wrap">
                <h2 id="detail-name"><?php echo htmlspecialchars($firstCustomer['name'] ?: 'Client #' . $firstCustomer['id']); ?></h2>
                <div class="profile-meta-tags">
                  <span class="meta-pill highlight" id="detail-email"><?php echo htmlspecialchars($firstCustomer['email']); ?></span>
                  <span class="meta-pill" id="detail-phone"><?php echo htmlspecialchars($firstCustomer['phone'] ?: 'Phone: Not provided'); ?></span>
                  <span class="meta-pill" id="detail-nc-user">Nextcloud: @<?php echo htmlspecialchars($fNcUsername); ?></span>
                  <span class="meta-pill" id="detail-joined">Joined: <?php echo date('d M Y', strtotime($firstCustomer['createdAt'])); ?></span>
                </div>
              </div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 11px; color: #94a3b8; text-transform: uppercase;">Total Lifetime Spend</div>
              <div style="font-size: 22px; font-weight: 700; color: #38bdf8;" id="detail-total-spent">₹<?php echo number_format($firstCustomer['totalSpent'] ?: 0); ?></div>
              <div style="font-size: 12px; color: #cbd5e1;" id="detail-order-count"><?php echo count($fOrders); ?> Orders</div>
            </div>
          </div>

          <!-- Saved Addresses Section -->
          <div class="section-title-wrap">
            <h3>📍 Saved Shipping Addresses</h3>
          </div>
          <div id="detail-addresses-list" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; margin-bottom: 24px;">
            <?php if (empty($fAddresses)): ?>
              <div style="color: #64748b; font-size: 13px;">No saved shipping addresses in address book.</div>
            <?php else: ?>
              <?php foreach ($fAddresses as $a): ?>
                <div class="subgrid-card">
                  <div class="subgrid-card-label"><?php echo !empty($a['isDefault']) ? '🌟 Default Delivery Destination' : '📍 Shipping Destination'; ?></div>
                  <div><?php echo htmlspecialchars($a['street']); ?></div>
                  <div style="color: #94a3b8;"><?php echo htmlspecialchars($a['city'] . ', ' . ($a['state'] ?? '') . ' - ' . $a['pincode']); ?></div>
                  <div style="color: #64748b; font-size: 11px;"><?php echo htmlspecialchars($a['country'] ?? 'India'); ?></div>
                </div>
              <?php endforeach; ?>
            <?php endif; ?>
          </div>

          <!-- Orders & Pendant Designs Section -->
          <div class="section-title-wrap">
            <h3>💍 Bespoke Pendant Orders &amp; Map Designs</h3>
          </div>
          <div id="detail-orders-list">
            <?php if (empty($fOrders)): ?>
              <div class="subgrid-card" style="text-align: center; color: #64748b; padding: 24px;">No bespoke pendant orders placed yet.</div>
            <?php else: ?>
              <?php foreach ($fOrders as $o): ?>
                <?php
                  $isCancelled = ($o['status'] === 'CANCELLED');
                  $isDelivered = ($o['status'] === 'DELIVERED');
                  $statusColor = $isCancelled ? '#fca5a5' : ($isDelivered ? '#6ee7b7' : '#38bdf8');
                  $statusBg = $isCancelled ? 'rgba(239, 68, 68, 0.15)' : ($isDelivered ? 'rgba(16, 185, 129, 0.15)' : 'rgba(56, 189, 248, 0.15)');
                  $deckUrl = !empty($o['deckCardId']) ? '/index.php/apps/deck/#/board/2/card/' . $o['deckCardId'] : '/index.php/apps/deck/';
                  $designImg = $o['previewImage'] ?: ($o['designImageUrl'] ?: '');
                ?>
                <div class="order-card-box">
                  <div class="order-top-row">
                    <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                      <span class="order-id-badge">Order #<?php echo str_pad($o['id'], 5, '0', STR_PAD_LEFT); ?></span>
                      <span style="font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 20px; background: <?php echo $statusBg; ?>; color: <?php echo $statusColor; ?>; border: 1px solid <?php echo $statusColor; ?>;">
                        ● <?php echo htmlspecialchars(str_replace('_', ' ', $o['status'])); ?>
                      </span>
                      <span style="font-size: 11px; color: #94a3b8;">
                        Placed: <?php echo date('d M Y, h:i a', strtotime($o['createdAt'])); ?>
                      </span>
                    </div>

                    <div style="display: flex; gap: 8px; align-items: center;">
                      <button class="btn-show-invoice" data-order-id="<?php echo $o['id']; ?>">
                        📄 Show Invoice
                      </button>
                      <a href="<?php echo htmlspecialchars($deckUrl); ?>" target="_blank" class="deck-link-btn">
                        🗂️ View on Deck ↗
                      </a>
                    </div>
                  </div>

                  <!-- Bespoke Map Pendant Design Info -->
                  <div class="order-design-grid">
                    <?php if ($designImg): ?>
                      <div class="pendant-thumb-frame">
                        <img src="<?php echo htmlspecialchars($designImg); ?>" alt="Pendant Design" />
                      </div>
                    <?php else: ?>
                      <div class="pendant-thumb-frame" style="display: flex; align-items: center; justify-content: center; font-size: 24px;">
                        💍
                      </div>
                    <?php endif; ?>

                    <div class="design-specs-list">
                      <div class="design-location-title">
                        📍 <?php echo htmlspecialchars($o['location'] ?: 'Custom Terrain'); ?>
                      </div>
                      
                      <div class="spec-badges-row">
                        <span class="spec-badge cyan">Finish: <?php echo htmlspecialchars($o['mapStyle'] ?: 'Silver Surface Relief'); ?></span>
                        <?php if (!empty($o['mapZoom'])): ?>
                          <span class="spec-badge"><?php echo $o['mapZoom']; ?>x Zoom</span>
                        <?php endif; ?>
                        <span class="spec-badge">Size: <?php echo htmlspecialchars($o['product']['sizeLabel'] ?? ($o['product']['name'] ?? '18 mm')); ?></span>
                        <?php if (!empty($o['latitude']) && !empty($o['longitude'])): ?>
                          <span class="spec-badge">GPS: <?php echo round($o['latitude'], 4); ?>°, <?php echo round($o['longitude'], 4); ?>°</span>
                        <?php endif; ?>
                        <?php if (!empty($o['engraving'])): ?>
                          <span class="spec-badge engrave">Engraving: &ldquo;<?php echo htmlspecialchars($o['engraving']); ?>&rdquo;</span>
                        <?php endif; ?>
                      </div>

                      <?php if (!empty($o['designImageUrl'])): ?>
                        <div style="margin-top: 6px;">
                          <a href="<?php echo htmlspecialchars($o['designImageUrl']); ?>" target="_blank" style="font-size: 11px; color: #38bdf8; text-decoration: underline;">
                            🗺️ Open High-Resolution Map Relief Tile ↗
                          </a>
                        </div>
                      <?php endif; ?>
                    </div>
                  </div>

                  <!-- Payment & Destination Subgrid -->
                  <div class="payment-shipping-subgrid">
                    <div class="subgrid-card">
                      <div class="subgrid-card-label">💳 Payment Information</div>
                      <div>Method: <strong><?php echo htmlspecialchars($o['paymentType'] ?: 'COD'); ?></strong></div>
                      <div>Status: <span style="color: #6ee7b7; font-weight: 600;"><?php echo htmlspecialchars($o['paymentStatus'] ?: 'PENDING'); ?></span></div>
                      <div style="font-size: 15px; font-weight: 700; color: #ffffff; margin-top: 4px;">
                        Amount: ₹<?php echo number_format($o['totalInr'] ?: 0); ?>
                      </div>
                    </div>

                    <div class="subgrid-card">
                      <div class="subgrid-card-label">🚚 Delivery Destination</div>
                      <div><?php echo htmlspecialchars($o['street'] ?: ($o['address']['street'] ?? 'No street provided')); ?></div>
                      <div style="color: #94a3b8;">
                        <?php echo htmlspecialchars($o['city'] ?: ($o['address']['city'] ?? '')); ?><?php echo !empty($o['state'] ?: ($o['address']['state'] ?? '')) ? ', ' . htmlspecialchars($o['state'] ?: ($o['address']['state'] ?? '')) : ''; ?><?php echo !empty($o['pincode'] ?: ($o['address']['pincode'] ?? '')) ? ' - ' . htmlspecialchars($o['pincode'] ?: ($o['address']['pincode'] ?? '')) : ''; ?>
                      </div>
                      <div style="color: #64748b; font-size: 11px;"><?php echo htmlspecialchars($o['country'] ?: ($o['address']['country'] ?? 'India')); ?></div>
                    </div>
                  </div>

                  <!-- Invoice Bar -->
                  <div class="order-invoice-bar">
                    <div style="display: flex; align-items: center; gap: 10px;">
                      <span class="invoice-badge-icon">🧾</span>
                      <div>
                        <div class="invoice-file-title">Tax Invoice: order_<?php echo $o['id']; ?>_invoice.pdf</div>
                        <div class="invoice-tax-breakdown">
                          Subtotal: ₹<?php echo number_format($o['subtotal'] ?? round(($o['totalInr'] ?? 0) / 1.03)); ?> + 1.5% CGST (₹<?php echo number_format($o['cgst'] ?? round(($o['totalInr'] ?? 0) * 0.015 / 1.03)); ?>) + 1.5% SGST (₹<?php echo number_format($o['sgst'] ?? round(($o['totalInr'] ?? 0) * 0.015 / 1.03)); ?>)
                        </div>
                      </div>
                    </div>
                    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                      <button class="btn-show-invoice" data-order-id="<?php echo $o['id']; ?>">
                        🔍 View Invoice
                      </button>
                      <a href="/index.php/apps/customers/api/invoice/<?php echo $o['id']; ?>" target="_blank" download="Invoice_Order_<?php echo $o['id']; ?>.pdf" class="btn-download-invoice">
                        📥 Download PDF
                      </a>
                      <a href="<?php echo htmlspecialchars($o['nextcloudFolderUrl'] ?? ('/index.php/apps/files/files?dir=/Customer_Orders/' . ($o['userFolder'] ?? ''))); ?>" target="_blank" class="btn-files-vault">
                        ☁️ Files Vault ↗
                      </a>
                    </div>
                  </div>
                </div>
              <?php endforeach; ?>
            <?php endif; ?>
          </div>

          <!-- Payment & Billing History Section -->
          <div class="section-title-wrap">
            <h3>💳 Payment &amp; Transaction History</h3>
          </div>
          <div id="detail-payments-list">
            <?php if (empty($fOrders)): ?>
              <div class="subgrid-card" style="text-align: center; color: #64748b; padding: 20px;">No transaction records found.</div>
            <?php else: ?>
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
                    <?php foreach ($fOrders as $o): ?>
                      <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.04);">
                        <td style="padding: 14px 16px; font-weight: 600; color: #ffffff;">#<?php echo str_pad($o['id'], 5, '0', STR_PAD_LEFT); ?></td>
                        <td style="padding: 14px 16px; color: #cbd5e1;"><?php echo date('d M Y', strtotime($o['createdAt'])); ?></td>
                        <td style="padding: 14px 16px; color: #38bdf8;"><?php echo htmlspecialchars($o['paymentType'] ?: 'COD'); ?></td>
                        <td style="padding: 14px 16px;">
                          <span style="font-size: 11px; padding: 2px 8px; border-radius: 4px; background: rgba(16, 185, 129, 0.15); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.3);">
                            <?php echo htmlspecialchars($o['paymentStatus'] ?: 'PENDING'); ?>
                          </span>
                        </td>
                        <td style="padding: 14px 16px; font-weight: 700; color: #ffffff;">₹<?php echo number_format($o['totalInr'] ?: 0); ?></td>
                      </tr>
                    <?php endforeach; ?>
                  </tbody>
                </table>
              </div>
            <?php endif; ?>
          </div>
        <?php endif; ?>
      </div>
  <!-- Invoice Modal Popup -->
  <div id="invoice-modal-overlay" class="invoice-modal-overlay" style="display: none;">
    <div class="invoice-modal-card">
      <div class="invoice-modal-header">
        <div class="invoice-modal-title">
          <span>🧾</span>
          <span id="modal-invoice-title">Tax Invoice</span>
        </div>
        <button id="modal-close-btn" class="invoice-modal-close-btn">✖</button>
      </div>

      <div class="invoice-modal-body" id="modal-invoice-body">
        <!-- Injected via JavaScript -->
      </div>

      <div class="invoice-modal-footer">
        <div style="font-size: 11px; color: #94a3b8;" id="modal-nc-path">
          Stored in Nextcloud WebDAV
        </div>
        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <a id="modal-download-btn" href="#" target="_blank" download class="btn-download-invoice" style="padding: 8px 16px; font-size: 13px;">
            📥 Download Official PDF
          </a>
          <a id="modal-vault-btn" href="#" target="_blank" class="btn-files-vault" style="padding: 8px 16px; font-size: 13px;">
            ☁️ Open in Nextcloud Files ↗
          </a>
          <button id="modal-close-btn-bottom" class="deck-link-btn" style="cursor: pointer; padding: 8px 16px;">
            Close
          </button>
        </div>
      </div>
    </div>
  </div>
</div>
