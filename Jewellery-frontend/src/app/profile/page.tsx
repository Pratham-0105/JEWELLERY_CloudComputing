'use client';
// src/app/profile/page.tsx
// Luxury E-Commerce Client Portal — Profile, Saved Addresses & Live Order Status Tracker

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

interface OrderItem {
  id: number;
  createdAt: string;
  totalInr: number;
  status: 'PENDING' | 'CONFIRMED' | 'IN_PRODUCTION' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | string;
  paymentType?: string;
  paymentStatus?: string;
  street?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  engraving?: string;
  mapStyle?: string;
  mapZoom?: number;
  designImageUrl?: string;
  previewImage?: string;
  nextcloudCardId?: number;
  product?: {
    name: string;
    sizeLabel: string;
    priceInr: number;
  };
  address?: {
    street: string;
    city: string;
    state?: string;
    pincode: string;
    country: string;
  };
}

interface AddressItem {
  id: number;
  street: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault?: boolean;
}

interface UserProfile {
  id: number;
  name: string;
  email: string;
  phone?: string;
  createdAt?: string;
  addresses?: AddressItem[];
}

// 5-Stage order fulfillment pipeline
const ORDER_STAGES = [
  { key: 'PENDING', label: 'Order Placed', desc: 'Received & verified' },
  { key: 'CONFIRMED', label: 'Confirmed', desc: 'Accepted by Atelier' },
  { key: 'IN_PRODUCTION', label: 'In Production', desc: '3D CAD & silver casting' },
  { key: 'SHIPPED', label: 'Dispatched', desc: 'Handed to courier' },
  { key: 'DELIVERED', label: 'Delivered', desc: 'Arrived at destination' },
];

const getStatusStepIndex = (status: string): number => {
  switch (status) {
    case 'PENDING':
      return 0;
    case 'CONFIRMED':
      return 1;
    case 'IN_PRODUCTION':
      return 2;
    case 'SHIPPED':
      return 3;
    case 'DELIVERED':
      return 4;
    default:
      return 0;
  }
};

export default function ProfilePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [orderFilter, setOrderFilter] = useState<'ALL' | 'ACTIVE' | 'DELIVERED'>('ALL');
  const [refreshing, setRefreshing] = useState(false);

  const router = useRouter();
  const API_URL = process.env.NEXT_PUBLIC_API_URL || '';

  const fetchProfileAndOrders = async (silent = false) => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }

    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const [profileRes, ordersRes] = await Promise.all([
        fetch(`${API_URL}/api/users/me`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/api/users/my-orders`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (!profileRes.ok) throw new Error('Session expired');

      const profileData = await profileRes.json();
      const ordersData = await ordersRes.json();

      setUser(profileData.data);
      setOrders(ordersData.data || []);
    } catch {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      router.push('/login');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchProfileAndOrders();
  }, []);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'ALL') return orders;
    if (orderFilter === 'ACTIVE') {
      return orders.filter(
        (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'
      );
    }
    if (orderFilter === 'DELIVERED') {
      return orders.filter((o) => o.status === 'DELIVERED');
    }
    return orders;
  }, [orders, orderFilter]);

  const activeOrdersCount = useMemo(() => {
    return orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length;
  }, [orders]);

  const totalSpent = useMemo(() => {
    return orders.reduce((sum, o) => sum + (o.totalInr || 0), 0);
  }, [orders]);

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: '#08090c',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#cbd5e1',
          fontFamily: 'var(--font-sans)',
          gap: '12px',
        }}
      >
        <div style={{ fontSize: '18px', fontFamily: 'var(--font-serif)', letterSpacing: '1px' }}>
          TERRAIN JEWELLERY ATELIER
        </div>
        <div style={{ fontSize: '13px', color: '#94a3b8' }}>Loading customer account & orders...</div>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(ellipse at 50% 0%, #161b26 0%, #08090c 70%)',
        color: '#f8fafc',
        fontFamily: 'var(--font-sans)',
        padding: '36px 20px 80px',
      }}
    >
      <div style={{ maxWidth: '1040px', margin: '0 auto' }}>
        {/* Top Breadcrumb Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '32px',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <Link
            href="/"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: '#94a3b8',
              textDecoration: 'none',
              fontSize: '13px',
              letterSpacing: '1px',
              textTransform: 'uppercase',
              fontWeight: 500,
              transition: 'color 0.2s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = '#ffffff')}
            onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
          >
            ← Back to Atelier
          </Link>

          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              onClick={() => fetchProfileAndOrders(true)}
              disabled={refreshing}
              style={{
                padding: '9px 16px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                color: '#cbd5e1',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 500,
                cursor: refreshing ? 'wait' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              🔄 {refreshing ? 'Refreshing...' : 'Refresh Status'}
            </button>

            <Link
              href="/?openModal=true"
              style={{
                padding: '9px 18px',
                background: '#ffffff',
                color: '#08090c',
                borderRadius: '6px',
                textDecoration: 'none',
                fontSize: '12px',
                fontWeight: 600,
                letterSpacing: '0.5px',
                textTransform: 'uppercase',
              }}
            >
              + Create New Pendant
            </Link>
          </div>
        </div>

        {/* Client Profile Header Card */}
        <div
          style={{
            background: 'rgba(18, 21, 29, 0.88)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: '14px',
            padding: '30px 36px',
            marginBottom: '28px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6)',
            flexWrap: 'wrap',
            gap: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #475569, #1e293b)',
                border: '2px solid rgba(255, 255, 255, 0.25)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '26px',
                fontWeight: 600,
                fontFamily: 'var(--font-serif)',
                boxShadow: '0 0 20px rgba(255, 255, 255, 0.1)',
              }}
            >
              {user?.name?.charAt(0).toUpperCase() || 'C'}
            </div>
            <div>
              <span
                style={{
                  fontSize: '11px',
                  letterSpacing: '2px',
                  textTransform: 'uppercase',
                  color: '#94a3b8',
                  fontWeight: 600,
                }}
              >
                VERIFIED CUSTOMER ACCOUNT
              </span>
              <h1
                style={{
                  fontSize: '28px',
                  margin: '4px 0',
                  fontWeight: 400,
                  color: '#ffffff',
                  fontFamily: 'var(--font-serif)',
                }}
              >
                {user?.name}
              </h1>
              <div style={{ display: 'flex', gap: '16px', color: '#94a3b8', fontSize: '13px' }}>
                <span>✉ {user?.email}</span>
                {user?.phone && <span>📞 {user?.phone}</span>}
              </div>
            </div>
          </div>

          {/* Quick Metrics & Logout */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <div style={{ textAlign: 'right', display: 'flex', gap: '20px' }}>
              <div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#ffffff' }}>
                  {orders.length}
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Total Orders
                </div>
              </div>

              <div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#38bdf8' }}>
                  {activeOrdersCount}
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  In Progress
                </div>
              </div>

              <div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#ffffff' }}>
                  ₹{totalSpent.toLocaleString('en-IN')}
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Total Spent
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                router.push('/login');
              }}
              style={{
                padding: '9px 16px',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#fca5a5',
                borderRadius: '6px',
                fontSize: '12px',
                cursor: 'pointer',
                fontWeight: 500,
                transition: 'all 0.2s',
              }}
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* ── BESPOKE ORDERS & STATUS SECTION ──────────────────────── */}
        <div
          style={{
            background: 'rgba(18, 21, 29, 0.88)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: '14px',
            padding: '30px 36px',
            marginBottom: '28px',
          }}
        >
          {/* Header & Filter Tabs */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '24px',
              flexWrap: 'wrap',
              gap: '16px',
            }}
          >
            <div>
              <h2 style={{ fontSize: '20px', fontWeight: 500, margin: 0, color: '#ffffff' }}>
                Order History & Live Fulfillment Tracking
              </h2>
              <p style={{ color: '#94a3b8', fontSize: '13px', margin: '4px 0 0 0' }}>
                Track the artisan journey of your 3D sculpted silver terrain pendants from casting to doorstep delivery.
              </p>
            </div>

            {/* Filter Pills */}
            <div
              style={{
                display: 'flex',
                background: 'rgba(255, 255, 255, 0.06)',
                borderRadius: '6px',
                padding: '3px',
                gap: '2px',
              }}
            >
              <button
                type="button"
                onClick={() => setOrderFilter('ALL')}
                style={{
                  background: orderFilter === 'ALL' ? '#ffffff' : 'transparent',
                  color: orderFilter === 'ALL' ? '#08090c' : '#94a3b8',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                All ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter('ACTIVE')}
                style={{
                  background: orderFilter === 'ACTIVE' ? '#ffffff' : 'transparent',
                  color: orderFilter === 'ACTIVE' ? '#08090c' : '#94a3b8',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                In Progress ({activeOrdersCount})
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter('DELIVERED')}
                style={{
                  background: orderFilter === 'DELIVERED' ? '#ffffff' : 'transparent',
                  color: orderFilter === 'DELIVERED' ? '#08090c' : '#94a3b8',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Delivered ({orders.filter((o) => o.status === 'DELIVERED').length})
              </button>
            </div>
          </div>

          {filteredOrders.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {filteredOrders.map((order) => {
                const currentStepIdx = getStatusStepIndex(order.status);
                const isCancelled = order.status === 'CANCELLED';

                const statusColor = isCancelled
                  ? { bg: 'rgba(239, 68, 68, 0.15)', text: '#fca5a5', border: 'rgba(239, 68, 68, 0.4)' }
                  : order.status === 'DELIVERED'
                  ? { bg: 'rgba(16, 185, 129, 0.15)', text: '#6ee7b7', border: 'rgba(16, 185, 129, 0.4)' }
                  : order.status === 'SHIPPED'
                  ? { bg: 'rgba(168, 85, 247, 0.15)', text: '#d8b4fe', border: 'rgba(168, 85, 247, 0.4)' }
                  : order.status === 'IN_PRODUCTION'
                  ? { bg: 'rgba(56, 189, 248, 0.15)', text: '#7dd3fc', border: 'rgba(56, 189, 248, 0.4)' }
                  : { bg: 'rgba(234, 179, 8, 0.15)', text: '#fde047', border: 'rgba(234, 179, 8, 0.4)' };

                const paymentLabel =
                  order.paymentType === 'COD'
                    ? '💵 Cash on Delivery (COD)'
                    : order.paymentType === 'ONLINE_UPI'
                    ? '⚡ UPI / Online'
                    : order.paymentType || 'COD';

                return (
                  <div
                    key={order.id}
                    style={{
                      background: '#151821',
                      border: '1px solid rgba(255, 255, 255, 0.12)',
                      borderRadius: '10px',
                      padding: '24px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '20px',
                      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
                    }}
                  >
                    {/* Order Top Summary Bar */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: '12px',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                          <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#ffffff', margin: 0 }}>
                            Order #{String(order.id).padStart(5, '0')}
                          </h3>
                          <span
                            style={{
                              padding: '3px 12px',
                              borderRadius: '20px',
                              fontSize: '11px',
                              fontWeight: 700,
                              letterSpacing: '1px',
                              textTransform: 'uppercase',
                              background: statusColor.bg,
                              color: statusColor.text,
                              border: `1px solid ${statusColor.border}`,
                            }}
                          >
                            ● {order.status.replace('_', ' ')}
                          </span>

                          <span
                            style={{
                              fontSize: '11px',
                              color: '#94a3b8',
                              background: 'rgba(255, 255, 255, 0.05)',
                              padding: '2px 8px',
                              borderRadius: '4px',
                            }}
                          >
                            ☁ Nextcloud Deck Synced
                          </span>
                        </div>
                        <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>
                          Placed on{' '}
                          {new Date(order.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '20px', fontWeight: 600, color: '#ffffff' }}>
                          ₹{order.totalInr.toLocaleString('en-IN')}
                        </div>
                        <div
                          style={{
                            fontSize: '11px',
                            color: '#cbd5e1',
                            marginTop: '2px',
                          }}
                        >
                          {paymentLabel}
                        </div>
                      </div>
                    </div>

                    {/* ── 5-STAGE VISUAL PROGRESS TRACKER ──────────────────── */}
                    {!isCancelled ? (
                      <div
                        style={{
                          background: 'rgba(8, 9, 12, 0.65)',
                          borderRadius: '8px',
                          padding: '20px 24px',
                          border: '1px solid rgba(255, 255, 255, 0.06)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            position: 'relative',
                            marginBottom: '10px',
                          }}
                        >
                          {/* Connecting Background Line */}
                          <div
                            style={{
                              position: 'absolute',
                              top: '12px',
                              left: '20px',
                              right: '20px',
                              height: '3px',
                              background: 'rgba(255, 255, 255, 0.1)',
                              zIndex: 1,
                            }}
                          />
                          {/* Active Connecting Colored Line */}
                          <div
                            style={{
                              position: 'absolute',
                              top: '12px',
                              left: '20px',
                              width: `${(currentStepIdx / (ORDER_STAGES.length - 1)) * 90}%`,
                              height: '3px',
                              background: 'linear-gradient(90deg, #38bdf8, #10b981)',
                              zIndex: 2,
                              transition: 'width 0.4s ease',
                            }}
                          />

                          {/* 5 Step Indicator Nodes */}
                          {ORDER_STAGES.map((stage, idx) => {
                            const isCompleted = idx <= currentStepIdx;
                            const isCurrent = idx === currentStepIdx;

                            return (
                              <div
                                key={stage.key}
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  zIndex: 3,
                                  width: '80px',
                                  textAlign: 'center',
                                }}
                              >
                                <div
                                  style={{
                                    width: '26px',
                                    height: '26px',
                                    borderRadius: '50%',
                                    background: isCurrent
                                      ? '#38bdf8'
                                      : isCompleted
                                      ? '#10b981'
                                      : '#1e2430',
                                    border: isCurrent
                                      ? '3px solid #ffffff'
                                      : isCompleted
                                      ? '2px solid #10b981'
                                      : '2px solid rgba(255, 255, 255, 0.2)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    color: isCurrent || isCompleted ? '#08090c' : '#94a3b8',
                                    marginBottom: '8px',
                                    boxShadow: isCurrent
                                      ? '0 0 15px rgba(56, 189, 248, 0.8)'
                                      : 'none',
                                    transition: 'all 0.3s ease',
                                  }}
                                >
                                  {isCompleted ? '✓' : idx + 1}
                                </div>
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: isCurrent ? 700 : 500,
                                    color: isCurrent ? '#ffffff' : isCompleted ? '#cbd5e1' : '#64748b',
                                    lineHeight: 1.3,
                                  }}
                                >
                                  {stage.label}
                                </span>
                                <span
                                  style={{
                                    fontSize: '9px',
                                    color: '#64748b',
                                    marginTop: '2px',
                                    display: 'none',
                                  }}
                                >
                                  {stage.desc}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          background: 'rgba(239, 68, 68, 0.08)',
                          border: '1px solid rgba(239, 68, 68, 0.25)',
                          borderRadius: '8px',
                          padding: '14px 20px',
                          fontSize: '13px',
                          color: '#fca5a5',
                        }}
                      >
                        ⚠️ This bespoke terrain order has been cancelled. If you believe this is in error, please contact customer support.
                      </div>
                    )}

                    {/* Order Details Grid */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                        gap: '16px',
                        background: 'rgba(255, 255, 255, 0.02)',
                        border: '1px solid rgba(255, 255, 255, 0.06)',
                        borderRadius: '8px',
                        padding: '16px 20px',
                      }}
                    >
                      {/* Product Specifications & Bespoke Terrain Map Design */}
                      <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                        {/* Terrain Map Pendant Visual Thumbnail */}
                        {(order.previewImage || order.designImageUrl) && (
                          <div
                            style={{
                              position: 'relative',
                              width: '72px',
                              height: '72px',
                              borderRadius: '50%',
                              border: '2px solid rgba(255, 255, 255, 0.4)',
                              boxShadow: '0 0 16px rgba(56, 189, 248, 0.25), 0 4px 12px rgba(0, 0, 0, 0.6)',
                              overflow: 'hidden',
                              flexShrink: 0,
                              background: '#0a0d14',
                            }}
                          >
                            <img
                              src={order.previewImage || order.designImageUrl || ''}
                              alt="Custom Terrain Pendant"
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                            {/* Silver metallic bezel rim overlay */}
                            <div
                              style={{
                                position: 'absolute',
                                inset: 0,
                                borderRadius: '50%',
                                border: '1px solid rgba(255, 255, 255, 0.5)',
                                pointerEvents: 'none',
                              }}
                            />
                          </div>
                        )}

                        <div style={{ flex: 1 }}>
                          <div
                            style={{
                              fontSize: '11px',
                              textTransform: 'uppercase',
                              letterSpacing: '1px',
                              color: '#94a3b8',
                              marginBottom: '6px',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span>Pendant Specifications</span>
                            {order.mapStyle && (
                              <span
                                style={{
                                  fontSize: '10px',
                                  padding: '1px 8px',
                                  borderRadius: '12px',
                                  background: 'rgba(56, 189, 248, 0.15)',
                                  color: '#38bdf8',
                                  border: '1px solid rgba(56, 189, 248, 0.3)',
                                  textTransform: 'none',
                                  fontWeight: 500,
                                }}
                              >
                                {order.mapStyle}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '14px', fontWeight: 600, color: '#ffffff' }}>
                            {order.product?.name || 'Custom Terrain Pendant'} ({order.product?.sizeLabel || '18 mm'})
                          </div>
                          <div style={{ fontSize: '13px', color: '#cbd5e1', marginTop: '4px' }}>
                            Location: <strong style={{ color: '#ffffff' }}>{order.location || 'Bespoke Location'}</strong>
                          </div>
                          {order.latitude != null && order.longitude != null && (
                            <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>
                              Coords: {order.latitude.toFixed(4)}°, {order.longitude.toFixed(4)}°
                              {order.mapZoom ? ` • ${order.mapZoom}x Zoom` : ''}
                            </div>
                          )}
                          {order.engraving && (
                            <div style={{ fontSize: '12px', color: '#38bdf8', marginTop: '4px' }}>
                              Engraving: &ldquo;{order.engraving}&rdquo;
                            </div>
                          )}
                          {order.designImageUrl && (
                            <div style={{ marginTop: '6px' }}>
                              <a
                                href={order.designImageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  fontSize: '11px',
                                  color: '#94a3b8',
                                  textDecoration: 'underline',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                🗺️ View High-Res Map Relief Tile ↗
                              </a>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Delivery Destination */}
                      <div>
                        <div
                          style={{
                            fontSize: '11px',
                            textTransform: 'uppercase',
                            letterSpacing: '1px',
                            color: '#94a3b8',
                            marginBottom: '6px',
                            fontWeight: 600,
                          }}
                        >
                          Shipping Destination
                        </div>
                        <div style={{ fontSize: '13px', color: '#cbd5e1', lineHeight: 1.5 }}>
                          📍 {order.street || order.address?.street || 'No street provided'}
                          <br />
                          {order.city || order.address?.city || ''}
                          {(order.state || order.address?.state) ? `, ${order.state || order.address?.state}` : ''}
                          {(order.pincode || order.address?.pincode) ? ` - ${order.pincode || order.address?.pincode}` : ''}
                          <br />
                          <span style={{ color: '#94a3b8', fontSize: '12px' }}>
                            {order.country || order.address?.country || 'India'}
                          </span>
                        </div>
                      </div>

                      {/* Payment & Lead Time */}
                      <div>
                        <div
                          style={{
                            fontSize: '11px',
                            textTransform: 'uppercase',
                            letterSpacing: '1px',
                            color: '#94a3b8',
                            marginBottom: '6px',
                            fontWeight: 600,
                          }}
                        >
                          Payment & Dispatch
                        </div>
                        <div style={{ fontSize: '13px', color: '#cbd5e1' }}>
                          Method: <strong>{paymentLabel}</strong>
                        </div>
                        <div style={{ fontSize: '13px', color: '#cbd5e1', marginTop: '4px' }}>
                          Payment Status:{' '}
                          <span
                            style={{
                              color: order.paymentStatus === 'PAID' ? '#6ee7b7' : '#fde047',
                              fontWeight: 600,
                            }}
                          >
                            {order.paymentStatus || 'PENDING'}
                          </span>
                        </div>
                        <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '6px' }}>
                          ⏳ Estimated Crafting & Delivery: <strong>5 - 7 business days</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '48px 20px' }}>
              <div style={{ fontSize: '36px', marginBottom: '12px' }}>🏔️</div>
              <p style={{ color: '#cbd5e1', fontSize: '15px', marginBottom: '8px', fontWeight: 500 }}>
                No bespoke orders found for this filter.
              </p>
              <p style={{ color: '#94a3b8', fontSize: '13px', marginBottom: '24px' }}>
                Sculpt any mountain ridge, childhood home, or memorable summit in solid 925 sterling silver.
              </p>
              <Link
                href="/?openModal=true"
                style={{
                  display: 'inline-block',
                  padding: '12px 24px',
                  background: '#ffffff',
                  color: '#08090c',
                  borderRadius: '6px',
                  textDecoration: 'none',
                  fontSize: '13px',
                  fontWeight: 600,
                  letterSpacing: '0.5px',
                }}
              >
                Configure Your First Pendant →
              </Link>
            </div>
          )}
        </div>

        {/* ── SAVED ADDRESSES SECTION ──────────────────────────────── */}
        <div
          style={{
            background: 'rgba(18, 21, 29, 0.88)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: '14px',
            padding: '30px 36px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 500, margin: 0, color: '#ffffff' }}>
                Saved Shipping Addresses
              </h2>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                Addresses automatically save when you checkout with a custom order.
              </span>
            </div>
            <span style={{ fontSize: '12px', color: '#cbd5e1', background: 'rgba(255, 255, 255, 0.06)', padding: '4px 10px', borderRadius: '4px' }}>
              {user?.addresses?.length || 0} registered destination(s)
            </span>
          </div>

          {user?.addresses && user.addresses.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {user.addresses.map((addr) => (
                <div
                  key={addr.id}
                  style={{
                    background: '#151821',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    borderRadius: '8px',
                    padding: '18px 20px',
                    fontSize: '13px',
                    lineHeight: 1.6,
                    color: '#cbd5e1',
                  }}
                >
                  <div style={{ fontWeight: 600, color: '#ffffff', marginBottom: '4px' }}>
                    {addr.street}
                  </div>
                  <div>
                    {addr.city}, {addr.state} - {addr.pincode}
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '12px', marginTop: '2px' }}>
                    {addr.country}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: '#64748b', fontSize: '13px', margin: 0, fontStyle: 'italic' }}>
              No shipping addresses saved yet. When you configure and place your first pendant, your address will be saved here for one-click future orders.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
