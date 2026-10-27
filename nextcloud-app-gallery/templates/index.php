<?php
// templates/index.php — Terrain Jewellery Atelier Showcase & Gallery Management
script('gallery', 'main');
style('gallery', 'style');

$ch = curl_init('http://backend:4000/api/gallery?all=true');
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_TIMEOUT, 6);
$apiResponse = curl_exec($ch);
curl_close($ch);

$decoded = json_decode($apiResponse, true);
$items = ($decoded && isset($decoded['data'])) ? $decoded['data'] : [];

$totalPieces = count($items);
$activePieces = 0;
$customUploads = 0;

foreach ($items as $item) {
    if (!empty($item['isActive'])) {
        $activePieces++;
    }
    if (!empty($item['imageUrl'])) {
        $customUploads++;
    }
}
$nextIndex = $totalPieces + 1;
?>

<div id="app-gallery">
  <!-- Top Navigation & Metrics Bar -->
  <div class="gallery-top-bar">
    <div class="brand-section">
      <div class="brand-logo-gem">🎨</div>
      <div>
        <h1 class="brand-title">Terrain Jewellery Atelier</h1>
        <span class="brand-subtitle">Artwork &amp; Showcase Gallery Manager</span>
      </div>
    </div>

    <div class="stats-actions-wrap">
      <div class="stat-pill">
        <span class="stat-pill-label">Total Pieces:</span>
        <span class="stat-pill-value" id="stat-total-items"><?php echo $totalPieces; ?></span>
      </div>
      <div class="stat-pill">
        <span class="stat-pill-label">Live on Site:</span>
        <span class="stat-pill-value" style="color: #6ee7b7;"><?php echo $activePieces; ?></span>
      </div>
      <div class="stat-pill">
        <span class="stat-pill-label">Custom Images:</span>
        <span class="stat-pill-value" style="color: #38bdf8;"><?php echo $customUploads; ?></span>
      </div>

      <button id="btn-open-add-modal" class="btn-add-gallery">
        <span>+ Add New Image to Gallery</span>
      </button>

      <a href="http://localhost:3000/#gallery" target="_blank" rel="noopener noreferrer" class="btn-add-gallery" style="background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15); box-shadow: none; text-decoration: none;">
        <span>🌐 View Live Website Gallery</span>
      </a>
    </div>
  </div>

  <!-- Showcase Grid Workspace -->
  <div class="gallery-content-area">
    <div class="gallery-grid-container" id="gallery-cards-grid">
      <?php if (empty($items)): ?>
        <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: #94a3b8;">
          <p style="font-size: 24px; margin-bottom: 12px;">🖼️</p>
          <p style="font-size: 16px; font-weight: 600; color: #cbd5e1;">No showcase pieces in gallery yet</p>
          <p style="font-size: 13px;">Click "+ Add New Image to Gallery" above to upload your first luxury jewelry photo.</p>
        </div>
      <?php else: ?>
        <?php foreach ($items as $item): ?>
          <div class="gallery-manage-card" id="gallery-card-<?php echo $item['id']; ?>">
            <div class="card-image-box" style="background-color: <?php echo htmlspecialchars($item['bgColor'] ?: '#0b0d14'); ?>;">
              <?php if (!empty($item['imageUrl'])): 
                $imgSrc = $item['imageUrl'];
                if (strpos($imgSrc, '/uploads/') !== false) {
                  $parts = explode('/uploads/', $imgSrc);
                  $filename = end($parts);
                  $imgSrc = '/index.php/apps/gallery/image/' . urlencode($filename);
                }
              ?>
                <img src="<?php echo htmlspecialchars($imgSrc); ?>" alt="<?php echo htmlspecialchars($item['name']); ?>" loading="lazy" />
              <?php else: ?>
                <div class="card-pendant-graphic <?php echo !empty($item['darkPendant']) ? 'dark' : ''; ?>">
                  <div class="card-pendant-hole"></div>
                  <div class="card-pendant-contours"></div>
                </div>
              <?php endif; ?>
            </div>

            <div class="card-meta-box">
              <div>
                <div class="card-number-tag"><?php echo sprintf('%02d', $item['index']); ?></div>
                <h3 class="card-name-text"><?php echo htmlspecialchars($item['name']); ?></h3>
                <div class="card-subtitle-text"><?php echo htmlspecialchars($item['subtitle'] ?: 'Handmade terrain'); ?></div>
              </div>
              <div class="card-actions-row">
                <button class="card-btn-delete" data-id="<?php echo $item['id']; ?>" data-name="<?php echo htmlspecialchars($item['name']); ?>" title="Remove from Gallery">
                  🗑️
                </button>
              </div>
            </div>
          </div>
        <?php endforeach; ?>
      <?php endif; ?>
    </div>
  </div>
</div>

<!-- Modal: Add New Image / Piece to Gallery -->
<div id="add-gallery-modal" class="modal-overlay" style="display: none;">
  <div class="modal-card">
    <div class="modal-title-row">
      <h2>✨ Add New Image to Gallery</h2>
      <button type="button" class="modal-btn-close" id="btn-close-modal">✕</button>
    </div>

    <form id="add-gallery-form">
      <!-- Image Drag & Drop / File Select -->
      <label style="display:block; font-size:12px; font-weight:600; color:#cbd5e1; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:8px;">
        Piece Photo / Artwork Upload
      </label>
      
      <div class="upload-dropzone" id="upload-dropzone">
        <div style="font-size: 32px; margin-bottom: 8px;">📸</div>
        <div style="font-size: 14px; font-weight: 600; color: #f1f5f9; margin-bottom: 4px;">
          Click to upload or drag &amp; drop image here
        </div>
        <div style="font-size: 12px; color: #94a3b8;">
          Supports PNG, JPG, WEBP, GIF (High-res jewelry imagery)
        </div>
        <input type="file" id="gallery-file-input" accept="image/*" style="display: none;" />
        
        <div class="upload-preview-wrap" id="upload-preview-wrap">
          <img id="upload-preview-img" src="" alt="Upload Preview" />
        </div>
      </div>

      <!-- Or Remote Image URL -->
      <div class="form-group">
        <label for="input-image-url">Or External Image URL (optional)</label>
        <input type="url" id="input-image-url" class="form-input" placeholder="https://example.com/images/luxury-ring.jpg" />
      </div>

      <!-- Piece Name -->
      <div class="form-group">
        <label for="input-piece-name">Piece Title / Name *</label>
        <input type="text" id="input-piece-name" class="form-input" placeholder="e.g. Glacier Ridge Pendant" required />
      </div>

      <!-- Subtitle -->
      <div class="form-group">
        <label for="input-piece-subtitle">Craftsmanship Subtitle</label>
        <input type="text" id="input-piece-subtitle" class="form-input" placeholder="e.g. Handmade Terrain, 18K Yellow Gold" value="Handmade Terrain" />
      </div>

      <!-- Display Index -->
      <div class="form-group">
        <label for="input-piece-index">Display Index (e.g. 4 for '04')</label>
        <input type="number" id="input-piece-index" class="form-input" min="1" max="99" value="<?php echo $nextIndex; ?>" />
      </div>

      <!-- Background Tone Color -->
      <div class="form-group">
        <label for="input-bg-color">Card Background Color</label>
        <div style="display: flex; gap: 8px; align-items: center;">
          <input type="text" id="input-bg-color" class="form-input" value="#11141e" style="flex: 1;" />
          <div class="color-presets-row">
            <button type="button" class="color-swatch-btn" data-color="#11141e" style="background:#11141e;" title="Obsidian Night"></button>
            <button type="button" class="color-swatch-btn" data-color="#1b2333" style="background:#1b2333;" title="Midnight Blue"></button>
            <button type="button" class="color-swatch-btn" data-color="#2a2233" style="background:#2a2233;" title="Royal Violet"></button>
            <button type="button" class="color-swatch-btn" data-color="#d7d5cb" style="background:#d7d5cb;" title="Silver Mist"></button>
            <button type="button" class="color-swatch-btn" data-color="#262420" style="background:#262420;" title="Bronze Atelier"></button>
          </div>
        </div>
      </div>

      <!-- Stylized Graphic Variant Fallback Checkbox -->
      <div class="form-group" style="display: flex; align-items: center; gap: 10px; margin-top: 14px;">
        <input type="checkbox" id="input-variant-dark" style="width: 16px; height: 16px; accent-color: #a855f7; cursor: pointer;" />
        <label for="input-variant-dark" style="margin: 0; font-size: 13px; font-weight: normal; text-transform: none; cursor: pointer;">
          Use Dark Terrain Variant (if no custom photo is provided)
        </label>
      </div>

      <!-- Status Message Feedback -->
      <div id="modal-status-msg" style="font-size: 13px; font-weight: 600; min-height: 20px; margin: 12px 0;"></div>

      <!-- Submit Button -->
      <button type="submit" id="btn-submit-publish" class="btn-submit-publish">
        🚀 Publish Piece to Website Gallery
      </button>
    </form>
  </div>
</div>
