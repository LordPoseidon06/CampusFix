import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Plus,
  Flame,
  Search,
  Layers,
  X,
  Navigation,
  Building2,
  ChevronLeft,
  ChevronRight,
  Compass,
  AlertTriangle,
  GraduationCap,
  Home,
  BookOpen,
  HeartPulse,
  Bus,
  Trophy,
  Landmark,
  Shield,
  FlaskConical,
  Hexagon,
  Palette,
} from 'lucide-react';
import type {
  BuildingKind,
  CampusArea,
  CampusBuilding,
  CampusIssue,
  IssueCategory,
} from '../types';
import {
  CAMPUS_BUILDINGS,
  CATEGORY_META,
  PRIORITY_META,
  STATUS_META,
} from '../data/campusData';
import { CategoryIconTile } from './CategoryIcon';
import { formatRelativeTime } from '../utils/issueLogic';

interface CampusMapViewProps {
  issues: CampusIssue[];
  onSelectIssue: (issueId: string) => void;
  onReportAtBuilding: (buildingId: string, room?: string) => void;
}

type MapLayerMode = 'satellite' | 'street' | 'light';
type ColorMode = 'category' | 'urgency';
type AreaFilter = 'all' | CampusArea;
type KindGroupFilter = 'all' | 'hall' | 'lecture' | 'academic' | 'admin_health' | 'other';

const AREA_BOUNDS: Record<AreaFilter, { center: [number, number]; zoom: number; label: string; color: string }> = {
  all: { center: [5.1172, -1.2885], zoom: 14, label: 'All UCC', color: '#0F172A' },
  'New Site (Northern Campus)': { center: [5.1182, -1.2902], zoom: 16, label: 'New Site', color: '#2563EB' },
  'Old Site (Southern Campus)': { center: [5.1048, -1.2843], zoom: 17, label: 'Old Site', color: '#0D9488' },
  'Akotokyir & North': { center: [5.1338, -1.2866], zoom: 17, label: 'Akotokyir', color: '#7C3AED' },
};

// Real approximate GPS campus zone polygons derived from surveyed UCC building bounds
const CAMPUS_ZONES: Array<{
  area: CampusArea;
  shortLabel: string;
  color: string;
  fill: string;
  coords: Array<[number, number]>;
}> = [
  {
    area: 'New Site (Northern Campus)',
    shortLabel: 'NEW SITE · SCIENCE',
    color: '#3B82F6',
    fill: '#2563EB',
    coords: [
      [5.1234, -1.2995],
      [5.1235, -1.2788],
      [5.1132, -1.2785],
      [5.1135, -1.2998],
    ],
  },
  {
    area: 'Old Site (Southern Campus)',
    shortLabel: 'OLD SITE · SOUTHERN',
    color: '#14B8A6',
    fill: '#0D9488',
    coords: [
      [5.1072, -1.2882],
      [5.1072, -1.2786],
      [5.1016, -1.2788],
      [5.1016, -1.2882],
    ],
  },
  {
    area: 'Akotokyir & North',
    shortLabel: 'AKOTOKYIR HALLS',
    color: '#8B5CF6',
    fill: '#7C3AED',
    coords: [
      [5.1356, -1.2902],
      [5.1356, -1.2830],
      [5.1322, -1.2830],
      [5.1322, -1.2902],
    ],
  },
];

const KIND_STYLE: Record<
  BuildingKind,
  { label: string; color: string; bgTint: string; textClass: string; Icon: typeof Building2; svg: string }
> = {
  lecture: {
    label: 'Lecture Theatre',
    color: '#2563EB',
    bgTint: '#EFF6FF',
    textClass: 'text-[#1D4ED8]',
    Icon: GraduationCap,
    svg: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
  },
  hall: {
    label: 'Hall / Hostel',
    color: '#7C3AED',
    bgTint: '#F5F3FF',
    textClass: 'text-[#6D28D9]',
    Icon: Home,
    svg: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  },
  academic: {
    label: 'Faculty / School',
    color: '#0D9488',
    bgTint: '#F0FDFA',
    textClass: 'text-[#0F766E]',
    Icon: FlaskConical,
    svg: '<path d="M10 2v7.31L4.6 19.3a1 1 0 0 0 .88 1.48h13.04a1 1 0 0 0 .88-1.48L14 9.31V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
  },
  library: {
    label: 'Library',
    color: '#4F46E5',
    bgTint: '#EEF2FF',
    textClass: 'text-[#4338CA]',
    Icon: BookOpen,
    svg: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  },
  admin: {
    label: 'Admin / Safety',
    color: '#D97706',
    bgTint: '#FFFBEB',
    textClass: 'text-[#B45309]',
    Icon: Shield,
    svg: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  },
  health: {
    label: 'Health Facility',
    color: '#E11D48',
    bgTint: '#FFF1F2',
    textClass: 'text-[#BE123C]',
    Icon: HeartPulse,
    svg: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  },
  transport: {
    label: 'Shuttle / Gate',
    color: '#0284C7',
    bgTint: '#F0F9FF',
    textClass: 'text-[#0369A1]',
    Icon: Bus,
    svg: '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>',
  },
  sports: {
    label: 'Sports Complex',
    color: '#059669',
    bgTint: '#ECFDF5',
    textClass: 'text-[#047857]',
    Icon: Trophy,
    svg: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  },
  landmark: {
    label: 'Landmark',
    color: '#EA580C',
    bgTint: '#FFF7ED',
    textClass: 'text-[#C2410C]',
    Icon: Landmark,
    svg: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  },
};

const KIND_FILTER_OPTIONS: Array<{ value: KindGroupFilter; label: string }> = [
  { value: 'all', label: 'All Building Types' },
  { value: 'hall', label: 'Halls & Hostels' },
  { value: 'lecture', label: 'Lecture Theatres' },
  { value: 'academic', label: 'Faculties & Libraries' },
  { value: 'admin_health', label: 'Admin & Health' },
  { value: 'other', label: 'Shuttles, Sports & Landmarks' },
];

function matchesKindGroup(kind: BuildingKind, group: KindGroupFilter): boolean {
  if (group === 'all') return true;
  if (group === 'hall') return kind === 'hall';
  if (group === 'lecture') return kind === 'lecture';
  if (group === 'academic') return kind === 'academic' || kind === 'library';
  if (group === 'admin_health') return kind === 'admin' || kind === 'health';
  return kind === 'transport' || kind === 'sports' || kind === 'landmark';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatLocationLine(area: CampusArea, zone: string): string {
  const cleanZone = zone.replace(/\s*\((?:New|Old)\s+Site\)\s*$/i, '').trim();
  return `${area} · ${cleanZone}`;
}

export function CampusMapView({
  issues,
  onSelectIssue,
  onReportAtBuilding,
}: CampusMapViewProps) {
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('calc-theatre');
  const [categoryFilter, setCategoryFilter] = useState<'all' | IssueCategory>('all');
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('all');
  const [kindFilter, setKindFilter] = useState<KindGroupFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [onlyWithIssues, setOnlyWithIssues] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showZones, setShowZones] = useState(true);
  const [colorMode, setColorMode] = useState<ColorMode>('category');
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [directoryArea, setDirectoryArea] = useState<AreaFilter>('all');
  const [mapZoom, setMapZoom] = useState<number>(14);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const zonesLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const heatmapLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Record<string, L.Marker>>({});
  const activePopupIdRef = useRef<string | null>(null);
  const isRebuildingMarkersRef = useRef(false);
  const onReportRef = useRef(onReportAtBuilding);
  onReportRef.current = onReportAtBuilding;

  const filteredIssues = useMemo(() => {
    return issues.filter((issue) => {
      if (onlyOpen && (issue.status === 'resolved' || issue.status === 'closed')) return false;
      if (categoryFilter !== 'all' && issue.category !== categoryFilter) return false;
      return true;
    });
  }, [issues, onlyOpen, categoryFilter]);

  const buildingStats = useMemo(() => {
    const map: Record<
      string,
      { count: number; urgent: number; high: number; issues: CampusIssue[] }
    > = {};
    for (const b of CAMPUS_BUILDINGS) {
      map[b.id] = { count: 0, urgent: 0, high: 0, issues: [] };
    }
    for (const issue of filteredIssues) {
      const entry = map[issue.buildingId];
      if (!entry) continue;
      entry.count += 1;
      entry.issues.push(issue);
      if (issue.priority === 'urgent') entry.urgent += 1;
      if (issue.priority === 'high') entry.high += 1;
    }
    return map;
  }, [filteredIssues]);

  const summaryCounts = useMemo(() => {
    const halls = CAMPUS_BUILDINGS.filter((b) => b.kind === 'hall').length;
    const lectures = CAMPUS_BUILDINGS.filter((b) => b.kind === 'lecture').length;
    const activeBuildings = Object.values(buildingStats).filter((s) => s.count > 0).length;
    const urgentBuildings = Object.values(buildingStats).filter((s) => s.urgent > 0).length;
    return { halls, lectures, activeBuildings, urgentBuildings };
  }, [buildingStats]);

  const hotspotBuildings = useMemo(() => {
    return CAMPUS_BUILDINGS.filter((b) => (buildingStats[b.id]?.count || 0) > 0).sort(
      (a, b) =>
        (buildingStats[b.id]?.urgent || 0) - (buildingStats[a.id]?.urgent || 0) ||
        (buildingStats[b.id]?.count || 0) - (buildingStats[a.id]?.count || 0)
    );
  }, [buildingStats]);

  const matchingBuildings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CAMPUS_BUILDINGS.filter((b) => {
      if (areaFilter !== 'all' && b.campusArea !== areaFilter) return false;
      if (!matchesKindGroup(b.kind, kindFilter)) return false;
      if (onlyWithIssues && (buildingStats[b.id]?.count || 0) === 0) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.zone.toLowerCase().includes(q) ||
        b.campusArea.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q) ||
        b.commonRooms.some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [areaFilter, kindFilter, searchQuery, onlyWithIssues, buildingStats]);

  const directoryBuildings = useMemo(() => {
    return matchingBuildings.filter((b) =>
      directoryArea === 'all' ? true : b.campusArea === directoryArea
    );
  }, [matchingBuildings, directoryArea]);

  const selectedBuilding: CampusBuilding =
    CAMPUS_BUILDINGS.find((b) => b.id === selectedBuildingId) || CAMPUS_BUILDINGS[0];
  const selectedKindStyle = KIND_STYLE[selectedBuilding.kind];
  const SelectedKindIcon = selectedKindStyle.Icon;
  const selectedStat = buildingStats[selectedBuilding.id] || {
    count: 0,
    urgent: 0,
    high: 0,
    issues: [],
  };

  const flyToBuilding = (building: CampusBuilding, minZoom = 18, openPopup = true) => {
    setSelectedBuildingId(building.id);
    if (openPopup) {
      activePopupIdRef.current = building.id;
    } else {
      activePopupIdRef.current = null;
    }
    const map = mapRef.current;
    if (!map) return;
    const nextZoom = Math.max(map.getZoom(), minZoom);
    map.flyTo([building.lat, building.lng], nextZoom, { duration: 0.7 });
    if (openPopup) {
      window.setTimeout(() => {
        if (activePopupIdRef.current === building.id) {
          markerMapRef.current[building.id]?.openPopup();
        }
      }, 450);
    }
  };

  const handleSelectArea = (area: AreaFilter) => {
    setAreaFilter(area);
    setDirectoryArea(area);
    const map = mapRef.current;
    if (!map) return;
    if (area === 'all') {
      const bounds = L.latLngBounds(
        CAMPUS_BUILDINGS.map((b) => [b.lat, b.lng] as [number, number])
      );
      map.flyToBounds(bounds.pad(0.12), { duration: 0.75 });
      return;
    }
    const cfg = AREA_BOUNDS[area];
    map.flyTo(cfg.center, cfg.zoom, { duration: 0.75 });
  };

  const handleCycleHotspot = (direction: -1 | 1) => {
    const pool = hotspotBuildings.length > 0 ? hotspotBuildings : CAMPUS_BUILDINGS;
    const idx = pool.findIndex((b) => b.id === selectedBuildingId);
    const nextIdx = idx === -1 ? 0 : (idx + direction + pool.length) % pool.length;
    flyToBuilding(pool[nextIdx], 17, true);
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: AREA_BOUNDS.all.center,
      zoom: AREA_BOUNDS.all.zoom,
      minZoom: 13,
      maxZoom: 19,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    baseLayerGroupRef.current = L.layerGroup().addTo(map);
    zonesLayerRef.current = L.layerGroup().addTo(map);
    heatmapLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const bounds = L.latLngBounds(
      CAMPUS_BUILDINGS.map((b) => [b.lat, b.lng] as [number, number])
    );
    map.fitBounds(bounds.pad(0.12));
    setMapZoom(map.getZoom());

    const handleZoomEnd = () => setMapZoom(map.getZoom());
    map.on('zoomend', handleZoomEnd);

    // Handle "Report Here" button inside rich HTML popups cleanly
    const handlePopupOpen = (e: L.PopupEvent) => {
      const el = e.popup.getElement();
      if (!el) return;
      const btn = el.querySelector<HTMLButtonElement>('[data-report-building]');
      if (btn) {
        btn.onclick = () => {
          const bId = btn.getAttribute('data-report-building');
          if (bId) onReportRef.current(bId);
        };
      }
    };
    map.on('popupopen', handlePopupOpen);

    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.off('zoomend', handleZoomEnd);
      map.off('popupopen', handlePopupOpen);
      map.remove();
      mapRef.current = null;
      baseLayerGroupRef.current = null;
      zonesLayerRef.current = null;
      markersLayerRef.current = null;
      heatmapLayerRef.current = null;
    };
  }, []);

  // Switch tile layers (Satellite hybrid, OpenStreetMap Street, CartoDB Light)
  useEffect(() => {
    const group = baseLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (layerMode === 'satellite') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
          maxZoom: 19,
        }
      ).addTo(group);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 19, opacity: 0.72 }
      ).addTo(group);
      L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png',
        { subdomains: 'abcd', maxZoom: 19, opacity: 0.92 }
      ).addTo(group);
    } else if (layerMode === 'street') {
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(group);
    } else {
      L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        subdomains: 'abcd',
        maxZoom: 19,
      }).addTo(group);
    }
  }, [layerMode]);

  // Draw vibrant interactive UCC campus zone polygons
  useEffect(() => {
    const zonesLayer = zonesLayerRef.current;
    if (!zonesLayer) return;
    zonesLayer.clearLayers();
    if (!showZones) return;

    for (const zone of CAMPUS_ZONES) {
      const isFocused = areaFilter === zone.area;
      const poly = L.polygon(zone.coords, {
        color: zone.color,
        weight: isFocused ? 3 : 2,
        dashArray: isFocused ? undefined : '7, 6',
        fillColor: zone.fill,
        fillOpacity: isFocused ? 0.14 : layerMode === 'satellite' ? 0.11 : 0.08,
      });

      poly.on('click', () => {
        handleSelectArea(zone.area);
      });

      poly.bindTooltip(
        `<span style="font-family:'Plus Jakarta Sans',sans-serif;font-weight:700;font-size:11px;color:${zone.color};">Click to zoom: ${escapeHtml(zone.area)}</span>`,
        { sticky: true, className: 'ucc-map-tooltip' }
      );

      poly.addTo(zonesLayer);

      // Subtle floating zone ribbon at the north edge of each polygon
      const topLat = Math.max(...zone.coords.map((c) => c[0]));
      const avgLng = zone.coords.reduce((s, c) => s + c[1], 0) / zone.coords.length;
      const zoneLabel = L.divIcon({
        className: 'ucc-zone-label',
        html: `<div style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:9999px;background:${zone.color};color:#FFFFFF;font-family:'Plus Jakarta Sans',sans-serif;font-size:10px;font-weight:800;letter-spacing:0.06em;box-shadow:0 3px 10px rgba(15,23,42,0.35);white-space:nowrap;cursor:pointer;">${escapeHtml(zone.shortLabel)}</div>`,
        iconSize: [140, 22],
        iconAnchor: [70, 26],
      });
      const labelMarker = L.marker([topLat, avgLng], { icon: zoneLabel, zIndexOffset: -200 });
      labelMarker.on('click', () => handleSelectArea(zone.area));
      labelMarker.addTo(zonesLayer);
    }
  }, [showZones, areaFilter, layerMode]);

  // Render vibrant icon markers, urgency halos, popups, and heatmap overlays
  useEffect(() => {
    const markersLayer = markersLayerRef.current;
    const heatmapLayer = heatmapLayerRef.current;
    if (!markersLayer || !heatmapLayer) return;

    isRebuildingMarkersRef.current = true;
    markersLayer.clearLayers();
    heatmapLayer.clearLayers();
    markerMapRef.current = {};

    if (showHeatmap) {
      for (const b of matchingBuildings) {
        const stat = buildingStats[b.id];
        if (!stat || stat.count === 0) continue;
        const color = stat.urgent > 0 ? '#E11D48' : stat.high > 0 ? '#F59E0B' : '#3B82F6';
        L.circle([b.lat, b.lng], {
          radius: 130 + stat.count * 50,
          color: 'transparent',
          fillColor: color,
          fillOpacity: 0.16,
          interactive: false,
        }).addTo(heatmapLayer);
        L.circle([b.lat, b.lng], {
          radius: 65 + stat.count * 26,
          color: color,
          weight: 1,
          opacity: 0.35,
          fillColor: color,
          fillOpacity: 0.32,
          interactive: false,
        }).addTo(heatmapLayer);
      }
    }

    for (const b of matchingBuildings) {
      const stat = buildingStats[b.id] || { count: 0, urgent: 0, high: 0 };
      const isSelected = b.id === selectedBuildingId;
      const hasIssues = stat.count > 0;
      const ks = KIND_STYLE[b.kind];

      const pinBg =
        colorMode === 'urgency'
          ? stat.urgent > 0
            ? '#E11D48'
            : stat.high > 0
            ? '#D97706'
            : hasIssues
            ? '#2563EB'
            : '#059669'
          : ks.color;

      const urgencyRingColor =
        stat.urgent > 0 ? '#E11D48' : stat.high > 0 ? '#F59E0B' : hasIssues ? '#2563EB' : '';

      const borderAndShadow = isSelected
        ? `border:3px solid #FFFFFF;box-shadow:0 0 0 4px rgba(15,23,42,0.55),0 6px 18px rgba(15,23,42,0.45);transform:scale(1.22);`
        : urgencyRingColor
        ? `border:2.5px solid #FFFFFF;box-shadow:0 0 0 3px ${urgencyRingColor},0 4px 12px rgba(15,23,42,0.4);`
        : `border:2px solid #FFFFFF;box-shadow:0 3px 8px rgba(15,23,42,0.34);`;

      const labelBg = isSelected
        ? `background:${pinBg};color:#FFFFFF;border-color:#FFFFFF;`
        : layerMode === 'satellite'
        ? `background:rgba(15,23,42,0.9);color:#FFFFFF;border-color:${pinBg};`
        : `background:#FFFFFF;color:#0F172A;border-color:${pinBg};`;

      const dotSize = hasIssues || isSelected ? 30 : 24;
      const showCode =
        isSelected ||
        hasIssues ||
        searchQuery.trim().length > 0 ||
        kindFilter !== 'all' ||
        mapZoom >= 18;

      const innerContent = hasIssues
        ? `<span style="font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:800;line-height:1;">${stat.count}</span>`
        : `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ks.svg}</svg>`;

      const urgentPulse = stat.urgent > 0 ? `<div class="ucc-urgent-ring"></div>` : '';

      const html = `
        <div style="position:relative;display:flex;flex-direction:column;align-items:center;pointer-events:auto;cursor:pointer;">
          <div style="position:relative;width:${dotSize}px;height:${dotSize}px;">
            ${urgentPulse}
            <div style="position:relative;width:${dotSize}px;height:${dotSize}px;border-radius:9999px;background:${pinBg};display:flex;align-items:center;justify-content:center;color:#FFFFFF;transition:transform 0.16s ease;${borderAndShadow}">
              ${innerContent}
            </div>
          </div>
          ${
            showCode
              ? `<span style="margin-top:3px;padding:1px 6px;border-radius:5px;border:1.5px solid;font-size:10px;font-weight:800;white-space:nowrap;letter-spacing:0.03em;font-family:'Plus Jakarta Sans',sans-serif;box-shadow:0 2px 6px rgba(15,23,42,0.28);${labelBg}">${escapeHtml(b.code)}</span>`
              : ''
          }
        </div>
      `;

      const icon = L.divIcon({
        html,
        className: 'ucc-custom-marker',
        iconSize: [showCode ? 68 : dotSize + 8, showCode ? 50 : dotSize + 8],
        iconAnchor: [showCode ? 34 : (dotSize + 8) / 2, dotSize / 2 + 2],
      });

      const zOffset = isSelected
        ? 1000
        : stat.urgent > 0
        ? 600
        : stat.high > 0
        ? 400
        : hasIssues
        ? 250
        : 50;

      const marker = L.marker([b.lat, b.lng], {
        icon,
        zIndexOffset: zOffset,
        title: `${b.name} (${b.code})`,
        alt: `${b.name}: ${stat.count} matching issues`,
      });

      marker.on('click', () => {
        activePopupIdRef.current = b.id;
        setSelectedBuildingId(b.id);
      });

      marker.on('popupopen', () => {
        activePopupIdRef.current = b.id;
      });

      marker.on('popupclose', () => {
        if (!isRebuildingMarkersRef.current && activePopupIdRef.current === b.id) {
          activePopupIdRef.current = null;
        }
      });

      marker.bindTooltip(
        `<div style="font-family:'DM Sans',sans-serif;font-size:12px;line-height:1.35;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:2px;">
            <span style="width:8px;height:8px;border-radius:9999px;background:${pinBg};display:inline-block;"></span>
            <strong>${escapeHtml(b.name)}</strong>
          </div>
          <span style="color:#475569;">${escapeHtml(b.code)} · ${escapeHtml(ks.label)} · ${stat.count} open</span>
        </div>`,
        { direction: 'top', offset: [0, -16], opacity: 0.98, className: 'ucc-map-tooltip' }
      );

      marker.bindPopup(
        `<div style="min-width:236px;">
          <div style="background:linear-gradient(135deg, ${ks.color}, #0F172A);color:#FFFFFF;padding:10px 14px;">
            <div style="font-size:10px;font-weight:700;letter-spacing:0.06em;opacity:0.9;text-transform:uppercase;">${escapeHtml(b.code)} · ${escapeHtml(ks.label)}</div>
            <div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:13px;font-weight:800;margin-top:2px;line-height:1.25;">${escapeHtml(b.name)}</div>
          </div>
          <div style="padding:10px 14px;background:#FFFFFF;">
            <div style="font-size:11px;color:#475569;margin-bottom:6px;">${escapeHtml(formatLocationLine(b.campusArea, b.zone))}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
              <span style="font-size:12px;font-weight:700;color:${stat.urgent > 0 ? '#BE123C' : hasIssues ? '#1D4ED8' : '#047857'};">
                ${stat.count} open issue${stat.count === 1 ? '' : 's'}${stat.urgent > 0 ? ` (${stat.urgent} urgent)` : ''}
              </span>
              <span style="font-family:'JetBrains Mono',monospace;font-size:10px;color:#64748B;">${b.lat.toFixed(4)}°N</span>
            </div>
            <button type="button" data-report-building="${escapeHtml(b.id)}" style="width:100%;padding:7px 12px;border:none;border-radius:8px;background:${ks.color};color:#FFFFFF;font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;font-weight:700;cursor:pointer;">
              + Report Issue Here
            </button>
          </div>
        </div>`,
        { className: 'ucc-map-popup', closeButton: true, offset: [0, -14], autoPanPadding: [24, 24] }
      );

      marker.addTo(markersLayer);
      markerMapRef.current[b.id] = marker;
    }

    isRebuildingMarkersRef.current = false;
    if (activePopupIdRef.current && markerMapRef.current[activePopupIdRef.current]) {
      markerMapRef.current[activePopupIdRef.current].openPopup();
    }
  }, [
    matchingBuildings,
    buildingStats,
    selectedBuildingId,
    showHeatmap,
    colorMode,
    layerMode,
    searchQuery,
    kindFilter,
    mapZoom,
  ]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (matchingBuildings.length > 0) {
      flyToBuilding(matchingBuildings[0], 18, true);
    }
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setKindFilter('all');
    setAreaFilter('all');
    setDirectoryArea('all');
    setOnlyWithIssues(false);
    setOnlyOpen(true);
    const map = mapRef.current;
    if (map) {
      const bounds = L.latLngBounds(
        CAMPUS_BUILDINGS.map((b) => [b.lat, b.lng] as [number, number])
      );
      map.flyToBounds(bounds.pad(0.12), { duration: 0.7 });
    }
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    categoryFilter !== 'all' ||
    kindFilter !== 'all' ||
    areaFilter !== 'all' ||
    onlyWithIssues;

  return (
    <div className="space-y-5">
      {/* Header with vibrant accent band */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#0D9488] p-5 sm:p-6 text-white shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            University of Cape Coast Campus Map
          </h1>
          <p className="text-sm text-sky-100 mt-1 max-w-2xl">
            Explore {CAMPUS_BUILDINGS.length} real surveyed UCC buildings, halls, lecture theatres &amp; landmarks with live issue color-coding, satellite imagery, and interactive zone overlays.
          </p>
        </div>

        {/* Layer Switcher */}
        <div className="inline-flex items-center p-1 bg-white/15 backdrop-blur-sm border border-white/20 rounded-xl shrink-0">
          {(['satellite', 'street', 'light'] as MapLayerMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setLayerMode(mode)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap capitalize ${
                layerMode === mode
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-white/85 hover:text-white'
              }`}
            >
              {mode === 'satellite' ? 'Satellite' : mode === 'street' ? 'Street' : 'Light'}
            </button>
          ))}
        </div>
      </div>

      {/* Colorful Interactive Quick-Filter KPI Buttons */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setOnlyWithIssues(false);
            setKindFilter((k) => (k === 'hall' ? 'all' : 'hall'));
          }}
          className={`text-left p-3.5 rounded-xl border transition-all flex items-center gap-3 ${
            kindFilter === 'hall'
              ? 'bg-[#7C3AED] text-white border-[#7C3AED] shadow-md'
              : 'bg-[#F5F3FF] text-slate-900 border-[#DDD6FE] hover:border-[#7C3AED]'
          }`}
        >
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              kindFilter === 'hall' ? 'bg-white/20 text-white' : 'bg-[#7C3AED] text-white'
            }`}
          >
            <Home className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-display font-extrabold tabular-nums leading-none">
              {summaryCounts.halls}
            </p>
            <p className={`text-xs mt-1 truncate ${kindFilter === 'hall' ? 'text-purple-100' : 'text-slate-600'}`}>
              Halls &amp; Hostels
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setOnlyWithIssues(false);
            setKindFilter((k) => (k === 'lecture' ? 'all' : 'lecture'));
          }}
          className={`text-left p-3.5 rounded-xl border transition-all flex items-center gap-3 ${
            kindFilter === 'lecture'
              ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-md'
              : 'bg-[#EFF6FF] text-slate-900 border-[#BFDBFE] hover:border-[#2563EB]'
          }`}
        >
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              kindFilter === 'lecture' ? 'bg-white/20 text-white' : 'bg-[#2563EB] text-white'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-display font-extrabold tabular-nums leading-none">
              {summaryCounts.lectures}
            </p>
            <p className={`text-xs mt-1 truncate ${kindFilter === 'lecture' ? 'text-blue-100' : 'text-slate-600'}`}>
              Lecture Theatres
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setKindFilter('all');
            setOnlyWithIssues((p) => !p);
          }}
          className={`text-left p-3.5 rounded-xl border transition-all flex items-center gap-3 ${
            onlyWithIssues
              ? 'bg-[#0D9488] text-white border-[#0D9488] shadow-md'
              : 'bg-[#F0FDFA] text-slate-900 border-[#99F6E4] hover:border-[#0D9488]'
          }`}
        >
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              onlyWithIssues ? 'bg-white/20 text-white' : 'bg-[#0D9488] text-white'
            }`}
          >
            <Compass className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-display font-extrabold tabular-nums leading-none">
              {summaryCounts.activeBuildings}
            </p>
            <p className={`text-xs mt-1 truncate ${onlyWithIssues ? 'text-teal-100' : 'text-slate-600'}`}>
              Sites With Issues
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            const urgent = CAMPUS_BUILDINGS.find((b) => (buildingStats[b.id]?.urgent || 0) > 0);
            setShowHeatmap(true);
            if (urgent) flyToBuilding(urgent, 17, true);
          }}
          className="text-left p-3.5 rounded-xl border bg-[#FFF1F2] text-slate-900 border-[#FECDD3] hover:border-[#E11D48] hover:shadow-sm transition-all flex items-center gap-3"
        >
          <span className="w-9 h-9 rounded-lg bg-[#E11D48] text-white flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-display font-extrabold tabular-nums leading-none text-[#9F1239]">
              {summaryCounts.urgentBuildings}
            </p>
            <p className="text-xs mt-1 text-[#BE123C] truncate">
              Jump to Urgent
            </p>
          </div>
        </button>
      </div>

      {/* Search & Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs">
        <div className="flex flex-col md:flex-row gap-3">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#2563EB] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search any UCC building, acronym, or room (e.g. CALC 101, NLT, LLT, Casford, Oguaa, NEC, SRC)..."
              aria-label="Search UCC buildings and rooms"
              className="w-full pl-9 pr-9 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <select
              aria-label="Filter by UCC building type"
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as KindGroupFilter)}
              className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              {KIND_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter map by issue category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | IssueCategory)}
              className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              <option value="all">All categories</option>
              {Object.entries(CATEGORY_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.shortLabel}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Zone Jump, Map Overlays & Hotspot Tour Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 mr-1">
              <Navigation className="w-3.5 h-3.5" />
              Jump to:
            </span>
            {(Object.keys(AREA_BOUNDS) as AreaFilter[]).map((area) => {
              const isActive = areaFilter === area;
              const color = AREA_BOUNDS[area].color;
              return (
                <button
                  key={area}
                  type="button"
                  onClick={() => handleSelectArea(area)}
                  style={
                    isActive
                      ? { backgroundColor: color, borderColor: color, color: '#FFFFFF' }
                      : undefined
                  }
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                    isActive
                      ? 'shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {AREA_BOUNDS[area].label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setColorMode((m) => (m === 'category' ? 'urgency' : 'category'))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                colorMode === 'category'
                  ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              {colorMode === 'category' ? 'Color: Type' : 'Color: Urgency'}
            </button>

            <button
              type="button"
              onClick={() => setShowZones((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                showZones
                  ? 'bg-[#0D9488] border-[#0D9488] text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Hexagon className="w-3.5 h-3.5" />
              Zones
            </button>

            <button
              type="button"
              onClick={() => setShowHeatmap((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                showHeatmap
                  ? 'bg-[#E11D48] border-[#E11D48] text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Heatmap
            </button>

            <button
              type="button"
              onClick={() => setOnlyOpen((p) => !p)}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                onlyOpen
                  ? 'bg-[#0F172A] border-[#0F172A] text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {onlyOpen ? 'Open Only' : 'All Statuses'}
            </button>

            <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
              <button
                type="button"
                onClick={() => handleCycleHotspot(-1)}
                aria-label="Previous active campus hotspot"
                className="p-1.5 hover:bg-slate-200 text-slate-700 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-semibold text-slate-700 whitespace-nowrap">
                Tour Hotspots
              </span>
              <button
                type="button"
                onClick={() => handleCycleHotspot(1)}
                aria-label="Next active campus hotspot"
                className="p-1.5 hover:bg-slate-200 text-slate-700 transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <span className="font-mono tabular-nums text-slate-500">
              {matchingBuildings.length}/{CAMPUS_BUILDINGS.length}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Map + Inspector */}
      <div className="grid xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col shadow-sm">
          {/* Vibrant Color Legend */}
          <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/90 text-[11px] font-medium text-slate-700">
            {colorMode === 'category' ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {(['lecture', 'hall', 'academic', 'library', 'health', 'admin', 'transport', 'sports', 'landmark'] as BuildingKind[]).map(
                  (k) => (
                    <span key={k} className="inline-flex items-center gap-1 whitespace-nowrap">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: KIND_STYLE[k].color }}
                        aria-hidden="true"
                      />
                      {KIND_STYLE[k].label.split(' ')[0]}
                    </span>
                  )
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-600" aria-hidden="true" />
                  Urgent
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" aria-hidden="true" />
                  High
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
                  Active
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
                  Clear
                </span>
              </div>
            )}

            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 whitespace-nowrap shrink-0">
              <Layers className="w-3.5 h-3.5" />
              {layerMode === 'satellite'
                ? 'Esri Satellite'
                : layerMode === 'street'
                ? 'OSM Street'
                : 'CARTO Light'}
            </span>
          </div>

          {/* Live Leaflet Map Container */}
          <div className="relative flex-1 min-h-[480px] h-[540px] w-full bg-slate-100">
            <div
              ref={mapContainerRef}
              aria-label="Interactive colorful satellite and street map of University of Cape Coast"
              className="w-full h-full z-0"
            />
          </div>
        </div>

        {/* Selected Building Inspector */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col shadow-sm">
          {/* Colorful Inspector Header Banner */}
          <div
            className="p-5 text-white"
            style={{
              background: `linear-gradient(135deg, ${selectedKindStyle.color} 0%, #0F172A 100%)`,
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white/95">
                <SelectedKindIcon className="w-3.5 h-3.5" />
                {selectedBuilding.code} · {selectedKindStyle.label}
              </span>
              <span className="text-xs font-mono tabular-nums font-bold px-2 py-0.5 rounded-md bg-white/20">
                {selectedStat.count} open
              </span>
            </div>

            <h2 className="font-display text-lg font-extrabold leading-snug">
              {selectedBuilding.name}
            </h2>
            <p className="text-xs text-white/80 mt-1">
              {formatLocationLine(selectedBuilding.campusArea, selectedBuilding.zone)}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-white/70 mt-0.5">
              GPS: {selectedBuilding.lat.toFixed(6)}° N, {Math.abs(selectedBuilding.lng).toFixed(6)}° W
            </p>
          </div>

          <div className="p-5 flex-1 flex flex-col">
            <p className="text-xs text-slate-600 leading-relaxed">
              {selectedBuilding.description}
            </p>

            {/* Quick Room/Block Selector */}
            <div className="mt-4">
              <p className="text-[11px] font-bold text-slate-700 mb-2">
                Rooms, Blocks &amp; Areas (click to report directly)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {selectedBuilding.commonRooms.map((room) => (
                  <button
                    key={room}
                    type="button"
                    onClick={() => onReportAtBuilding(selectedBuilding.id, room)}
                    style={{
                      backgroundColor: selectedKindStyle.bgTint,
                      borderColor: `${selectedKindStyle.color}40`,
                    }}
                    className={`px-2.5 py-1 text-[11px] font-semibold border rounded-md transition-transform hover:scale-[1.02] whitespace-nowrap ${selectedKindStyle.textClass}`}
                  >
                    {room}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onReportAtBuilding(selectedBuilding.id)}
              style={{ backgroundColor: selectedKindStyle.color }}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white rounded-lg hover:opacity-95 transition-opacity whitespace-nowrap shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Report Issue Here
            </button>

            <div className="flex-1 pt-4 mt-4 border-t border-slate-100 space-y-2.5 overflow-y-auto max-h-[250px]">
              {selectedStat.issues.length === 0 ? (
                <div className="py-6 text-center rounded-lg bg-emerald-50/60 border border-emerald-100">
                  <p className="text-sm font-bold text-emerald-900">All clear here</p>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    No matching issues reported in {selectedBuilding.name}.
                  </p>
                </div>
              ) : (
                selectedStat.issues.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => onSelectIssue(issue.id)}
                    className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-[#2563EB] hover:bg-slate-50 transition-colors flex items-start gap-3"
                  >
                    <CategoryIconTile category={issue.category} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2">
                        {issue.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {issue.room} ·{' '}
                        <span className={PRIORITY_META[issue.priority].textColor}>
                          {PRIORITY_META[issue.priority].label}
                        </span>{' '}
                        · {STATUS_META[issue.status].label} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatRelativeTime(issue.createdAt)}
                        </span>
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Vibrant Searchable UCC Location Directory */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#2563EB]" />
              Complete UCC Campus Directory ({directoryBuildings.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any official UCC building, hall, or lecture theatre to fly to its exact location and open its quick-report card.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(AREA_BOUNDS) as AreaFilter[]).map((area) => {
              const isActive = directoryArea === area;
              const color = AREA_BOUNDS[area].color;
              return (
                <button
                  key={`dir-${area}`}
                  type="button"
                  onClick={() => setDirectoryArea(area)}
                  style={
                    isActive
                      ? { backgroundColor: color, borderColor: color, color: '#FFFFFF' }
                      : undefined
                  }
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                    isActive ? 'shadow-sm' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {AREA_BOUNDS[area].label}
                </button>
              );
            })}
          </div>
        </div>

        {directoryBuildings.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            No UCC locations match your current search or filter.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {directoryBuildings.map((building) => {
              const stat = buildingStats[building.id] || { count: 0, urgent: 0, high: 0 };
              const isSelected = building.id === selectedBuildingId;
              const ks = KIND_STYLE[building.kind];
              const Icon = ks.Icon;
              return (
                <button
                  key={building.id}
                  type="button"
                  onClick={() => {
                    flyToBuilding(building, 18, true);
                    mapContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  style={
                    isSelected
                      ? { backgroundColor: ks.bgTint, borderColor: ks.color }
                      : undefined
                  }
                  className={`text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 hover:shadow-sm ${
                    isSelected
                      ? 'shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 mt-0.5"
                    style={{ backgroundColor: ks.color }}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5 mb-0.5">
                      <span
                        className="text-[11px] font-mono font-bold truncate"
                        style={{ color: ks.color }}
                      >
                        {building.code}
                      </span>
                      {stat.count > 0 ? (
                        <span
                          className={`text-[11px] font-mono tabular-nums font-bold shrink-0 ${
                            stat.urgent > 0
                              ? 'text-rose-600'
                              : stat.high > 0
                              ? 'text-amber-600'
                              : 'text-[#2563EB]'
                          }`}
                        >
                          {stat.count} open
                        </span>
                      ) : (
                        <span className="text-[11px] text-emerald-600 font-medium shrink-0">Clear</span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-900 leading-snug line-clamp-1">
                      {building.name}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                      {AREA_BOUNDS[building.campusArea].label} · {ks.label}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
