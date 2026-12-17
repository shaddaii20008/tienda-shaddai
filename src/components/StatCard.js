'use client'

import { Card } from '@/components/ui/card'
import { ArrowUpRight, ArrowDownRight } from 'lucide-react'
import { motion } from 'framer-motion'

// Caja de icono en pastel (menta, gris, rosa, blanco) como en la guía
const iconBg = {
  green: 'bg-success-50/80 text-success-500',
  blue: 'bg-secondary-100/90 text-neutral-700',
  purple: 'bg-tertiary-100/80 text-tertiary-500',
  orange: 'bg-warning-50/90 text-warning-500',
}

export default function StatCard({ icon: Icon, label, value, change, changeLabel, color = 'green' }) {
  const isPositive = change >= 0

  return (
    <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.15 }}>
      <Card className="p-4 gap-1.5">
        <div className="flex items-start justify-between">
          <span className="text-[13px] text-neutral-600 font-medium">{label}</span>
          {Icon && (
            <div className={`w-9 h-9 rounded-full flex items-center justify-center ${iconBg[color] || iconBg.green}`}>
              <Icon size={17} />
            </div>
          )}
        </div>
        <div className="cifra text-[1.7rem] leading-tight">{value}</div>
        {change !== undefined && (
          <div className="flex items-center gap-1 text-xs">
            {isPositive ? (
              <ArrowUpRight size={14} className="text-success-500" />
            ) : (
              <ArrowDownRight size={14} className="text-tertiary-500" />
            )}
            <span className={isPositive ? 'text-success-500 font-semibold' : 'text-tertiary-500 font-semibold'}>
              {isPositive ? '+' : ''}{change}%
            </span>
            <span className="text-neutral-500">{changeLabel}</span>
          </div>
        )}
      </Card>
    </motion.div>
  )
}
