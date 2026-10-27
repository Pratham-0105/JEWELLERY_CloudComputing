// js/main.js — Nextcloud Gallery App Showcase Manager Logic
document.addEventListener('DOMContentLoaded', function() {
  const modal = document.getElementById('add-gallery-modal');
  const btnOpen = document.getElementById('btn-open-add-modal');
  const btnClose = document.getElementById('btn-close-modal');
  const fileInput = document.getElementById('gallery-file-input');
  const dropzone = document.getElementById('upload-dropzone');
  const previewWrap = document.getElementById('upload-preview-wrap');
  const previewImg = document.getElementById('upload-preview-img');
  const form = document.getElementById('add-gallery-form');
  const submitBtn = document.getElementById('btn-submit-publish');
  const statusMsg = document.getElementById('modal-status-msg');

  let currentImageDataUrl = '';

  // Open / Close Modal
  if (btnOpen && modal) {
    btnOpen.onclick = () => {
      modal.style.display = 'flex';
      if (statusMsg) statusMsg.textContent = '';
    };
  }

  if (btnClose && modal) {
    btnClose.onclick = () => {
      modal.style.display = 'none';
    };
  }

  if (modal) {
    modal.onclick = (e) => {
      if (e.target === modal) modal.style.display = 'none';
    };
  }

  // File Upload & Preview Handler
  if (dropzone && fileInput) {
    dropzone.onclick = () => fileInput.click();

    fileInput.onchange = function(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = function(evt) {
        currentImageDataUrl = evt.target.result;
        if (previewImg && previewWrap) {
          previewImg.src = currentImageDataUrl;
          previewWrap.style.display = 'block';
        }
      };
      reader.readAsDataURL(file);
    };

    dropzone.ondragover = (e) => {
      e.preventDefault();
      dropzone.style.borderColor = '#a855f7';
    };

    dropzone.ondragleave = () => {
      dropzone.style.borderColor = 'rgba(168, 85, 247, 0.4)';
    };

    dropzone.ondrop = (e) => {
      e.preventDefault();
      dropzone.style.borderColor = 'rgba(168, 85, 247, 0.4)';
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = function(evt) {
        currentImageDataUrl = evt.target.result;
        if (previewImg && previewWrap) {
          previewImg.src = currentImageDataUrl;
          previewWrap.style.display = 'block';
        }
      };
      reader.readAsDataURL(file);
    };
  }

  // Color Swatch buttons
  document.querySelectorAll('.color-swatch-btn').forEach(btn => {
    btn.onclick = function() {
      const color = this.getAttribute('data-color');
      const input = document.getElementById('input-bg-color');
      if (input && color) input.value = color;
    };
  });

  // Form Submit: Add New Piece to Gallery
  if (form) {
    form.onsubmit = async function(e) {
      e.preventDefault();
      const name = document.getElementById('input-piece-name').value.trim();
      const subtitle = document.getElementById('input-piece-subtitle').value.trim();
      const index = document.getElementById('input-piece-index').value.trim();
      const bgColor = document.getElementById('input-bg-color').value.trim();
      const darkPendant = document.getElementById('input-variant-dark').checked;
      const urlInput = document.getElementById('input-image-url').value.trim();

      if (!name) {
        if (statusMsg) {
          statusMsg.style.color = '#fca5a5';
          statusMsg.textContent = 'Please enter a name for the showcase piece.';
        }
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ Publishing to Website Gallery...';

      const payload = {
        name,
        subtitle: subtitle || 'Handmade terrain',
        index: parseInt(index) || 1,
        bgColor: bgColor || '#d7d5cb',
        darkPendant,
        imageUrl: currentImageDataUrl || urlInput || null,
        isActive: true,
      };

      try {
        const res = await fetch('/index.php/apps/gallery/api/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (data.success) {
          if (statusMsg) {
            statusMsg.style.color = '#6ee7b7';
            statusMsg.textContent = '✅ Published! Piece is now live on the website gallery.';
          }
          setTimeout(() => {
            window.location.reload();
          }, 800);
        } else {
          throw new Error(data.error || 'Failed to create piece');
        }
      } catch (err) {
        if (statusMsg) {
          statusMsg.style.color = '#fca5a5';
          statusMsg.textContent = 'Error: ' + err.message;
        }
        submitBtn.disabled = false;
        submitBtn.textContent = '🚀 Publish Piece to Website Gallery';
      }
    };
  }

  // Delete Action buttons
  document.querySelectorAll('.card-btn-delete').forEach(btn => {
    btn.onclick = async function() {
      const id = this.getAttribute('data-id');
      const name = this.getAttribute('data-name');
      if (!confirm(`Are you sure you want to remove "${name}" from the gallery?`)) {
        return;
      }

      this.disabled = true;
      this.textContent = '...';

      try {
        const res = await fetch(`/index.php/apps/gallery/api/items/${id}`, {
          method: 'DELETE',
        });
        const data = await res.json();
        if (data.success) {
          const card = document.getElementById(`gallery-card-${id}`);
          if (card) card.remove();
          // Update total stats
          const statTotal = document.getElementById('stat-total-items');
          if (statTotal) {
            const count = parseInt(statTotal.textContent) || 1;
            statTotal.textContent = Math.max(0, count - 1);
          }
        } else {
          alert('Failed to delete item: ' + (data.error || 'Unknown error'));
          this.disabled = false;
          this.textContent = '🗑️';
        }
      } catch (err) {
        alert('Delete error: ' + err.message);
        this.disabled = false;
        this.textContent = '🗑️';
      }
    };
  });
});
