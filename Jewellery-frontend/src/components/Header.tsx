'use client';
// src/components/Header.tsx
// Fixed navigation bar with user auth state, profile/order access, and customizer trigger

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface HeaderProps {
  onOpenCustomizer: () => void;
}

interface UserSummary {
  id: number;
  name: string;
  email: string;
}

export default function Header({ onOpenCustomizer }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<UserSummary | null>(null);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');

    if (storedToken && storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        setUser(null);
      }
    } else {
      setUser(null);
    }
  }, []);

  const closeMenu = () => setMenuOpen(false);

  const handleSignOut = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    closeMenu();
    window.location.reload();
  };

  return (
    <>
      <header className="header">
        <Link href="/" className="logo">
          JEWELLERY
        </Link>

        <nav className="nav">
          <a href="#about">About</a>
          <a href="#quality">Quality</a>
          <a href="#gallery">Gallery</a>
          <a href="#pricing">Price</a>

          {/* E-Commerce Auth & Profile Navigation */}
          {isClient && user ? (
            <Link
              href="/profile"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '7px 14px',
                borderRadius: '20px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                color: '#f8fafc',
                textDecoration: 'none',
                fontSize: '12px',
                fontWeight: 500,
                letterSpacing: '0.5px',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.16)';
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.4)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.2)';
              }}
            >
              <span
                style={{
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #475569, #1e293b)',
                  color: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '10px',
                  fontWeight: 700,
                }}
              >
                {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
              </span>
              <span>Orders & Account</span>
            </Link>
          ) : isClient ? (
            <Link
              href="/login"
              style={{
                fontSize: '12px',
                fontWeight: 600,
                letterSpacing: '1px',
                textTransform: 'uppercase',
                color: '#cbd5e1',
                textDecoration: 'none',
                padding: '6px 12px',
                borderRadius: '4px',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#ffffff';
                e.currentTarget.style.color = '#ffffff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
                e.currentTarget.style.color = '#cbd5e1';
              }}
            >
              Sign In / Register
            </Link>
          ) : null}

          <button
            className="nav-create"
            onClick={onOpenCustomizer}
            id="header-create-btn"
          >
            Proceed <span>↗</span>
          </button>
        </nav>

        <button
          className="mobile-menu"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          {menuOpen ? '✕' : '☰'}
        </button>
      </header>

      <div className={`mobile-nav${menuOpen ? ' open' : ''}`} role="navigation">
        <a href="#about" onClick={closeMenu}>About</a>
        <a href="#quality" onClick={closeMenu}>Quality</a>
        <a href="#gallery" onClick={closeMenu}>Gallery</a>
        <a href="#pricing" onClick={closeMenu}>Price</a>

        {isClient && user ? (
          <>
            <Link
              href="/profile"
              onClick={closeMenu}
              style={{
                color: '#f8fafc',
                textDecoration: 'none',
                fontWeight: 600,
                fontSize: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              👤 My Orders & Profile ({user.name})
            </Link>
            <button
              onClick={handleSignOut}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#fca5a5',
                textAlign: 'left',
                padding: 0,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Sign Out
            </button>
          </>
        ) : isClient ? (
          <Link
            href="/login"
            onClick={closeMenu}
            style={{
              color: '#f8fafc',
              textDecoration: 'none',
              fontWeight: 600,
              fontSize: '14px',
            }}
          >
            Sign In / Create Account →
          </Link>
        ) : null}

        <button
          onClick={() => {
            onOpenCustomizer();
            closeMenu();
          }}
          id="mobile-create-btn"
        >
          Proceed →
        </button>
      </div>
    </>
  );
}
