'use client'

import { Card } from '@/components/ui/card'
import { ArrowUpRight, ArrowDownRight } from 'lucide-react'
import { motion } from 'framer-motion'

const iconBg = {
  green: 'bg-primary-50 text-primary-600',
  blue: 'bg-secondary-100 text-secondary-400',
  purple: 'bg-tertiary-50 text-tertiary-500',
  orange: 'bg-neutral-100 text-neutral-600',
}

export default function StatCard({ icon: Icon, label, value, change, changeLabel, color = 'green' }) {
  const isPositive = change >= 0

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ duration: 0.15 }}
    >
      <Card className="p-4 rounded-2xl border-neutral-200 shadow-[0_1px_2px_0_rgb(0_0_0_/_0.04)]">
        <div className="flex items-start justify-between mb-1.5">
          <span className="text-sm text-neutral-500 font-medium">{label}</span>
          {Icon && (
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${iconBg[color]}`}>
              <Icon size={18} />
            </div>
          )}
        </div>
        <div className="text-2xl font-bold text-neutral-900 mb-0.5">{value}</div>
        {change !== undefined && (
          <div className="flex items-center gap-1 text-xs">
            {isPositive ? (
              <ArrowUpRight size={14} className="text-primary-500" />
            ) : (
              <ArrowDownRight size={14} className="text-tertiary-500" />
            )}
            <span className={isPositive ? 'text-primary-600 font-semibold' : 'text-tertiary-600 font-semibold'}>
              {isPositive ? '+' : ''}{change}%
            </span>
            <span className="text-neutral-400">{changeLabel}</span>
          </div>
        )}
      </Card>
    </motion.div>
  )
}
