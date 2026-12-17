'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import Sidebar from './Sidebar'
import MobileSidebar from './MobileSidebar'
import BarraMovil from './BarraMovil'
import dynamic from 'next/dynamic'
const AsistenteIA = dynamic(() => import('@/components/AsistenteIA'), { ssr: false })
import BusquedaGlobal from '@/components/BusquedaGlobal'
import { Sparkles } from 'lucide-react'

export default function AppShell({ children }) {
  const [sesion, setSesion] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [asistenteAbierto, setAsistenteAbierto] = useState(false)
  const [busquedaAbierta, setBusquedaAbierta] = useState(false)
  const [nombrePerfil, setNombrePerfil] = useState('')
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSesion(data.session)
      setCargando(false)
      if (!data.session && pathname !== '/login') {
        router.push('/login')
      }
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSesion(session)
      if (!session && pathname !== '/login') {
        router.push('/login')
      }
    })

    return () => listener.subscription.unsubscribe()
  }, [pathname, router])

  useEffect(() => {
    async function cargarNombre() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: perfil } = await supabase.from('perfiles').select('nombre').eq('id', user.id).single()
      if (perfil?.nombre) setNombrePerfil(perfil.nombre)
    }
    cargarNombre()
  }, [])

  // FOCO SIEMPRE EN BUSCAR / ESCANEAR (solo con ratón y teclado; en celular no, para no sacar el teclado de pantalla).
  // El campo principal de cada página se marca con data-buscar. El cursor vuelve ahí al entrar a la página,
  // al cerrar una ventana, al tocar un botón, y cualquier letra o número que llegue (el lector de códigos)
  // cae dentro del campo aunque el cursor no estuviera ahí.
  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return
    const hayVentana = () => !!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')
    const enCampo = (el) => !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)
    const campo = () => document.querySelector('[data-buscar]')
    function enfocar() {
      if (hayVentana() || enCampo(document.activeElement)) return
      campo()?.focus({ preventScroll: true })
    }
    const alEntrar = setTimeout(enfocar, 500)
    const alSoltar = () => setTimeout(enfocar, 150)
    const alTecla = (e) => {
      if (e.key === 'Escape') return setTimeout(enfocar, 200)
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === ' ') return
      if (hayVentana() || enCampo(document.activeElement)) return
      campo()?.focus({ preventScroll: true }) // la tecla que se está pulsando cae ya dentro del campo
    }
    document.addEventListener('pointerup', alSoltar)
    document.addEventListener('keydown', alTecla)
    return () => {
      clearTimeout(alEntrar)
      document.removeEventListener('pointerup', alSoltar)
      document.removeEventListener('keydown', alTecla)
    }
  }, [pathname])

  // Atajo de teclado Ctrl+K (o Cmd+K en Mac) para abrir el buscador general
  useEffect(() => {
    function manejarTecla(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setBusquedaAbierta((actual) => !actual)
      }
    }
    document.addEventListener('keydown', manejarTecla)
    return () => document.removeEventListener('keydown', manejarTecla)
  }, [])

  if (pathname === '/login') {
    return children
  }

  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center text-neutral-500 text-sm">
        Cargando...
      </div>
    )
  }

  if (!sesion) {
    return (
      <div className="min-h-screen flex items-center justify-center text-neutral-500 text-sm">
        Redirigiendo al login...
      </div>
    )
  }

  const email = sesion.user?.email || ''
  const userName = nombrePerfil || (email ? email.split('@')[0] : 'Usuario')

  return (
    <div className="flex min-h-screen">
      <Sidebar onAbrirAsistente={() => setAsistenteAbierto(true)} userName={userName} />
      <MobileSidebar isOpen={menuAbierto} onClose={() => setMenuAbierto(false)} userName={userName} />
      <AsistenteIA isOpen={asistenteAbierto} onClose={() => setAsistenteAbierto(false)} />
      <BusquedaGlobal open={busquedaAbierta} onOpenChange={setBusquedaAbierta} />

      {/* Celular: barra superior + barra inferior de iconos (en computadora no se ven) */}
      <BarraMovil userName={userName} onMenu={() => setMenuAbierto(true)} onAsistente={() => setAsistenteAbierto(true)} />

      {!asistenteAbierto && (
        <motion.button
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => setAsistenteAbierto(true)}
          className="hidden md:flex fixed bottom-5 right-5 z-30 w-14 h-14 rounded-full gradient-primary shadow-ios-lg items-center justify-center"
        >
          <Sparkles size={22} className="text-white" />
        </motion.button>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <AnimatePresence mode="wait">
          <motion.main
            key={pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="flex-1 p-4 md:p-6 pt-[4.75rem] pb-28 md:pt-6 md:pb-6"
          >
            {children}
          </motion.main>
        </AnimatePresence>
      </div>
    </div>
  )
}
