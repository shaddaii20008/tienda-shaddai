'use client'

import { useId } from 'react'
import {
  ResponsiveContainer, AreaChart, Area, XAxis, Tooltip,
  PieChart, Pie, Cell, BarChart, Bar,
} from 'recharts'

// Paleta Aura: violeta → naranja → verde (como en la guía de diseño)
export const PALETA_AURA = ['#8B5CF6', '#FB923C', '#10B981', '#F472B6', '#38BDF8', '#A1A1AA']
export const COLORES_CATEGORIA = PALETA_AURA

export const estiloTooltip = {
  borderRadius: 16,
  border: '1px solid rgba(255,255,255,0.9)',
  background: 'rgba(255,255,255,0.9)',
  backdropFilter: 'blur(12px)',
  boxShadow: '0 8px 24px rgba(24,24,27,0.08)',
  fontSize: 13,
  fontFamily: 'var(--font-sans)',
}

// Punto del valor más alto: negro con borde blanco y halo
function PuntoPico({ cx, cy, index, indicePico }) {
  if (index !== indicePico || cx == null || cy == null) return null
  return (
    <g>
      <circle cx={cx} cy={cy} r={9} fill="#18181B" opacity={0.08} />
      <circle cx={cx} cy={cy} r={4.5} fill="#18181B" stroke="#fff" strokeWidth={2} />
    </g>
  )
}

/*
  Línea con degradado violeta→naranja→verde, área pastel y brillo suave.
  data: [{ [xKey]: 'lun', [yKey]: 120 }, ...]
*/
export function AreaAura({ data, xKey, yKey, height = 220, etiqueta = 'Ventas', tickSize = 12 }) {
  const id = useId().replace(/[:]/g, '')
  let indicePico = -1
  let max = -Infinity
  data.forEach((d, i) => { if (Number(d[yKey]) > max) { max = Number(d[yKey]); indicePico = i } })
  if (!(max > 0)) indicePico = -1

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 14, right: 8, left: 8, bottom: 0 }}>
        <defs>
          <linearGradient id={`lin-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="55%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
          <linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#A78BFA" stopOpacity={0.32} />
            <stop offset="50%" stopColor="#FDBA74" stopOpacity={0.24} />
            <stop offset="100%" stopColor="#6EE7B7" stopOpacity={0.05} />
          </linearGradient>
          <filter id={`glow-${id}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        <XAxis dataKey={xKey} tick={{ fontSize: tickSize, fill: '#71717A' }} axisLine={false} tickLine={false} />
        <Tooltip
          cursor={{ stroke: '#A1A1AA', strokeDasharray: '4 4' }}
          contentStyle={estiloTooltip}
          formatter={(value) => [`Q${value}`, etiqueta]}
        />
        {/* brillo (copia difuminada) */}
        <Area type="monotone" dataKey={yKey} stroke={`url(#lin-${id})`} strokeWidth={3.5} strokeOpacity={0.3} fill="none" dot={false} activeDot={false} isAnimationActive={false} style={{ filter: `url(#glow-${id})` }} />
        <Area
          type="monotone" dataKey={yKey} stroke={`url(#lin-${id})`} strokeWidth={1.75} fill={`url(#area-${id})`}
          dot={(p) => <PuntoPico key={p.index} {...p} indicePico={indicePico} />}
          activeDot={{ r: 4, fill: '#18181B', stroke: '#fff', strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/*
  Anillo de progreso con arco degradado violeta→ámbar y puntas redondas, sobre un círculo pastel.
*/
export function AnilloMeta({ porcentaje, tamano = 140 }) {
  const id = useId().replace(/[:]/g, '')
  const radio = 44
  const circ = 2 * Math.PI * radio
  const desp = circ - (Math.min(porcentaje, 100) / 100) * circ
  return (
    <div className="relative rounded-full aura" style={{ width: tamano, height: tamano }}>
      <svg viewBox="0 0 100 100" className="-rotate-90 w-full h-full p-2">
        <defs>
          <linearGradient id={`anillo-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={radio} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="9" />
        <circle
          cx="50" cy="50" r={radio} fill="none" stroke={`url(#anillo-${id})`} strokeWidth="9"
          strokeDasharray={circ} strokeDashoffset={desp} strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="cifra text-2xl">{porcentaje}%</span>
      </div>
    </div>
  )
}


/*
  DONA con relleno degradado difuminado (sin colores planos): cada porción va de su color a casi transparente,
  con un resplandor borroso detrás y un borde de vidrio.
  data: [{ nombre, valor }]  (el color sale de la paleta Aura)
*/
export function DonaAura({ data, dataKey = 'valor', nameKey = 'nombre', altura = 160, interior = 40, exterior = 66 }) {
  const id = useId().replace(/[:]/g, '')
  return (
    <ResponsiveContainer width="100%" height={altura}>
      <PieChart>
        <defs>
          {data.map((_, i) => {
            const c = PALETA_AURA[i % PALETA_AURA.length]
            return (
              <linearGradient key={i} id={`dona-${id}-${i}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={c} stopOpacity={0.95} />
                <stop offset="100%" stopColor={c} stopOpacity={0.28} />
              </linearGradient>
            )
          })}
          <filter id={`dona-blur-${id}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
        </defs>
        {/* resplandor borroso */}
        <Pie
          data={data} dataKey={dataKey} nameKey={nameKey}
          innerRadius={interior} outerRadius={exterior} paddingAngle={4} cornerRadius={10}
          stroke="none" isAnimationActive={false} style={{ filter: `url(#dona-blur-${id})`, opacity: 0.55 }}
        >
          {data.map((_, i) => <Cell key={i} fill={PALETA_AURA[i % PALETA_AURA.length]} />)}
        </Pie>
        {/* porciones de vidrio degradado */}
        <Pie
          data={data} dataKey={dataKey} nameKey={nameKey}
          innerRadius={interior} outerRadius={exterior} paddingAngle={4} cornerRadius={10}
          stroke="rgba(255,255,255,0.85)" strokeWidth={1.5}
        >
          {data.map((_, i) => <Cell key={i} fill={`url(#dona-${id}-${i})`} />)}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  )
}

// Barra de vidrio: degradado de color a transparente con resplandor borroso detrás
function BarraVidrio({ x, y, width, height, fill, glow, id }) {
  if (!(height > 0)) return null
  const rx = Math.min(10, width / 2)
  return (
    <g>
      <rect x={x} y={y + 4} width={width} height={height} rx={rx} fill={glow} opacity={0.45} filter={`url(#barra-blur-${id})`} />
      <rect x={x} y={y} width={width} height={height} rx={rx} fill={fill} stroke="rgba(255,255,255,0.8)" strokeWidth={1} />
    </g>
  )
}

/*
  BARRAS con degradado difuminado y vidrio.
  color: color base (hex). formatter: cómo mostrar el valor en el globo.
*/
export function BarrasAura({ data, xKey, yKey, color = '#8B5CF6', altura = 180, intervalo, tickSize = 11, etiqueta = 'Ventas' }) {
  const id = useId().replace(/[:]/g, '')
  return (
    <ResponsiveContainer width="100%" height={altura}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <defs>
          <linearGradient id={`barra-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.9} />
            <stop offset="100%" stopColor={color} stopOpacity={0.12} />
          </linearGradient>
          <filter id={`barra-blur-${id}`} x="-50%" y="-20%" width="200%" height="150%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <XAxis dataKey={xKey} tick={{ fontSize: tickSize, fill: '#71717A' }} axisLine={false} tickLine={false} interval={intervalo} />
        <Tooltip
          cursor={{ fill: 'rgba(255,255,255,0.45)', radius: 10 }}
          contentStyle={estiloTooltip}
          formatter={(value) => [`Q${value}`, etiqueta]}
        />
        <Bar dataKey={yKey} shape={(p) => <BarraVidrio {...p} fill={`url(#barra-${id})`} glow={color} id={id} />} />
      </BarChart>
    </ResponsiveContainer>
  )
}

// Punto de dispersión: esfera de vidrio con degradado radial
export function PuntoAura({ cx, cy, color = '#8B5CF6' }) {
  if (cx == null || cy == null) return null
  return (
    <g>
      <circle cx={cx} cy={cy} r={11} fill={color} opacity={0.18} />
      <circle cx={cx} cy={cy} r={6} fill={color} fillOpacity={0.55} stroke="rgba(255,255,255,0.9)" strokeWidth={1.5} />
    </g>
  )
}
