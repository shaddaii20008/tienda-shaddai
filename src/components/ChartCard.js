import { Card } from '@/components/ui/card'
import { ChevronRight } from 'lucide-react'

export default function ChartCard({ title, action, children }) {
  return (
    <Card className="p-5 gap-0">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-display text-base font-bold tracking-tight text-neutral-900">{title}</h3>
        {action && (
          <button className="text-xs text-neutral-600 font-semibold flex items-center gap-0.5 hover:text-neutral-900">
            {action} <ChevronRight size={14} />
          </button>
        )}
      </div>
      {children}
    </Card>
  )
}
