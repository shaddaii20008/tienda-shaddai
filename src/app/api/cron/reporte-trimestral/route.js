import { NextResponse } from 'next/server'
import { enviarReporte } from '@/lib/enviarReporte'

export async function GET(request) {
  const auth = request.headers.get('authorization')
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const resultado = await enviarReporte('trimestral')
  return NextResponse.json(resultado)
}
