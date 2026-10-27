'use client';
// src/components/CustomizerSection.tsx
// Interactive Customization Workstation: Pure Silver Surface Terrain Map + Google Maps Style Layers Control + 360° 3D Engraved Silver Pendant Preview + Order Placement

import React, { useEffect, useRef, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { Product, formatPrice } from '@/lib/api';

const ThreePendantViewer = dynamic(() => import('./ThreePendantViewer'), {
  ssr: false,
  loading: () => (
    <div
      className="pendant-loading-placeholder"
      style={{ width: '100%', height: '320px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <div className="skeleton" style={{ width: '250px', height: '250px', borderRadius: '50%' }} />
    </div>
  ),
});

interface CustomizerSectionProps {
  products: Product[];
  onOpenOrderModal: (customData: {
    location: string;
    latitude?: number;
    longitude?: number;
    engraving?: string;
    productId: number;
    priceInr: number;
    mapStyle?: string;
    mapZoom?: number;
    designImageUrl?: string;
    previewImage?: string;
  }) => void;
}

interface LocationData {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  type?: string;
}

const PRESET_LOCATIONS: LocationData[] = [
  { name: 'Matterhorn, Swiss Alps', displayName: 'Matterhorn, Zermatt, Switzerland', lat: 45.9763, lng: 7.6586 },
  { name: 'Mount Everest, Himalayas', displayName: 'Mount Everest, Solukhumbu, Nepal', lat: 27.9881, lng: 86.9250 },
  { name: 'Mount Fuji, Japan', displayName: 'Mount Fuji, Honshu, Japan', lat: 35.3606, lng: 138.7274 },
  { name: 'Amalfi Coast, Italy', displayName: 'Amalfi Coast, Salerno, Italy', lat: 40.6340, lng: 14.6027 },
  { name: 'Grand Canyon, USA', displayName: 'Grand Canyon National Park, Arizona, USA', lat: 36.1069, lng: -112.1129 },
  { name: 'Manali, Himachal Pradesh', displayName: 'Manali, Kullu Valley, India', lat: 32.2432, lng: 77.1892 },
];

// Reliable Public Map Tile Layer Configurations (Zero API Key Dependencies)
export interface MapStyleOption {
  id: string;
  name: string;
  category: 'map' | 'jewellery';
  icon: string;
  url: string;
  subdomains?: string;
  className?: string;
  attribution: string;
  fallbackThumb: string;
}

const MAP_STYLES: MapStyleOption[] = [
  // ── MAP CATEGORY ──────────────────────────────────────────────────────────
  {
    id: 'satellite',
    name: 'Satellite',
    category: 'map',
    icon: '🛰️',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    subdomains: '',
    className: 'satellite-tile',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP',
    fallbackThumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/12/1550/2060',
  },
  {
    id: 'roadmap',
    name: 'Roadmap',
    category: 'map',
    icon: '🗺️',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    subdomains: '',
    className: 'roadmap-tile',
    attribution: 'Tiles &copy; Esri &mdash; Sources: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, Esri Japan, METI, TomTom',
    fallbackThumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/12/1550/2060',
  },
  {
    id: 'terrain',
    name: 'Terrain',
    category: 'map',
    icon: '⛰️',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}',
    subdomains: '',
    className: 'terrain-relief-tile',
    attribution: 'Tiles &copy; Esri &mdash; Source: USGS, Esri, TNO, NOAA, NHN, METI',
    fallbackThumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/12/1550/2060',
  },
  {
    id: 'topographic',
    name: 'Topographic',
    category: 'map',
    icon: '📈',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    subdomains: 'abc',
    className: 'topo-contours-tile',
    attribution: 'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)',
    fallbackThumb: 'https://a.tile.opentopomap.org/12/2048/1365.png',
  },

  // ── JEWELLERY FINISH CATEGORY ─────────────────────────────────────────────
  {
    id: 'silver-hillshade',
    name: 'Silver Surface Relief',
    category: 'jewellery',
    icon: '✨',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}',
    subdomains: '',
    className: 'silver-surface-tile',
    attribution: '&copy; Esri &mdash; Source: USGS, Esri, TNO, NOAA, NHN, METI, MapmyIndia',
    fallbackThumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/12/1550/2060',
  },
  {
    id: 'dark-surface',
    name: 'Dark Silver Terrain',
    category: 'jewellery',
    icon: '🌑',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}',
    subdomains: '',
    className: 'dark-terrain-tile',
    attribution: '&copy; Esri &mdash; Source: USGS, Esri, TNO, NOAA, NHN, METI, MapmyIndia',
    fallbackThumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/12/1550/2060',
  },
  {
    id: 'light-surface',
    name: 'Bright Silver Etch',
    category: 'jewellery',
    icon: '💎',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    subdomains: '',
    className: 'bright-silver-etch-tile',
    attribution: '&copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, iPC, USGS, FAO, NPS',
    fallbackThumb: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/12/1550/2060',
  },
];

// Calculate static map tile URL for selected coordinates & style
function getStaticTileUrl(lat: number, lng: number, zoom: number, styleId: string) {
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );

  switch (styleId) {
    case 'satellite':
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${y}/${x}`;
    case 'roadmap':
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${y}/${x}`;
    case 'terrain':
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/${zoom}/${y}/${x}`;
    case 'topographic':
      return `https://a.tile.opentopomap.org/${zoom}/${x}/${y}.png`;
    case 'dark-surface':
      return `https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/${zoom}/${y}/${x}`;
    case 'light-surface':
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${zoom}/${y}/${x}`;
    case 'silver-hillshade':
    default:
      return `https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/${zoom}/${y}/${x}`;
  }
}

export default function CustomizerSection({ products, onOpenOrderModal }: CustomizerSectionProps) {
  // Selected location & mapping state
  const [selectedLocation, setSelectedLocation] = useState<LocationData>(PRESET_LOCATIONS[0]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(
    products && products.length > 0 ? products[0] : null
  );
  const [engravingText, setEngravingText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationData[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Map customization state
  const [activeStyleId, setActiveStyleId] = useState<string>('terrain');
  const [currentZoom, setCurrentZoom] = useState<number>(12);
  const [isLayerPanelOpen, setIsLayerPanelOpen] = useState<boolean>(false);

  // Map & DOM references
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const layerControlRef = useRef<HTMLDivElement>(null);
  const pendantCanvasRef = useRef<HTMLCanvasElement>(null);

  // 360° 3D Pendant Interactive State
  const previewBoxRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0 });
  const rotState = useRef({
    targetRotY: 15,
    targetRotX: 10,
    currentRotY: 15,
    currentRotX: 10,
    isInteracting: false,
    idleAngle: 0,
  });

  const [displayRot, setDisplayRot] = useState({ rotX: 10, rotY: 15 });

  // Handle click outside & Escape key to close floating layer panel
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (layerControlRef.current && !layerControlRef.current.contains(event.target as Node)) {
        setIsLayerPanelOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsLayerPanelOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Initialize product selection
  useEffect(() => {
    if (products.length > 0 && !selectedProduct) {
      setSelectedProduct(products[0]);
    }
  }, [products, selectedProduct]);

  // Leaflet Map Initialization (SSR Safe)
  useEffect(() => {
    let isMounted = true;

    const initMap = async () => {
      if (typeof window === 'undefined' || !mapContainerRef.current) return;
      if (mapInstanceRef.current) return; // already initialized

      try {
        // Dynamically import Leaflet safely
        const LModule = await import('leaflet');
        const L = (LModule as any).default || LModule;
        if (!isMounted || !mapContainerRef.current || !L.map) return;

        // Import Leaflet CSS if missing
        if (!document.getElementById('leaflet-css')) {
          const link = document.createElement('link');
          link.id = 'leaflet-css';
          link.rel = 'stylesheet';
          link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
          document.head.appendChild(link);
        }

        // Create map instance
        const map = L.map(mapContainerRef.current, {
          center: [selectedLocation.lat, selectedLocation.lng],
          zoom: 11,
          zoomControl: true,
          attributionControl: false,
        });

        mapInstanceRef.current = map;

        // Add active public tile layer
        const styleObj = MAP_STYLES.find((s) => s.id === activeStyleId) || MAP_STYLES[0];
        const layer = L.tileLayer(styleObj.url, {
          maxZoom: 18,
          subdomains: styleObj.subdomains || '',
          className: styleObj.className || 'silver-surface-tile',
          attribution: styleObj.attribution || '',
        }).addTo(map);

        tileLayerRef.current = layer;

        // Glowing marker
        const customPin = L.divIcon({
          className: 'custom-map-pin',
          html: `
            <div class="pin-pulse-ring"></div>
            <div class="pin-core"></div>
          `,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });

        const marker = L.marker([selectedLocation.lat, selectedLocation.lng], {
          icon: customPin,
        }).addTo(map);
        markerRef.current = marker;

        // Click on map to pick coordinate
        map.on('click', async (e: any) => {
          const { lat, lng } = e.latlng;
          marker.setLatLng([lat, lng]);

          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14`
            );
            const data = await res.json();
            const placeName =
              data.address?.village ||
              data.address?.town ||
              data.address?.city ||
              data.address?.county ||
              data.address?.state ||
              data.name ||
              'Custom Coordinates';

            setSelectedLocation({
              name: placeName,
              displayName: data.display_name || `${lat.toFixed(4)}°, ${lng.toFixed(4)}°`,
              lat,
              lng,
            });
          } catch {
            setSelectedLocation({
              name: `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E`,
              displayName: `Coordinates: ${lat.toFixed(4)}°, ${lng.toFixed(4)}°`,
              lat,
              lng,
            });
          }
        });

        // Listen to zoom changes
        map.on('zoomend', () => {
          const z = Math.round(map.getZoom());
          setCurrentZoom(z);
        });

        // Listen to panning
        map.on('moveend', () => {
          const z = Math.round(map.getZoom());
          setCurrentZoom(z);
        });
      } catch (err) {
        console.error('Leaflet initialization error:', err);
      }
    };

    initMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Dynamic Centered High-Resolution Canvas Texture Generator
  useEffect(() => {
    let isCancelled = false;
    const canvas = pendantCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, 512, 512);

    const zoom = currentZoom;
    const lat = selectedLocation.lat;
    const lng = selectedLocation.lng;
    const n = Math.pow(2, zoom);
    const exactX = ((lng + 180) / 360) * n;
    const latRad = (lat * Math.PI) / 180;
    const exactY = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    const centerTileX = Math.floor(exactX);
    const centerTileY = Math.floor(exactY);
    const subpixelX = (exactX - centerTileX) * 256;
    const subpixelY = (exactY - centerTileY) * 256;

    const centerX = 256;
    const centerY = 256;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = centerTileX + dx;
        const ty = centerTileY + dy;
        const drawX = centerX - subpixelX + dx * 256;
        const drawY = centerY - subpixelY + dy * 256;

        let tileUrl = '';
        switch (activeStyleId) {
          case 'satellite':
            tileUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
            break;
          case 'roadmap':
            tileUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${ty}/${tx}`;
            break;
          case 'terrain':
            tileUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/${zoom}/${ty}/${tx}`;
            break;
          case 'topographic':
            tileUrl = `https://a.tile.opentopomap.org/${zoom}/${tx}/${ty}.png`;
            break;
          case 'dark-surface':
          case 'silver-hillshade':
            tileUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/${zoom}/${ty}/${tx}`;
            break;
          case 'light-surface':
          default:
            tileUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${zoom}/${ty}/${tx}`;
            break;
        }

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (!isCancelled && pendantCanvasRef.current) {
            ctx.drawImage(img, drawX, drawY, 256, 256);
          }
        };
        img.src = tileUrl;
      }
    }

    return () => {
      isCancelled = true;
    };
  }, [selectedLocation.lat, selectedLocation.lng, currentZoom, activeStyleId]);

  // Handle map style layer switch cleanly without recreating Leaflet map instance
  const handleStyleSwitch = async (styleId: string) => {
    setActiveStyleId(styleId);
    if (!mapInstanceRef.current) return;

    try {
      const LModule = await import('leaflet');
      const L = (LModule as any).default || LModule;
      if (!L.tileLayer) return;

      const styleObj = MAP_STYLES.find((s) => s.id === styleId) || MAP_STYLES[0];

      if (tileLayerRef.current) {
        mapInstanceRef.current.removeLayer(tileLayerRef.current);
      }

      const newLayer = L.tileLayer(styleObj.url, {
        maxZoom: 18,
        subdomains: styleObj.subdomains || '',
        className: styleObj.className || 'silver-surface-tile',
        attribution: styleObj.attribution || '',
      }).addTo(mapInstanceRef.current);

      tileLayerRef.current = newLayer;
    } catch (err) {
      console.error('Error switching tile layer:', err);
    }
  };

  // Update map center when location is selected
  const handleSelectLocation = useCallback((loc: LocationData) => {
    setSelectedLocation(loc);
    setSearchOpen(false);
    setSearchQuery('');

    if (mapInstanceRef.current && markerRef.current) {
      mapInstanceRef.current.flyTo([loc.lat, loc.lng], 12, { duration: 1.5 });
      markerRef.current.setLatLng([loc.lat, loc.lng]);
    }
  }, []);

  // Location search with debounce
  useEffect(() => {
    if (!searchQuery.trim() || searchQuery.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timeoutId = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
            searchQuery
          )}&limit=5`
        );
        const data = await res.json();
        const formatted: LocationData[] = data.map((item: any) => ({
          name: item.name || item.display_name.split(',')[0],
          displayName: item.display_name,
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          type: item.type,
        }));
        setSearchResults(formatted);
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  // 3D Turntable rotation physics loop
  useEffect(() => {
    let animId: number;

    const updateRotation = () => {
      const state = rotState.current;

      if (!state.isInteracting) {
        state.idleAngle += 0.35;
        state.targetRotY = 15 + Math.sin((state.idleAngle * Math.PI) / 180) * 12;
      }

      state.currentRotY += (state.targetRotY - state.currentRotY) * 0.08;
      state.currentRotX += (state.targetRotX - state.currentRotX) * 0.08;

      setDisplayRot({
        rotX: Math.round(state.currentRotX * 10) / 10,
        rotY: Math.round(state.currentRotY * 10) / 10,
      });

      animId = requestAnimationFrame(updateRotation);
    };

    animId = requestAnimationFrame(updateRotation);
    return () => cancelAnimationFrame(animId);
  }, []);

  // Mouse & Touch interaction handlers
  const handlePointerDown = (clientX: number, clientY: number) => {
    isDraggingRef.current = true;
    startPosRef.current = { x: clientX, y: clientY };
    rotState.current.isInteracting = true;
  };

  const handlePointerMove = (clientX: number, clientY: number) => {
    if (!isDraggingRef.current) return;
    const deltaX = clientX - startPosRef.current.x;
    const deltaY = clientY - startPosRef.current.y;

    rotState.current.targetRotY += deltaX * 0.45;
    rotState.current.targetRotX = Math.max(-35, Math.min(35, rotState.current.targetRotX - deltaY * 0.35));

    startPosRef.current = { x: clientX, y: clientY };
  };

  const handlePointerUp = () => {
    isDraggingRef.current = false;
    setTimeout(() => {
      if (!isDraggingRef.current) {
        rotState.current.isInteracting = false;
      }
    }, 2500);
  };

  // Place order handler
  const handleProceedOrder = () => {
    if (!selectedProduct) return;
    const currentStyle = MAP_STYLES.find((s) => s.id === activeStyleId);
    const tileUrl = getStaticTileUrl(selectedLocation.lat, selectedLocation.lng, currentZoom, activeStyleId);

    let snapshot: string | undefined = undefined;
    try {
      if (pendantCanvasRef.current) {
        snapshot = pendantCanvasRef.current.toDataURL('image/jpeg', 0.85);
      }
    } catch {
      // CORS tainted canvas fallback
      snapshot = undefined;
    }

    onOpenOrderModal({
      location: selectedLocation.name,
      latitude: selectedLocation.lat,
      longitude: selectedLocation.lng,
      engraving: engravingText.trim() || undefined,
      productId: selectedProduct.id,
      priceInr: selectedProduct.priceInr,
      mapStyle: currentStyle ? currentStyle.name : activeStyleId,
      mapZoom: currentZoom,
      designImageUrl: tileUrl,
      previewImage: snapshot || tileUrl,
    });
  };

  const latStr = `${Math.abs(selectedLocation.lat).toFixed(4)}° ${selectedLocation.lat >= 0 ? 'N' : 'S'}`;
  const lngStr = `${Math.abs(selectedLocation.lng).toFixed(4)}° ${selectedLocation.lng >= 0 ? 'E' : 'W'}`;

  // Current static map tile image URL for pendant projection
  const currentTileUrl = getStaticTileUrl(selectedLocation.lat, selectedLocation.lng, currentZoom, activeStyleId);

  return (
    <section className="section-padding customizer-section" id="customizer">
      {/* Header */}
      <div className="section-label">
        <span>05</span> PENDANT CUSTOMIZATION & TERRAIN MAP
      </div>

      <div className="customizer-header">
        <h2>
          Select the Place That<br />
          Holds Your <em className="serif-em">Memory.</em>
        </h2>
        <p>
          Search any summit, coastline, or memory on Earth. We extract its pure topographical surface terrain—with no map text or labels—and engrave it in solid sterling silver.
        </p>
      </div>

      {/* Main 2-Column Customizer Workstation */}
      <div className="customizer-workstation">
        {/* Left Column: Interactive Silver Terrain Map */}
        <div className="map-column">
          <div className="map-card">
            {/* Search Bar */}
            <div className="map-search-container">
              <div className="search-input-wrapper">
                <span className="search-icon">🔍</span>
                <input
                  type="text"
                  placeholder="Search city, mountain, beach, landmark..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => { if (searchResults.length > 0) setSearchOpen(true); }}
                  id="map-search-input"
                />
                {isSearching && <span className="search-spinner">⏳</span>}
              </div>

              {/* Autocomplete Dropdown */}
              {searchOpen && searchResults.length > 0 && (
                <div className="search-dropdown">
                  {searchResults.map((item, idx) => (
                    <button
                      key={idx}
                      className="search-item"
                      onClick={() => handleSelectLocation(item)}
                    >
                      <strong>{item.name}</strong>
                      <small>{item.displayName}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Interactive Leaflet Map Container */}
            <div className="leaflet-map-wrapper silver-terrain-wrapper">
              <div ref={mapContainerRef} className="leaflet-map-element" />

              <div className="map-hint-badge">
                <span>📍 Click anywhere on map to pin custom coordinates</span>
              </div>

              {/* Google Maps Style Floating Layers Control */}
              <div className="map-layers-control-container" ref={layerControlRef}>
                {/* Floating Layer Selection Panel */}
                {isLayerPanelOpen && (
                  <div
                    className="map-layers-panel"
                    role="dialog"
                    aria-label="Map style selection"
                  >
                    <div className="layers-panel-header">
                      <span className="panel-title">MAP LAYERS</span>
                      <button
                        className="panel-close-btn"
                        onClick={() => setIsLayerPanelOpen(false)}
                        aria-label="Close layers panel"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="layers-options-container" role="radiogroup" aria-label="Select map layer style">
                      {/* Category: MAP */}
                      <div className="layers-category-section">
                        <div className="layers-category-header">
                          <span className="layers-category-title">MAP</span>
                          <span className="layers-category-subtitle">Geographic imagery & terrain</span>
                        </div>
                        <div className="layers-options-list">
                          {MAP_STYLES.filter((s) => s.category === 'map').map((style) => {
                            const isSelected = activeStyleId === style.id;
                            const thumbUrl = getStaticTileUrl(selectedLocation.lat, selectedLocation.lng, 12, style.id);
                            return (
                              <button
                                key={style.id}
                                type="button"
                                role="radio"
                                aria-checked={isSelected}
                                aria-label={style.name}
                                className={`layer-option-card${isSelected ? ' selected' : ''}`}
                                onClick={() => {
                                  handleStyleSwitch(style.id);
                                  setIsLayerPanelOpen(false);
                                }}
                              >
                                <div className="option-thumb-wrapper">
                                  <img
                                    src={thumbUrl}
                                    alt={style.name}
                                    className={`option-thumb-img style-${style.id}`}
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src = style.fallbackThumb;
                                    }}
                                  />
                                  <span className="style-icon-badge">{style.icon}</span>
                                </div>
                                <div className="option-info">
                                  <strong className="option-name">{style.name}</strong>
                                </div>
                                {isSelected && <span className="option-checkmark" aria-hidden="true">✓</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Category: JEWELLERY FINISH */}
                      <div className="layers-category-section">
                        <div className="layers-category-header">
                          <span className="layers-category-title">JEWELLERY FINISH</span>
                          <span className="layers-category-subtitle">Sterling silver treatments</span>
                        </div>
                        <div className="layers-options-list">
                          {MAP_STYLES.filter((s) => s.category === 'jewellery').map((style) => {
                            const isSelected = activeStyleId === style.id;
                            const thumbUrl = getStaticTileUrl(selectedLocation.lat, selectedLocation.lng, 12, style.id);
                            return (
                              <button
                                key={style.id}
                                type="button"
                                role="radio"
                                aria-checked={isSelected}
                                aria-label={style.name}
                                className={`layer-option-card${isSelected ? ' selected' : ''}`}
                                onClick={() => {
                                  handleStyleSwitch(style.id);
                                  setIsLayerPanelOpen(false);
                                }}
                              >
                                <div className="option-thumb-wrapper">
                                  <img
                                    src={thumbUrl}
                                    alt={style.name}
                                    className={`option-thumb-img style-${style.id}`}
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src = style.fallbackThumb;
                                    }}
                                  />
                                  <span className="style-icon-badge">{style.icon}</span>
                                </div>
                                <div className="option-info">
                                  <strong className="option-name">{style.name}</strong>
                                </div>
                                {isSelected && <span className="option-checkmark" aria-hidden="true">✓</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Floating Layers Control Button */}
                <button
                  type="button"
                  className={`map-layers-toggle-btn${isLayerPanelOpen ? ' active' : ''}`}
                  onClick={() => setIsLayerPanelOpen((prev) => !prev)}
                  aria-label="Toggle map layers"
                  aria-expanded={isLayerPanelOpen}
                  id="map-layers-toggle-btn"
                >
                  <svg
                    className="layers-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polygon points="12 2 2 7 12 12 22 7 12 2" />
                    <polyline points="2 17 12 22 22 17" />
                    <polyline points="2 12 12 17 22 12" />
                  </svg>
                  <span>Layers</span>
                </button>
              </div>
            </div>

            {/* Quick Location Chips */}
            <div className="preset-locations">
              <span>Popular Terrain:</span>
              <div className="chips-row">
                {PRESET_LOCATIONS.map((loc, i) => (
                  <button
                    key={i}
                    className={`preset-chip${selectedLocation.name === loc.name ? ' active' : ''}`}
                    onClick={() => handleSelectLocation(loc)}
                  >
                    {loc.name.split(',')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Location Data Summary & Engraving */}
            <div className="location-meta-card">
              <div className="meta-left">
                <small>SELECTED MEMORY</small>
                <h3>{selectedLocation.name}</h3>
                <span className="meta-coords">{latStr}, {lngStr}</span>
              </div>
              <div className="meta-right">
                <label htmlFor="custom-engraving-field">CUSTOM BACK ENGRAVING (OPTIONAL)</label>
                <input
                  id="custom-engraving-field"
                  type="text"
                  placeholder="e.g. 24.10.2024 · Forever"
                  maxLength={40}
                  value={engravingText}
                  onChange={(e) => setEngravingText(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: 360° Interactive 3D Silver Pendant Preview */}
        <div className="preview-column">
          <div className="preview-card">
            <div className="preview-header">
              <div>
                <small>3D SILVER PENDANT PREVIEW</small>
                <h3>{selectedLocation.name}</h3>
              </div>
              <div className="rotation-hint">
                <span>🖱️ Drag to rotate 360°</span>
              </div>
            </div>

            {/* Interactive Three.js 3D Sterling Silver Terrain Relief Pendant */}
            <div className="pendant-3d-stage">
              <ThreePendantViewer
                lat={selectedLocation.lat}
                lng={selectedLocation.lng}
                zoom={currentZoom}
                activeStyleId={activeStyleId}
                locationName={selectedLocation.name}
                sizeMm={selectedProduct?.sizeMm || 20}
                engravingText={engravingText}
              />
            </div>

            {/* Size Selector in Customizer */}
            <div className="customizer-size-selector">
              <label>SELECT PENDANT SIZE</label>
              <div className="size-buttons-grid">
                {products.map((p) => (
                  <button
                    key={p.id}
                    className={`custom-size-btn${selectedProduct?.id === p.id ? ' active' : ''}`}
                    onClick={() => setSelectedProduct(p)}
                  >
                    <span>{p.sizeLabel}</span>
                    <strong>{formatPrice(p.priceInr)}</strong>
                  </button>
                ))}
              </div>
            </div>

            {/* Total Price & Final Place Order CTA */}
            <div className="customizer-footer">
              <div className="footer-price-block">
                <small>TOTAL ESTIMATE</small>
                <strong>{selectedProduct ? formatPrice(selectedProduct.priceInr) : '—'}</strong>
              </div>

              <button
                className="primary-button place-order-cta"
                onClick={handleProceedOrder}
                id="customizer-place-order-btn"
                disabled={!selectedLocation}
              >
                Place Order <span>→</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
