import './globals.css'
import AppShell from '@/components/layout/AppShell'
import { DatosProvider } from '@/lib/DatosContext'
import { Toaster } from 'sonner'
import { Inter_Tight } from 'next/font/google'

// Inter Tight es una fuente "variable": sin indicar pesos trae todos (100-900) en un solo archivo.
const interTight = Inter_Tight({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
})

export const metadata = {
  title: 'Tienda Shaddai',
  description: 'Sistema de gestión de la tienda',
  referrer: 'no-referrer',
}

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={interTight.variable}>
      <body>
        <DatosProvider>
          <AppShell>{children}</AppShell>
        </DatosProvider>
        <Toaster
          position="bottom-right"
          richColors
          closeButton
          visibleToasts={3}
          duration={4500}
          gap={14}
          toastOptions={{
            style: {
              borderRadius: '1.25rem',
              fontFamily: 'var(--font-sans)',
              padding: '16px 18px',
              minWidth: '360px',
              fontSize: '14px',
              boxShadow: '0 20px 50px rgba(20,24,30,0.18), 0 8px 20px rgba(20,24,30,0.1)',
              border: '1px solid rgba(20,24,30,0.06)',
            },
            classNames: {
              title: 'font-bold text-[15px]',
              description: 'text-neutral-500 text-[13px] mt-0.5',
              icon: 'scale-125',
            },
          }}
        />
      </body>
    </html>
  )
}
