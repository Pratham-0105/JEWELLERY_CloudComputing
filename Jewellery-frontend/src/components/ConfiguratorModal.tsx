'use client';
// src/components/ConfiguratorModal.tsx
// Final Checkout & Order Placement Modal — collects customer info, email for invoice, quantity, complete delivery address, payment type (COD / UPI), and submits to API & Nextcloud

import { useEffect, useState } from 'react';
import { getProducts, createOrder, Product, formatPrice } from '@/lib/api';

export interface CustomOrderData {
  location: string;
  latitude?: number;
  longitude?: number;
  engraving?: string;
  productId: number;
  priceInr?: number;
  mapStyle?: string;
  mapZoom?: number;
  designImageUrl?: string;
  previewImage?: string;
}

interface ConfiguratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  customData?: CustomOrderData | null;
}

interface SavedAddress {
  id: number;
  street: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault?: boolean;
}

type Step = 'configure' | 'success';

export default function ConfiguratorModal({ isOpen, onClose, customData }: ConfiguratorModalProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [step, setStep] = useState<Step>('configure');
  const [orderId, setOrderId] = useState<number | null>(null);

  // Form state — Customer info
  const [location, setLocation] = useState('');
  const [engraving, setEngraving] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Form state — Shipping Address
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [country, setCountry] = useState('India');
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | 'new'>('new');

  // Form state — Payment method ('COD' or 'ONLINE_UPI')
  const [paymentType, setPaymentType] = useState<'COD' | 'ONLINE_UPI'>('COD');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || '';

  // Load products on mount
  useEffect(() => {
    getProducts()
      .then((data) => {
        setProducts(data);
        if (customData?.productId) {
          const match = data.find((p) => p.id === customData.productId);
          if (match) setSelectedProduct(match);
        } else if (data.length > 0 && !selectedProduct) {
          setSelectedProduct(data[0]);
        }
      })
      .catch(() => {
        const fallback: Product[] = [
          { id: 1, name: '18 mm', sizeLabel: '18 mm', sizeMm: 18, priceInr: 11900, description: null, isActive: true },
          { id: 2, name: '20 mm', sizeLabel: '20 mm', sizeMm: 20, priceInr: 12700, description: null, isActive: true },
          { id: 3, name: '25 mm', sizeLabel: '25 mm', sizeMm: 25, priceInr: 15700, description: null, isActive: true },
          { id: 4, name: '30 mm', sizeLabel: '30 mm', sizeMm: 30, priceInr: 19400, description: null, isActive: true },
        ];
        setProducts(fallback);
        setSelectedProduct(fallback[0]);
      });
  }, [customData]);

  // Sync customData & load profile when modal opens
  useEffect(() => {
    if (customData) {
      if (customData.location) setLocation(customData.location);
      if (customData.engraving) setEngraving(customData.engraving);
      if (customData.productId && products.length > 0) {
        const match = products.find((p) => p.id === customData.productId);
        if (match) setSelectedProduct(match);
      }
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    setIsAuthenticated(!!token);

    if (token && isOpen) {
      // Fetch user profile and saved addresses
      fetch(`${API_URL}/api/users/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.data) {
            const user = data.data;
            if (user.name && !customerName) setCustomerName(user.name);
            if (user.email && !customerEmail) setCustomerEmail(user.email);
            if (user.phone && !customerPhone) setCustomerPhone(user.phone);

            if (user.addresses && user.addresses.length > 0) {
              setSavedAddresses(user.addresses);
              const def = user.addresses.find((a: SavedAddress) => a.isDefault) || user.addresses[0];
              setSelectedAddressId(def.id);
              setStreet(def.street);
              setCity(def.city);
              setStateName(def.state);
              setPincode(def.pincode);
              setCountry(def.country || 'India');
            }
          }
        })
        .catch(() => {});
    }
  }, [customData, products, isOpen]);

  // Handle picking saved address
  const handleSelectAddress = (id: number | 'new') => {
    setSelectedAddressId(id);
    if (id === 'new') {
      setStreet('');
      setCity('');
      setStateName('');
      setPincode('');
      setCountry('India');
    } else {
      const addr = savedAddresses.find((a) => a.id === id);
      if (addr) {
        setStreet(addr.street);
        setCity(addr.city);
        setStateName(addr.state);
        setPincode(addr.pincode);
        setCountry(addr.country || 'India');
      }
    }
  };

  // Lock body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  // Reset on close
  const handleClose = () => {
    onClose();
    setTimeout(() => {
      setStep('configure');
      setError('');
    }, 300);
  };

  const unitPrice = selectedProduct?.priceInr || 0;
  const subtotal = unitPrice * quantity;
  const cgst = Math.round(subtotal * 0.015);
  const sgst = Math.round(subtotal * 0.015);
  const totalAmount = subtotal + cgst + sgst;

  const handleSubmit = async () => {
    setError('');

    // Validations
    if (!customerName.trim()) return setError('Please enter your full name.');
    if (!customerEmail.trim() || !customerEmail.includes('@')) return setError('Please enter a valid email address to receive your order invoice.');
    if (!customerPhone.trim() || customerPhone.trim().length < 7) return setError('Please enter a valid phone number for courier delivery.');
    if (!street.trim()) return setError('Please enter your street address / apartment details.');
    if (!city.trim()) return setError('Please enter your city.');
    if (!stateName.trim()) return setError('Please enter your state.');
    if (!pincode.trim() || pincode.trim().length < 4) return setError('Please enter a valid postal pincode.');
    if (!location.trim()) return setError('Please enter a terrain location.');
    if (!selectedProduct) return setError('Please select a pendant size.');
    if (quantity < 1) return setError('Please select at least 1 pendant.');

    setSubmitting(true);
    try {
      const order = await createOrder({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        street: street.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        country: country.trim() || 'India',
        paymentType,
        addressId: selectedAddressId !== 'new' ? selectedAddressId : undefined,
        location: location.trim(),
        latitude: customData?.latitude,
        longitude: customData?.longitude,
        engraving: engraving.trim() || undefined,
        productId: selectedProduct.id,
        quantity,
        mapStyle: customData?.mapStyle,
        mapZoom: customData?.mapZoom,
        designImageUrl: customData?.designImageUrl,
        previewImage: customData?.previewImage,
      });

      setOrderId(order.id);
      setStep('success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to place order';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay"
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Pendant configurator"
    >
      <div className="modal-content" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <button
          className="modal-close"
          onClick={handleClose}
          aria-label="Close configurator"
          id="modal-close-btn"
        >
          ×
        </button>

        {step === 'configure' ? (
          <>
            <div className="modal-header">
              <span>FINAL CHECKOUT</span>
              <h2>Complete your <em className="serif-em">Order.</em></h2>
              <p>Customize quantity, contact info for your invoice, and delivery address.</p>
            </div>

            {/* Selected Location & Pendant Design Banner */}
            <div className="modal-selected-banner" style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {(customData?.previewImage || customData?.designImageUrl) && (
                <div
                  style={{
                    width: '50px',
                    height: '50px',
                    borderRadius: '50%',
                    border: '2px solid rgba(255, 255, 255, 0.35)',
                    boxShadow: '0 0 12px rgba(255, 255, 255, 0.2)',
                    overflow: 'hidden',
                    flexShrink: 0,
                    background: '#0a0d14',
                  }}
                >
                  <img
                    src={customData.previewImage || customData.designImageUrl}
                    alt="Pendant Design Preview"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
              )}
              <div style={{ flex: 1 }}>
                <small>ENGRAVED TERRAIN DESIGN</small>
                <strong>{location || 'Custom Coordinates'}</strong>
                {customData?.mapStyle && (
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                    Finish: <span style={{ color: '#38bdf8' }}>{customData.mapStyle}</span>
                    {customData.mapZoom ? ` (${customData.mapZoom}x Zoom)` : ''}
                  </div>
                )}
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <small>SIZE</small>
                <strong>{selectedProduct?.sizeLabel || '18 mm'}</strong>
              </div>
            </div>

            {/* 01 — Quantity Selection & Total Amount Calculation */}
            <div
              className="config-step"
              style={{
                background: 'rgba(255, 255, 255, 0.03)',
                padding: '16px 18px',
                borderRadius: '10px',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                marginTop: '16px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <label style={{ margin: 0, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '1px', color: '#e2e8f0', fontWeight: 600 }}>
                    01 — Order Quantity
                  </label>
                  <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '3px' }}>
                    Price per piece: <strong style={{ color: '#ffffff' }}>{selectedProduct ? formatPrice(unitPrice) : '—'}</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '8px',
                      border: '1px solid rgba(255, 255, 255, 0.2)',
                      background: quantity <= 1 ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.12)',
                      color: quantity <= 1 ? '#475569' : '#ffffff',
                      fontSize: '20px',
                      fontWeight: 600,
                      cursor: quantity <= 1 ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.15s ease',
                    }}
                    id="qty-decrement-btn"
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>

                  <span
                    style={{
                      minWidth: '36px',
                      textAlign: 'center',
                      fontSize: '18px',
                      fontWeight: 800,
                      color: '#ffffff',
                      letterSpacing: '1px',
                    }}
                    id="qty-display"
                  >
                    {quantity}
                  </span>

                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    disabled={quantity >= 20}
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '8px',
                      border: '1px solid rgba(255, 255, 255, 0.2)',
                      background: 'rgba(255, 255, 255, 0.12)',
                      color: '#ffffff',
                      fontSize: '20px',
                      fontWeight: 600,
                      cursor: quantity >= 20 ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.15s ease',
                    }}
                    id="qty-increment-btn"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Live Calculation Display */}
              <div
                style={{
                  marginTop: '12px',
                  paddingTop: '10px',
                  borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '13px',
                }}
              >
                <span style={{ color: '#94a3b8' }}>
                  Calculation: <span style={{ color: '#cbd5e1' }}>{formatPrice(unitPrice)}</span> × <span style={{ color: '#cbd5e1' }}>{quantity}</span> = <span style={{ color: '#fff' }}>{formatPrice(subtotal)}</span>
                  <span style={{ display: 'block', fontSize: '11px', color: '#38bdf8', marginTop: '2px' }}>
                    + CGST (1.5%): {formatPrice(cgst)} | + SGST (1.5%): {formatPrice(sgst)}
                  </span>
                </span>
                <span style={{ color: '#38bdf8', fontWeight: 700, fontSize: '15px' }}>
                  Total: {formatPrice(totalAmount)}
                </span>
              </div>
            </div>

            {/* 02 — Contact Details & Email for Invoice */}
            <div className="config-step" style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label>02 — Contact Information</label>
                {!isAuthenticated && (
                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                    Already registered? <a href="/login" style={{ color: '#38bdf8', textDecoration: 'underline' }}>Log in</a>
                  </span>
                )}
              </div>
              <input
                type="text"
                placeholder="Your full name *"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                id="modal-name-input"
              />
            </div>
            <div className="modal-grid-2" style={{ marginTop: '12px' }}>
              <div>
                <input
                  type="email"
                  placeholder="Email address (for invoice receipt) *"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  id="modal-email-input"
                  required
                />
                <span style={{ display: 'block', fontSize: '11px', color: '#38bdf8', marginTop: '4px' }}>
                  📧 Tax invoice & live Kanban updates will be emailed here
                </span>
              </div>
              <div>
                <input
                  type="tel"
                  placeholder="Phone number (required for courier) *"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  id="modal-phone-input"
                  required
                />
                <span style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                  📱 SMS dispatch and courier coordination
                </span>
              </div>
            </div>

            {/* 03 — Shipping & Delivery Address */}
            <div className="config-step" style={{ marginTop: '16px' }}>
              <label>03 — Shipping & Delivery Address</label>

              {savedAddresses.length > 0 && (
                <div className="saved-address-selector">
                  {savedAddresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      className={`saved-address-pill ${selectedAddressId === addr.id ? 'active' : ''}`}
                      onClick={() => handleSelectAddress(addr.id)}
                    >
                      📍 {addr.street.slice(0, 18)}... ({addr.city})
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`saved-address-pill ${selectedAddressId === 'new' ? 'active' : ''}`}
                    onClick={() => handleSelectAddress('new')}
                  >
                    + Enter New Address
                  </button>
                </div>
              )}

              <input
                type="text"
                placeholder="Flat / House No., Street, Landmark *"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                id="modal-street-input"
              />

              <div className="modal-grid-2" style={{ marginTop: '12px' }}>
                <input
                  type="text"
                  placeholder="City *"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  id="modal-city-input"
                />
                <input
                  type="text"
                  placeholder="State / Province *"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  id="modal-state-input"
                />
              </div>

              <div className="modal-grid-2" style={{ marginTop: '12px' }}>
                <input
                  type="text"
                  placeholder="Postal Code / Pincode *"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  id="modal-pincode-input"
                />
                <input
                  type="text"
                  placeholder="Country *"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  id="modal-country-input"
                />
              </div>
            </div>

            {/* 04 — Engraving */}
            <div className="config-step" style={{ marginTop: '16px' }}>
              <label>04 — Engraving / Inscription</label>
              <input
                type="text"
                placeholder="Optional inscription or date (max 40 chars)"
                maxLength={40}
                value={engraving}
                onChange={(e) => setEngraving(e.target.value)}
                id="modal-engraving-input"
              />
            </div>

            {/* 05 — Payment Method */}
            <div className="config-step" style={{ marginTop: '16px' }}>
              <label>05 — Payment Method</label>
              <div className="payment-options-grid">
                <div
                  className={`payment-option-card ${paymentType === 'COD' ? 'active' : ''}`}
                  onClick={() => setPaymentType('COD')}
                  id="payment-method-cod"
                >
                  <div className="payment-option-title">
                    <span>💵</span> Cash on Delivery (COD)
                  </div>
                  <div className="payment-option-desc">
                    Pay with cash or UPI QR directly to the courier upon doorstep delivery.
                  </div>
                  <div className="payment-option-badge">NO ADVANCE REQUIRED</div>
                </div>

                <div
                  className={`payment-option-card ${paymentType === 'ONLINE_UPI' ? 'active' : ''}`}
                  onClick={() => setPaymentType('ONLINE_UPI')}
                  id="payment-method-upi"
                >
                  <div className="payment-option-title">
                    <span>⚡</span> UPI / Online Payment
                  </div>
                  <div className="payment-option-desc">
                    Pay instantly via Google Pay, PhonePe, Paytm, Net Banking, or Credit/Debit Card.
                  </div>
                  <div className="payment-option-badge" style={{ color: '#38bdf8', background: 'rgba(56, 189, 248, 0.15)' }}>
                    INSTANT VERIFICATION
                  </div>
                </div>
              </div>
            </div>

            {error && <p className="form-error" style={{ marginTop: '16px' }}>{error}</p>}

            {/* Footer with Total and Submit */}
            <div className="config-footer" style={{ marginTop: '24px' }}>
              <div>
                <small>Total amount to pay (incl. 1.5% CGST + 1.5% SGST)</small>
                <strong style={{ fontSize: '20px', color: '#38bdf8' }}>{selectedProduct ? formatPrice(totalAmount) : '—'}</strong>
                <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block' }}>
                  Subtotal: {formatPrice(subtotal)} + GST (3%): {formatPrice(cgst + sgst)}
                </span>
                <span style={{ fontSize: '11px', color: '#10b981', display: 'block', marginTop: '2px' }}>
                  {paymentType === 'COD' ? '✓ Payable upon delivery' : '✓ Online Payment'} • Free Insured Delivery
                </span>
              </div>
              <button
                className="primary-button"
                onClick={handleSubmit}
                disabled={submitting}
                id="modal-submit-btn"
                style={{ marginTop: 0 }}
              >
                {submitting ? 'Placing Order...' : 'Confirm Order'} <span>→</span>
              </button>
            </div>
          </>
        ) : (
          <div className="order-success">
            <div className="success-icon">✨</div>
            <h3>Order Placed Successfully!</h3>
            <p>
              Thank you, <strong>{customerName}</strong>. Your custom terrain pendant for <strong>{location}</strong> has been received by our workshop.
            </p>

            {orderId && (
              <div className="order-id" style={{ margin: '15px auto' }}>
                ORDER #{String(orderId).padStart(6, '0')}
              </div>
            )}

            <div className="order-detail-box">
              <h4>Delivery & Payment Summary</h4>
              <p><strong>Recipient:</strong> {customerName} ({customerPhone})</p>
              <p><strong>Shipping Address:</strong> {street}, {city}, {stateName} - {pincode}, {country}</p>
              <p><strong>Quantity:</strong> {quantity} {quantity === 1 ? 'piece' : 'pieces'}</p>
              <p><strong>Subtotal (Taxable):</strong> {formatPrice(subtotal)}</p>
              <p><strong>Taxes (1.5% CGST + 1.5% SGST):</strong> {formatPrice(cgst + sgst)}</p>
              <p><strong>Payment Method:</strong> {paymentType === 'COD' ? '💵 Cash on Delivery (COD)' : '⚡ UPI / Online Payment'}</p>
              <p><strong style={{ color: '#38bdf8' }}>Total Payable:</strong> <span style={{ color: '#38bdf8', fontWeight: 700 }}>{formatPrice(totalAmount)}</span></p>

              <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.08)', color: '#38bdf8', fontSize: '13px' }}>
                📄 <strong>PDF Tax Invoice Generated:</strong> Your official Tax Invoice (with 1.5% CGST + 1.5% SGST breakdown) has been mailed to <strong>{customerEmail}</strong> and archived to your Nextcloud order records.
              </div>

              <div style={{ marginTop: '8px', color: '#10b981', fontSize: '12px' }}>
                🗂️ <strong>Live Status Updates:</strong> Nextcloud Deck Kanban sync is active. Whenever your order status is updated (Confirmed, In Production, Shipped, Delivered), automated email alerts will be sent to you. When delivered, your invoice will also be re-attached!
              </div>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--silver-muted)', marginTop: '16px' }}>
              All tracking notifications will be dispatched to <strong>{customerEmail}</strong>.
            </p>

            <br />
            <button className="primary-button" onClick={handleClose} style={{ margin: '0 auto' }} id="modal-done-btn">
              Done <span>→</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
