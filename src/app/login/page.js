'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Lock, Mail } from 'lucide-react'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const router = useRouter()

  async function iniciarSesion(e) {
    e.preventDefault()
    setCargando(true)
    setError('')

    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      setError('Correo o contraseña incorrectos')
    } else {
      router.push('/')
    }
    setCargando(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="w-full max-w-sm tarjeta shadow-pop p-8"
      >
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.15, type: 'spring', bounce: 0.5 }}
          className="flex justify-center mb-5"
        >
          <img src="/logo.png" alt="Tienda Shaddai" className="h-16 w-auto" />
        </motion.div>

        <p className="text-sm text-neutral-500 text-center mb-7">Ingresa para gestionar tu tienda</p>

        <form onSubmit={iniciarSesion} className="grid gap-3">
          <div className="relative">
            <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="email"
              placeholder="Correo"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full bg-white border border-neutral-300 rounded-control pl-10 pr-4 h-10 text-sm text-neutral-900 placeholder:text-neutral-500 outline-none focus:border-primary-700 focus:ring-[3px] focus:ring-primary-700/20"
            />
          </div>

          <div className="relative">
            <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="password"
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full bg-white border border-neutral-300 rounded-control pl-10 pr-4 h-10 text-sm text-neutral-900 placeholder:text-neutral-500 outline-none focus:border-primary-700 focus:ring-[3px] focus:ring-primary-700/20"
            />
          </div>

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={cargando}
            className="bg-neutral-900 hover:bg-neutral-800 text-white rounded-control h-11 text-sm font-semibold mt-2 disabled:opacity-60"
          >
            {cargando ? 'Ingresando...' : 'Ingresar'}
          </motion.button>

          {error && (
            <motion.p
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-tertiary-500 text-sm text-center"
            >
              {error}
            </motion.p>
          )}
        </form>
      </motion.div>
    </div>
  )
}
