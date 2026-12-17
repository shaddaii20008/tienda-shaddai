'use client'

import { useState, useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  LayoutDashboard, ShoppingCart, Package, Users, CreditCard,
  ShoppingBag, BarChart3, LineChart, Zap, ChevronDown,
  LogOut, X, Truck, Wallet, Plus, ClipboardList, UserCog, Tag, Trash2,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import AperturaCajaDiaria from '@/components/AperturaCajaDiaria'
import { colorAvatar, inicialDe } from '@/lib/avatarColor'
import { menu, filtrarMenu } from '@/lib/menu'

export default function MobileSidebar({ isOpen, onClose, userName = 'Usuario' }) {
  const pathname = usePathname()
  const router = useRouter()
  const [grupoAbierto, setGrupoAbierto] = useState(null)
  const [permisos, setPermisos] = useState(null) // null = todavía cargando (no restringe nada)

  useEffect(() => {
    async function cargarPermisos() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: perfil } = await supabase.from('perfiles').select('permisos').eq('id', user.id).single()
      setPermisos(perfil?.permisos || null)
    }
    cargarPermisos()
  }, [])

  function tieneAcceso(permiso) {
    if (!permisos) return true
    if (!permiso) return true
    return !!permisos[permiso]
  }

  const linksVisibles = filtrarMenu(menu, tieneAcceso)

  // Grupo donde está la pantalla actual: se abre solo al entrar a una de sus pantallas
  const grupoActual = linksVisibles.find((l) => l.children?.some((c) => c.href === pathname))?.label

  useEffect(() => {
    if (grupoActual) setGrupoAbierto(grupoActual)
  }, [grupoActual])

  async function cerrarSesion() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-neutral-900/25 backdrop-blur-sm z-40 md:hidden"
          />
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'tween', duration: 0.25 }}
            className="fixed left-0 top-0 h-screen w-72 tarjeta-fuerte !rounded-none !rounded-r-[28px] z-50 md:hidden flex flex-col px-3 py-4 shadow-ios-lg"
          >
            <div className="flex items-center justify-between px-2 mb-5">
              <div className="flex items-center gap-2">
                <img src="/logo-icono.png" alt="Tienda Shaddai" className="h-8 w-auto" />
                <p className="font-display text-sm font-bold tracking-tight text-neutral-900">TIENDA SHADDAI</p>
              </div>
              <button
                onClick={onClose}
                className="icon-btn"
              >
                <X size={18} />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto space-y-0.5">
              {linksVisibles.map((l) => {
                if (l.children) {
                  const Icon = l.icon
                  const rutaEnGrupo = grupoActual === l.label
                  const expandido = grupoAbierto === l.label
                  return (
                    <div key={l.label}>
                      <button
                        onClick={() => setGrupoAbierto(expandido ? null : l.label)}
                        className={`relative w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-full text-sm font-display transition-colors ${
                          rutaEnGrupo && !expandido ? 'bg-neutral-900 text-white font-semibold' : 'text-neutral-600 hover:bg-white/70'
                        }`}
                      >
                        <Icon size={17} />
                        <span className="flex-1 text-left">{l.label}</span>
                        <ChevronDown size={15} className={`transition-transform ${expandido ? 'rotate-180' : ''}`} />
                      </button>

                      {expandido && (
                        <div className="mt-0.5 ml-4 pl-3 border-l-2 border-white space-y-0.5">
                          {l.children.map((c) => {
                            const CIcon = c.icon
                            const active = pathname === c.href
                            return (
                              <Link
                                key={c.href}
                                href={c.href}
                                onClick={onClose}
                                className={`flex items-center gap-2.5 px-3.5 py-2 rounded-full text-sm transition-colors ${
                                  active ? 'bg-white text-neutral-900 font-semibold' : 'text-neutral-600 hover:bg-white/70'
                                }`}
                              >
                                {CIcon && <CIcon size={15} />}
                                {c.label}
                              </Link>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                }

                const Icon = l.icon
                const active = pathname === l.href
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={onClose}
                    className={`relative flex items-center gap-2.5 px-3.5 py-2.5 rounded-full text-sm font-display transition-colors ${
                      active ? 'text-white font-semibold' : 'text-neutral-600 hover:bg-white/70'
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="mobile-sidebar-active-pill"
                        className="absolute inset-0 bg-neutral-900 rounded-full -z-10"
                        transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                      />
                    )}
                    <Icon size={17} className="relative z-10" />
                    <span className="relative z-10">{l.label}</span>
                  </Link>
                )
              })}
            </nav>

            <div className="mt-4 pt-3 border-t border-white/80 space-y-0.5">
              <AperturaCajaDiaria />

              {tieneAcceso('configuracion') && (
                <Link
                  href="/configuracion"
                  onClick={onClose}
                  className="flex items-center gap-2.5 px-3.5 py-2 rounded-full text-sm text-neutral-600 hover:bg-white/70"
                >
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0"
                    style={{ backgroundColor: colorAvatar(userName) }}
                  >
                    {inicialDe(userName)}
                  </div>
                  <span className="truncate">{userName}</span>
                </Link>
              )}
              <button
                onClick={cerrarSesion}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-full text-sm text-tertiary-500 hover:bg-tertiary-50"
              >
                <LogOut size={17} /> Cerrar sesión
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
