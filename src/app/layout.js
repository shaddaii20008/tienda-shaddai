import './globals.css'
import AppShell from '@/components/layout/AppShell'
import { DatosProvider } from '@/lib/DatosContext'
import { Toaster } from 'sonner'
import { Work_Sans, Space_Grotesk, JetBrains_Mono, Inter } from 'next/font/google'
import { ConfirmProvider } from '@/components/ConfirmDialog'
import ComportamientoCampos from '@/components/ComportamientoCampos'

// Estilo Aura Glass: Work Sans para el texto, Space Grotesk para títulos, cifras y botones, JetBrains Mono para códigos.
const work = Work_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-work' })
const space = Space_Grotesk({ subsets: ['latin'], display: 'swap', variable: '--font-space' })
// Nombres: SF Pro Display en dispositivos Apple (fuente del sistema) y Inter (la más parecida) en Windows/Android.
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' })
const mono = JetBrains_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-jetbrains' })

export const metadata = {
  title: 'Tienda Shaddai',
  description: 'Sistema de gestión de la tienda',
  referrer: 'no-referrer',
}

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={`${work.variable} ${space.variable} ${mono.variable} ${inter.variable}`}>
      <body>
        <ComportamientoCampos />
        <DatosProvider>
          <ConfirmProvider>
            <AppShell>{children}</AppShell>
          </ConfirmProvider>
        </DatosProvider>
        {/* Avisos: todos del mismo tamaño y forma; solo cambia el color según el tipo */}
        <Toaster
          position="bottom-right"
          closeButton
          visibleToasts={3}
          duration={4500}
          gap={10}
          toastOptions={{
            unstyled: false,
            style: {
              borderRadius: '20px',
              fontFamily: 'var(--font-sans)',
              padding: '12px 16px',
              width: '360px',
              fontSize: '14px',
              boxShadow: '0 12px 32px rgba(24,24,27,0.10)',
              backdropFilter: 'blur(16px)',
            },
            classNames: {
              toast: '!border !bg-white/85 !border-white !text-neutral-900',
              success: '!bg-success-50/90 !border-white !text-success-600',
              error: '!bg-tertiary-100/90 !border-white !text-tertiary-600',
              warning: '!bg-warning-50/90 !border-white !text-warning-600',
              info: '!bg-neutral-900 !border-neutral-900 !text-white',
              title: '!font-display !font-semibold !text-[14px]',
              description: '!text-neutral-600 !text-[13px] !mt-0.5',
              closeButton: '!bg-white/90 !border-white !text-neutral-700',
            },
          }}
        />
      </body>
    </html>
  )
}
