'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import { LayoutDashboard, ShoppingCart, Package, Users, Landmark, Menu, Sparkles } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { colorAvatar, inicialDe } from '@/lib/avatarColor'

// Pestañas de la barra inferior (solo iconos, como una app). Lo demás está en «Más» (el menú completo).
const PESTANAS = [
  { href: '/', label: 'Inicio', icon: LayoutDashboard, permiso: 'dashboard' },
  { href: '/ventas', label: 'Ventas', icon: ShoppingCart, permiso: 'ventas' },
  { href: '/inventario', label: 'Productos', icon: Package, permiso: 'inventario' },
  { href: '/clientes', label: 'Clientes', icon: Users, permiso: 'clientes' },
  { href: '/caja', label: 'Caja', icon: Landmark, permiso: 'caja' },
]

// Pantallas del menú que también pertenecen a una pestaña (para marcarla activa)
function pestanaActiva(pathname, href) {
  if (href === '/') return pathname === '/'
  if (href === '/inventario') return ['/inventario', '/conteo-inventario', '/categorias', '/papelera'].some((r) => pathname.startsWith(r))
  if (href === '/caja') return ['/caja', '/creditos'].some((r) => pathname.startsWith(r))
  return pathname.startsWith(href)
}

/*
  Barra superior + barra inferior flotante para celular (hasta 767px). En computadora no se muestran.
  - Superior: avatar, saludo y fecha; a la derecha el asistente de IA.
  - Inferior: vidrio flotante con solo iconos; la pestaña activa va en negro. El último icono abre el menú completo.
*/
export default function BarraMovil({ userName = 'Usuario', onMenu, onAsistente }) {
  const pathname = usePathname()
  const [permisos, setPermisos] = useState(null)

  useEffect(() => {
    async function cargar() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: perfil } = await supabase.from('perfiles').select('permisos').eq('id', user.id).single()
      setPermisos(perfil?.permisos || null)
    }
    cargar()
  }, [])

  const visibles = PESTANAS.filter((p) => !permisos || !p.permiso || !!permisos[p.permiso])
  const fecha = new Date().toLocaleDateString('es-GT', { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <>
      <header className="md:hidden fixed top-0 inset-x-0 z-30 px-4 pt-3 pb-2.5 flex items-center justify-between gap-3 bg-white/60 backdrop-blur-xl border-b border-white/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-white font-display text-sm font-bold shrink-0"
            style={{ backgroundColor: colorAvatar(userName) }}
          >
            {inicialDe(userName)}
          </div>
          <div className="min-w-0">
            <p className="font-display text-base font-bold tracking-tight text-neutral-900 truncate leading-tight">Hola, {userName}</p>
            <p className="text-[11px] text-neutral-600 leading-tight">{fecha}</p>
          </div>
        </div>
        <button onClick={onAsistente} aria-label="Asistente de IA" className="icon-btn !w-10 !h-10">
          <Sparkles size={18} />
        </button>
      </header>

      <nav
        aria-label="Menú inferior"
        className="md:hidden fixed bottom-3 inset-x-3 z-30 tarjeta-fuerte !rounded-[24px] px-1.5 py-1.5 grid items-center"
        style={{ gridTemplateColumns: `repeat(${visibles.length + 1}, minmax(0, 1fr))` }}
      >
        {visibles.map((p) => {
          const activa = pestanaActiva(pathname, p.href)
          const Icono = p.icon
          return (
            <Link
              key={p.href}
              href={p.href}
              aria-label={p.label}
              aria-current={activa ? 'page' : undefined}
              className="relative flex items-center justify-center py-3 rounded-[18px] text-neutral-600"
            >
              {activa && (
                <motion.span
                  layoutId="pestana-movil"
                  className="absolute inset-0 bg-neutral-900 rounded-[18px]"
                  transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                />
              )}
              <Icono size={21} strokeWidth={1.75} className={`relative ${activa ? 'text-white' : ''}`} />
            </Link>
          )
        })}
        <button
          type="button"
          onClick={onMenu}
          aria-label="Más opciones"
          className="flex items-center justify-center py-3 rounded-[18px] text-neutral-600"
        >
          <Menu size={21} strokeWidth={1.75} />
        </button>
      </nav>
    </>
  )
}
