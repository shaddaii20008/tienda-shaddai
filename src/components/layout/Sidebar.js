'use client'

import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  LayoutDashboard, ShoppingCart, Package, Users, CreditCard,
  ShoppingBag, FileText, BarChart3, LineChart, Zap, ChevronDown, ChevronsLeft, ChevronsRight,
  LogOut, Truck, Wallet, UserCog, ClipboardList, Plus, Tag, Trash2,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import AperturaCajaDiaria from '@/components/AperturaCajaDiaria'
import { colorAvatar, inicialDe } from '@/lib/avatarColor'
import { menu, filtrarMenu } from '@/lib/menu'

const CLAVE_COLAPSADO = 'shaddai_sidebar_colapsado'

export default function Sidebar({ onAbrirAsistente, userName = 'Usuario' }) {
  const pathname = usePathname()
  const router = useRouter()
  const [grupoAbierto, setGrupoAbierto] = useState(null)
  // Menú flotante de la barra colapsada: se dibuja fuera de la barra (portal) para que nada lo recorte
  const [flotante, setFlotante] = useState(null)
  const temporizadorFlotante = useRef(null)

  function abrirFlotante(e, l) {
    clearTimeout(temporizadorFlotante.current)
    const r = e.currentTarget.getBoundingClientRect()
    setFlotante({ label: l.label, children: l.children || null, top: r.top, left: r.right + 8 })
  }
  function mantenerFlotante() {
    clearTimeout(temporizadorFlotante.current)
  }
  function cerrarFlotante(conRetraso = true) {
    clearTimeout(temporizadorFlotante.current)
    if (!conRetraso) return setFlotante(null)
    temporizadorFlotante.current = setTimeout(() => setFlotante(null), 180)
  }
  const [permisos, setPermisos] = useState(null)
  const [colapsado, setColapsado] = useState(true) // colapsado por defecto

  useEffect(() => {
    const guardado = typeof window !== 'undefined' && localStorage.getItem(CLAVE_COLAPSADO)
    // Si nunca lo ha tocado, se queda colapsado (por defecto). Si ya eligió antes, respeta su elección.
    if (guardado === '0') setColapsado(false)
    else setColapsado(true)
  }, [])

  function alternarColapsado() {
    const nuevo = !colapsado
    setColapsado(nuevo)
    localStorage.setItem(CLAVE_COLAPSADO, nuevo ? '1' : '0')
  }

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

  useEffect(() => { setFlotante(null) }, [pathname, colapsado])

  async function cerrarSesion() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <aside
      className={`hidden md:flex md:flex-col shrink-0 h-[calc(100vh-24px)] sticky top-3 my-3 ml-3 glass rounded-3xl shadow-ios px-3 py-4 transition-all duration-300 relative z-30 ${
        colapsado ? 'w-20' : 'w-72'
      }`}
    >
      <div className={`flex items-center mb-5 ${colapsado ? 'justify-center px-0' : 'justify-between px-3'}`}>
        <div>
          <img
            src={colapsado ? '/logo-icono.png' : '/logo.png'}
            alt="Tienda Shaddai"
            className="h-9 w-auto"
          />
          {!colapsado && <p className="text-[10px] text-neutral-500 mt-1.5 ml-0.5">Sistema Inteligente de Gestión</p>}
        </div>
      </div>

      <button
        onClick={alternarColapsado}
        className="absolute -right-3 top-16 w-6 h-6 rounded-md bg-white border border-neutral-200 flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-50 shadow-md z-10"
        title={colapsado ? 'Expandir menú' : 'Colapsar menú'}
      >
        {colapsado ? <ChevronsRight size={13} /> : <ChevronsLeft size={13} />}
      </button>

      <nav className="flex-1 space-y-1 px-1">
        {linksVisibles.map((l) => {
          if (l.children) {
            const Icon = l.icon
            const rutaEnGrupo = grupoActual === l.label
            const expandido = grupoAbierto === l.label
            if (colapsado) {
              return (
                <div key={l.label} onMouseEnter={(e) => abrirFlotante(e, l)} onMouseLeave={() => cerrarFlotante()}>
                  <div
                    className={`flex items-center justify-center py-2.5 rounded-2xl transition-colors cursor-default ${
                      rutaEnGrupo ? 'bg-primary-400 text-neutral-900' : flotante?.label === l.label ? 'bg-neutral-100 text-neutral-700' : 'text-neutral-500'
                    }`}
                  >
                    <Icon size={18} />
                  </div>
                </div>
              )
            }
            return (
              <div key={l.label}>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setGrupoAbierto(expandido ? null : l.label)}
                  className={`relative w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-sm transition-colors ${
                    rutaEnGrupo && !expandido ? 'bg-primary-400 text-neutral-900 font-semibold shadow-ios' : 'text-neutral-600 hover:bg-white/60'
                  }`}
                >
                  <Icon size={17} />
                  <span className="flex-1 text-left">{l.label}</span>
                  <ChevronDown size={15} className={`transition-transform duration-300 ${expandido ? 'rotate-180' : ''}`} />
                </motion.button>

                {expandido && (
                  <div className="mt-1 ml-4 pl-3 border-l-2 border-primary-100 space-y-1">
                    {l.children.map((c) => {
                      const CIcon = c.icon
                      const active = pathname === c.href
                      return (
                        <motion.div key={c.href} whileTap={{ scale: 0.97 }}>
                        <Link
                          href={c.href}
                          className={`relative flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm transition-colors ${
                            active ? 'bg-primary-50 text-primary-700 font-semibold' : 'text-neutral-500 hover:bg-white/60'
                          }`}
                        >
                          {CIcon && <CIcon size={15} />}
                          {c.label}
                        </Link>
                        </motion.div>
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
            <motion.div key={l.href} whileTap={{ scale: 0.97 }} onMouseEnter={colapsado ? (e) => abrirFlotante(e, l) : undefined} onMouseLeave={colapsado ? () => cerrarFlotante() : undefined}>
            <Link
              href={l.href}
              className={`relative flex items-center gap-2.5 py-2.5 rounded-2xl text-sm transition-colors ${
                colapsado ? 'justify-center' : 'px-3.5'
              } ${
                active ? 'text-neutral-900 font-semibold' : 'text-neutral-600 hover:bg-white/60'
              }`}
            >
              {active && (
                <motion.div
                  layoutId="sidebar-active-pill"
                  className="absolute inset-0 bg-primary-400 rounded-2xl -z-10 shadow-ios"
                  transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
                />
              )}
              <Icon size={17} className="relative z-10 shrink-0" />
              {!colapsado && <span className="relative z-10">{l.label}</span>}
            </Link>

            </motion.div>
          )
        })}
      </nav>

      <div className="mt-4 pt-3 border-t border-neutral-200/60 space-y-1 px-1">
        <div className={colapsado ? 'flex justify-center' : 'px-1'}>
          <AperturaCajaDiaria />
        </div>

        {tieneAcceso('configuracion') && (
          <div className={colapsado ? 'relative group' : ''}>
            <Link
              href="/configuracion"
              className={`flex items-center gap-2.5 py-2 rounded-xl text-sm text-neutral-600 hover:bg-white/60 ${colapsado ? 'justify-center' : 'px-3.5'}`}
            >
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0"
                style={{ backgroundColor: colorAvatar(userName) }}
              >
                {inicialDe(userName)}
              </div>
              {!colapsado && <span className="truncate">{userName}</span>}
            </Link>
            {colapsado && (
              <div className="absolute left-full top-1/2 -translate-y-1/2 pl-2 z-20 hidden group-hover:block whitespace-nowrap">
                <span className="bg-neutral-900 text-white text-xs font-medium rounded-lg px-2.5 py-1.5 shadow-ios-lg">{userName} — Configuración</span>
              </div>
            )}
          </div>
        )}

        <div className={colapsado ? 'relative group' : ''}>
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={cerrarSesion}
            className={`w-full flex items-center gap-2.5 py-2 rounded-xl text-sm text-tertiary-500 hover:bg-tertiary-50 ${colapsado ? 'justify-center' : 'px-3.5'}`}
          >
            <LogOut size={17} /> {!colapsado && 'Cerrar sesión'}
          </motion.button>
          {colapsado && (
            <div className="absolute left-full top-1/2 -translate-y-1/2 pl-2 z-20 hidden group-hover:block whitespace-nowrap">
              <span className="bg-neutral-900 text-white text-xs font-medium rounded-lg px-2.5 py-1.5 shadow-ios-lg">Cerrar sesión</span>
            </div>
          )}
        </div>
      </div>

      {colapsado && flotante && typeof document !== 'undefined' && createPortal(
        <div
          style={{ position: 'fixed', top: flotante.top, left: flotante.left, zIndex: 200 }}
          onMouseEnter={mantenerFlotante}
          onMouseLeave={() => cerrarFlotante()}
        >
          {flotante.children ? (
            <div className="bg-neutral-900 text-white rounded-2xl shadow-ios-lg py-1.5 min-w-[170px] overflow-hidden">
              <p className="text-[10px] font-semibold text-neutral-400 uppercase px-3 pt-1 pb-1.5">{flotante.label}</p>
              {flotante.children.map((c) => {
                const CIcon = c.icon
                return (
                  <Link
                    key={c.href}
                    href={c.href}
                    onClick={() => cerrarFlotante(false)}
                    className={`flex items-center gap-2 px-3 py-2 text-sm whitespace-nowrap hover:bg-neutral-800 transition-colors ${
                      pathname === c.href ? 'bg-neutral-800 font-semibold' : ''
                    }`}
                  >
                    {CIcon && <CIcon size={14} />}
                    {c.label}
                  </Link>
                )
              })}
            </div>
          ) : (
            <span className="block bg-neutral-900 text-white text-xs font-medium rounded-lg px-2.5 py-1.5 shadow-ios-lg whitespace-nowrap">
              {flotante.label}
            </span>
          )}
        </div>,
        document.body
      )}
    </aside>
  )
}