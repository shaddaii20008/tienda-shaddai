import {
  LayoutDashboard, ShoppingCart, Package, Users, CreditCard,
  ShoppingBag, BarChart3, LineChart, Zap, Truck, Wallet, UserCog,
  ClipboardList, Plus, Tag, Trash2, Boxes, Landmark, PieChart, Settings,
} from 'lucide-react'

// Menú agrupado por función. Para agregar una pantalla nueva, solo añádela aquí
// (se usa en el menú de PC y en el del celular).
// Un grupo se muestra si el usuario tiene permiso a por lo menos una de sus pantallas.
export const menu = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard, permiso: 'dashboard' },
  { href: '/ventas', label: 'Ventas', icon: ShoppingCart, permiso: 'ventas' },
  {
    label: 'Inventario',
    icon: Boxes,
    children: [
      { href: '/inventario', label: 'Productos', icon: Package, permiso: 'inventario' },
      { href: '/conteo-inventario', label: 'Conteo de inventario', icon: ClipboardList, permiso: 'conteo' },
      { href: '/categorias', label: 'Categorías', icon: Tag, permiso: 'inventario' },
      { href: '/papelera', label: 'Papelera', icon: Trash2, permiso: 'inventario' },
    ],
  },
  {
    label: 'Compras',
    icon: ShoppingBag,
    children: [
      { href: '/compras', label: 'Nueva compra', icon: Plus, permiso: 'compras' },
      { href: '/proveedores', label: 'Proveedores', icon: Truck, permiso: 'proveedores' },
    ],
  },
  { href: '/clientes', label: 'Clientes', icon: Users, permiso: 'clientes' },
  {
    label: 'Dinero',
    icon: Landmark,
    children: [
      { href: '/caja', label: 'Caja', icon: Wallet, permiso: 'caja' },
      { href: '/creditos', label: 'Créditos', icon: CreditCard, permiso: 'creditos' },
    ],
  },
  {
    label: 'Análisis',
    icon: PieChart,
    children: [
      { href: '/reportes', label: 'Reportes', icon: BarChart3, permiso: 'reportes' },
      { href: '/estadisticas', label: 'Estadísticas', icon: LineChart, permiso: 'estadisticas' },
    ],
  },
  {
    label: 'Administración',
    icon: Settings,
    children: [
      { href: '/automatizaciones', label: 'Automatizaciones', icon: Zap, permiso: 'automatizaciones' },
      { href: '/usuarios', label: 'Usuarios', icon: UserCog, permiso: 'usuarios' },
    ],
  },
]

// Deja solo lo que el usuario puede ver; un grupo sin pantallas visibles desaparece.
export function filtrarMenu(items, tieneAcceso) {
  return items
    .map((l) => (l.children ? { ...l, children: l.children.filter((c) => tieneAcceso(c.permiso)) } : l))
    .filter((l) => (l.children ? l.children.length > 0 : tieneAcceso(l.permiso)))
}
