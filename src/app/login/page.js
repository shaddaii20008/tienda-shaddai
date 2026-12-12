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
        className="w-full max-w-sm glass-strong rounded-3xl shadow-ios-lg p-8"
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
            <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="email"
              placeholder="Correo"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full bg-white/70 backdrop-blur-sm border border-white/60 rounded-2xl pl-10 pr-4 py-3 text-sm text-neutral-800 placeholder:text-neutral-400 outline-none focus:ring-2 focus:ring-primary-500/30"
            />
          </div>

          <div className="relative">
            <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="password"
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full bg-white/70 backdrop-blur-sm border border-white/60 rounded-2xl pl-10 pr-4 py-3 text-sm text-neutral-800 placeholder:text-neutral-400 outline-none focus:ring-2 focus:ring-primary-500/30"
            />
          </div>

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={cargando}
            className="bg-neutral-900 text-white rounded-md py-3 text-sm font-semibold shadow-ios mt-2 disabled:opacity-60 press-scale"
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
