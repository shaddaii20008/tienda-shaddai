'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import Sidebar from './Sidebar'
import MobileSidebar from './MobileSidebar'
import dynamic from 'next/dynamic'
const AsistenteIA = dynamic(() => import('@/components/AsistenteIA'), { ssr: false })
import BusquedaGlobal from '@/components/BusquedaGlobal'
import { Sparkles, Menu } from 'lucide-react'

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
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 text-neutral-500 text-sm">
        Cargando...
      </div>
    )
  }

  if (!sesion) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 text-neutral-500 text-sm">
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

      {/* Botón flotante para abrir el menú — solo en celular, ya que ahí no hay barra superior */}
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        whileTap={{ scale: 0.9 }}
        onClick={() => setMenuAbierto(true)}
        className="md:hidden fixed top-4 left-4 z-30 w-11 h-11 rounded-md glass-strong shadow-ios-lg flex items-center justify-center text-neutral-700"
      >
        <Menu size={20} />
      </motion.button>

      {!asistenteAbierto && (
        <motion.button
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => setAsistenteAbierto(true)}
          className="fixed bottom-5 right-5 z-30 w-14 h-14 rounded-md gradient-primary shadow-ios-lg flex items-center justify-center"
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
            className="flex-1 p-4 md:p-6 pt-20 md:pt-6"
          >
            {children}
          </motion.main>
        </AnimatePresence>
      </div>
    </div>
  )
}
