import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FilePen,
  CloudCog,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Calculator,
  LogOut,
  Building2,
  Database,
  Download,
  Table,
  FileSpreadsheet,
  Bell,
  ListTree,
  BookText,
  BookMarked,
  BookUp,
  BookDown,
  Combine,
  Star,
  UserCog,
  FilePlus2,
  Wallet,
  ShieldCheck,
  CalendarCheck2,
  ClipboardCheck,
  ArchiveRestore,
  Scale,
  History,
  Users,
  Percent,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useTheme, PRESETS, CATEGORY_COLORS } from '../../context/ThemeContext';
import { useAuthStore } from '../../stores/authStore';

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  onLogout: () => void;
}

const menuCategories = [
  {
    title: 'Principal',
    items: [
      { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
      { path: '/centro-control', icon: ClipboardCheck, label: 'Centro de Control' },
      { path: '/alertas', icon: Bell, label: 'Alertas Tributarias' },
      { path: '/multi-empresa', icon: Building2, label: 'Multi-Empresa' },
    ]
  },
  {
    title: 'Contabilidad',
    items: [
      { path: '/plan-cuentas', icon: ListTree, label: 'Plan de Cuentas' },
      { path: '/asientos', icon: FilePen, label: 'Asientos Contables' },
      { path: '/libro-diario', icon: BookText, label: 'Libro Diario' },
      { path: '/libro-mayor', icon: BookMarked, label: 'Libro Mayor' },
      { path: '/balance-8-columnas', icon: Table, label: 'Balance 8 Col.' },
      { path: '/estados-financieros', icon: BarChart3, label: 'Estados Financieros' },
    ]
  },
  {
    title: 'Compra y Venta',
    items: [
      { path: '/sincronizacion-sii', icon: CloudCog, label: 'Sincronizar SII' },
      { path: '/ingreso-documento', icon: FilePlus2, label: 'Ingreso de Documentos' },
      { path: '/libro-ventas', icon: BookUp, label: 'Libro Ventas' },
      { path: '/libro-compras', icon: BookDown, label: 'Libro Compras' },
      { path: '/f29', icon: FileSpreadsheet, label: 'Borrador F29' },
      { path: '/conciliacion-tributaria', icon: Scale, label: 'Conciliación Tributaria' },
    ]
  },
  {
    title: 'Clientes y Cobros',
    items: [
      { path: '/cuenta-corriente', icon: Wallet, label: 'Cuenta Corriente' },
      { path: '/proveedores', icon: Users, label: 'Proveedores' },
    ]
  },
  {
    title: 'Remuneraciones',
    items: [
      { path: '/remuneraciones', icon: Wallet, label: 'Liquidaciones' },
      { path: '/indicadores-previred', icon: Percent, label: 'Indicadores Previred' },
    ]
  },
  {
    title: 'Activos',
    items: [
      { path: '/activo-fijo', icon: Calculator, label: 'Activo Fijo' },
    ]
  },
  {
    title: 'Herramientas y Cierres',
    items: [
      { path: '/periodos',            icon: CalendarCheck2, label: 'Períodos Contables' },
      { path: '/tablas-sii',          icon: Database,      label: 'Tablas SII' },
      { path: '/backup',              icon: Download,      label: 'Backup' },
      { path: '/papelera',            icon: ArchiveRestore, label: 'Papelera y Anulados' },
      { path: '/control-integridad',  icon: ShieldCheck,   label: 'Control de Integridad' },
      { path: '/auditoria',           icon: History,       label: 'Log de Auditoría' },
      { path: '/usuarios',             icon: UserCog,       label: 'Usuarios' },
    ]
  }
];

// Índice path → item, para resolver favoritos
const ALL_ITEMS = menuCategories.flatMap(c => c.items);

// v2: por defecto solo abre Principal y la seccion en uso, para que el menu quepa.
const LS_CATEGORIAS = 'sidebar_categorias_abiertas_v2';
const LS_FAVORITOS = 'sidebar_favoritos';

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function Sidebar({ collapsed, onToggle, onLogout }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { state } = useApp();
  const { theme } = useTheme();
  const isLight = (PRESETS[theme.preset] ?? PRESETS.tinta).chrome === 'light';
  const rol = useAuthStore(s => s.user?.rol);
  const esAdmin = rol === 'admin' || rol === 'administrador';
  // Supervisor: "administrador" de su propia empresa — ve Usuarios y
  // Auditoría igual que un admin, pero acotado a su empresa (lo aplica el
  // backend; aquí solo se decide si el ítem del menú aparece).
  const esAdminOSupervisor = esAdmin || rol === 'supervisor';
  // Permiso puntual (no depende del rol): un contador/usuario puede tener
  // bloqueado el modulo de Remuneraciones. admin y supervisor nunca se ven
  // afectados (ver middlewares/permisos.js en el backend).
  const accesoRemuneraciones = useAuthStore(s => s.user?.accesoRemuneraciones);
  const sinAccesoRemuneraciones = !esAdminOSupervisor && accesoRemuneraciones === false;

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  // "Usuarios" y "Log de Auditoría" solo los ve quien administra (admin
  // global o supervisor de su empresa) — el resto de roles ni sabe que
  // existen.
  const categoriasVisibles = (esAdminOSupervisor
    ? menuCategories
    : menuCategories.map(c => ({ ...c, items: c.items.filter(i => i.path !== '/usuarios' && i.path !== '/auditoria') }))
  ).filter(c => !(sinAccesoRemuneraciones && c.title === 'Remuneraciones'));

  // ── Categorías colapsables (persistidas) ───────────────────────────────
  const [openCategories, setOpenCategories] = React.useState<Record<string, boolean>>(() =>
    loadJSON<Record<string, boolean>>(LS_CATEGORIAS, Object.fromEntries(menuCategories.map(c => [c.title, c.title === 'Principal'])))
  );

  React.useEffect(() => {
    localStorage.setItem(LS_CATEGORIAS, JSON.stringify(openCategories));
  }, [openCategories]);

  // Auto-expandir la categoría que contiene la ruta activa
  React.useEffect(() => {
    // En el celular, elegir una pantalla cierra el menu.
    if (window.innerWidth < 768 && !collapsed) onToggle();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Al cambiar de pantalla quedan abiertas Principal y la seccion en uso.
  React.useEffect(() => {
    const cat = menuCategories.find(c => c.items.some(i => isActive(i.path)));
    if (cat) setOpenCategories({ Principal: true, [cat.title]: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const toggleCategory = (title: string) =>
    setOpenCategories(prev => ({ ...prev, [title]: !prev[title] }));

  // ── Favoritos (persistidos) ────────────────────────────────────────────
  const [favoritos, setFavoritos] = React.useState<string[]>(() =>
    loadJSON<string[]>(LS_FAVORITOS, [])
  );

  React.useEffect(() => {
    localStorage.setItem(LS_FAVORITOS, JSON.stringify(favoritos));
  }, [favoritos]);

  const toggleFavorito = (path: string) =>
    setFavoritos(prev => (prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]));

  const favoritosItems = favoritos
    .map(p => ALL_ITEMS.find(i => i.path === p))
    .filter((i): i is (typeof ALL_ITEMS)[number] => Boolean(i));

  // ── Badges de notificación ─────────────────────────────────────────────
  const alertasActivas = ((state as unknown as { alertas?: { leida?: boolean }[] }).alertas ?? []).filter(a => !a.leida).length;

  const BADGE_MAP: Record<string, number> = {
    '/alertas': alertasActivas,
  };

  // ── Render de un ítem del menú ─────────────────────────────────────────
  // categoryColor: solo se usa en modo claro (preset "blanco"), un color por categoría.
  const renderItem = (item: (typeof ALL_ITEMS)[number], categoryColor?: string) => {
    const Icon = item.icon;
    const active = isActive(item.path);
    const esFavorito = favoritos.includes(item.path);
    const dotColor = categoryColor ?? 'var(--accent-color)';

    return (
      <li key={item.path} className="group/item relative">
        <button
          onClick={() => navigate(item.path)}
          aria-label={item.label}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg
            transition-[background-color,color] duration-150
            active:scale-[0.97] relative
            focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none
            ${collapsed ? 'justify-center' : ''}
          `}
          style={
            active
              ? isLight
                ? { background: `color-mix(in srgb, ${dotColor} 12%, white)`, color: dotColor, fontWeight: 600 }
                : { background: 'var(--accent-color)', color: '#fff' }
              : { color: 'var(--sidebar-fg-muted)' }
          }
          onMouseEnter={e => { if (!active) { e.currentTarget.style.background = 'var(--sidebar-hover)'; e.currentTarget.style.color = 'var(--sidebar-fg)'; } }}
          onMouseLeave={e => { if (!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sidebar-fg-muted)'; } }}
          title={collapsed ? item.label : undefined}
        >
          <span className="relative flex-shrink-0">
            <Icon size={18} />
            {/* Badge sobre ícono (solo cuando collapsed) */}
            {collapsed && BADGE_MAP[item.path] > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-3.5 rounded-full bg-red-500 text-white text-[8px] font-bold flex items-center justify-center px-0.5">
                {BADGE_MAP[item.path] > 9 ? '9+' : BADGE_MAP[item.path]}
              </span>
            )}
          </span>
          <span
            className="text-[13px] font-medium overflow-hidden whitespace-nowrap flex-1 text-left"
            style={{
              maxWidth:  collapsed ? 0      : 160,
              opacity:   collapsed ? 0      : 1,
              transition: 'max-width 250ms cubic-bezier(0.23,1,0.32,1), opacity 180ms ease-out',
            }}
          >
            {item.label}
          </span>
          {/* Badge al lado del label (solo cuando expandido) */}
          {!collapsed && BADGE_MAP[item.path] > 0 && (
            <span className="flex-shrink-0 min-w-[18px] h-[18px] rounded-full bg-red-500/90 text-white text-[9px] font-bold flex items-center justify-center px-1">
              {BADGE_MAP[item.path] > 9 ? '9+' : BADGE_MAP[item.path]}
            </span>
          )}
        </button>
        {/* Estrella de favorito (al hover, solo expandido) */}
        {!collapsed && (
          <button
            onClick={(e) => { e.stopPropagation(); toggleFavorito(item.path); }}
            aria-label={esFavorito ? `Quitar ${item.label} de favoritos` : `Agregar ${item.label} a favoritos`}
            className={`absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded
              transition-opacity focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none
              ${esFavorito ? 'opacity-100 text-amber-400' : 'opacity-0 group-hover/item:opacity-100 hover:text-amber-300'}`}
            style={!esFavorito ? { color: 'var(--sidebar-fg-faint)' } : undefined}
          >
            <Star size={12} fill={esFavorito ? 'currentColor' : 'none'} />
          </button>
        )}
      </li>
    );
  };

  return (
    <aside
      className={`cc-sidebar fixed left-0 top-0 h-full z-40 flex flex-col
        transition-[width,transform] duration-300
        ${collapsed ? 'w-[70px] md:translate-x-0 -translate-x-full' : 'w-[220px] translate-x-0'}`}
      style={{ background: 'var(--sidebar-bg)', color: 'var(--sidebar-fg)', boxShadow: isLight ? '1px 0 0 var(--sidebar-border)' : 'none' }}
    >
      {/* Logo */}
      <div className="h-16 flex items-center justify-between px-4" style={{ borderBottom: '1px solid var(--sidebar-border)' }}>
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 bg-accent rounded-lg flex items-center justify-center flex-shrink-0">
              <span className="font-bold text-white font-display text-xs">V&A</span>
            </div>
            <span className="font-semibold text-sm font-display truncate" style={{ color: 'var(--sidebar-fg)' }}>Valenzuela & Asociados</span>
          </div>
        )}
        {collapsed && (
          <div className="w-8 h-8 bg-accent rounded-lg flex items-center justify-center mx-auto">
            <span className="font-bold text-white font-display text-xs">V&A</span>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 overflow-y-auto custom-scrollbar">
        <div className="space-y-4 px-2">
          {/* Favoritos */}
          {favoritosItems.length > 0 && (
            <div>
              {!collapsed && (
                <h4 className="px-3 mb-2 text-[10px] font-bold text-amber-500 uppercase tracking-widest flex items-center gap-1">
                  <Star size={10} fill="currentColor" /> Favoritos
                </h4>
              )}
              {collapsed && <div className="h-4"></div>}
              <ul className="space-y-0.5">
                {favoritosItems.map(item => renderItem(item))}
              </ul>
            </div>
          )}

          {categoriasVisibles.map((category) => {
            const isOpen = collapsed ? true : (openCategories[category.title] ?? false);
            const categoryColor = isLight ? (CATEGORY_COLORS[category.title] ?? 'var(--accent-color)') : undefined;
            return (
              <div key={category.title}>
                {!collapsed && (
                  <button
                    onClick={() => toggleCategory(category.title)}
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'Colapsar' : 'Expandir'} categoría ${category.title}`}
                    className="w-full px-3 mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest
                      transition-colors rounded
                      focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                    style={{ color: 'var(--sidebar-fg-faint)' }}
                  >
                    <span>{category.title}</span>
                    <ChevronDown
                      size={12}
                      className={`transition-transform duration-200 ${isOpen ? '' : '-rotate-90'}`}
                    />
                  </button>
                )}
                {collapsed && <div className="h-4"></div>}
                <div
                  className="grid transition-[grid-template-rows] duration-200 ease-out"
                  style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}
                >
                  <div className="overflow-hidden">
                    <ul className="space-y-0.5">
                      {category.items.map(item => renderItem(item, categoryColor))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Footer */}
      <div className="p-2" style={{ borderTop: '1px solid var(--sidebar-border)' }}>
        <button
          onClick={() => navigate('/configuracion')}
          aria-label="Configuración"
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg active:scale-[0.97]
            transition-[background-color,color] duration-150
            focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none
            ${collapsed ? 'justify-center' : ''}
          `}
          style={{ color: 'var(--sidebar-fg-muted)' }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--sidebar-hover)'; e.currentTarget.style.color = 'var(--sidebar-fg)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sidebar-fg-muted)'; }}
          title={collapsed ? 'Configuración' : undefined}
        >
          <Settings size={20} className="flex-shrink-0" />
          <span
            className="text-sm font-medium overflow-hidden whitespace-nowrap"
            style={{
              maxWidth:  collapsed ? 0      : 160,
              opacity:   collapsed ? 0      : 1,
              transition: 'max-width 250ms cubic-bezier(0.23,1,0.32,1), opacity 180ms ease-out',
            }}
          >
            Configuración
          </span>
        </button>

        <button
          onClick={onToggle}
          aria-label={collapsed ? 'Expandir sidebar' : 'Contraer sidebar'}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 mt-1 rounded-lg active:scale-[0.97]
            transition-[background-color,color] duration-150
            focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          style={{ color: 'var(--sidebar-fg-faint)' }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--sidebar-hover)'; e.currentTarget.style.color = 'var(--sidebar-fg)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sidebar-fg-faint)'; }}
        >
          {collapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          <span
            className="text-xs overflow-hidden whitespace-nowrap"
            style={{
              maxWidth:  collapsed ? 0   : 60,
              opacity:   collapsed ? 0   : 1,
              transition: 'max-width 250ms cubic-bezier(0.23,1,0.32,1), opacity 180ms ease-out',
            }}
          >
            Contraer
          </span>
        </button>
      </div>

      {/* User Info */}
      <div className="p-4" style={{ borderTop: '1px solid var(--sidebar-border)' }}>
        {!collapsed ? (
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-accent rounded-full flex items-center justify-center">
              <span className="text-sm font-semibold text-white">AD</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate" style={{ color: 'var(--sidebar-fg)' }}>{state.configuracion.razonSocial || state.configuracion.nombreFantasia}</p>
              <p className="text-xs truncate" style={{ color: 'var(--sidebar-fg-faint)' }}>{state.configuracion.rut}</p>
            </div>
            <button
              onClick={onLogout}
              aria-label="Cerrar sesión"
              className="p-1.5 rounded transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              style={{ color: 'var(--sidebar-fg-faint)' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--sidebar-hover)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              title="Cerrar sesión"
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="w-9 h-9 bg-accent rounded-full flex items-center justify-center">
              <span className="text-sm font-semibold text-white">AD</span>
            </div>
            <button
              onClick={onLogout}
              aria-label="Cerrar sesión"
              className="p-1.5 rounded transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              style={{ color: 'var(--sidebar-fg-faint)' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--sidebar-hover)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              title="Cerrar sesión"
            >
              <LogOut size={16} />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
