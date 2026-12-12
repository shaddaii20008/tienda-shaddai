import { Card } from '@/components/ui/card'
import { ChevronRight } from 'lucide-react'

export default function ChartCard({ title, action, children }) {
  return (
    <Card className="p-5 rounded-2xl border-neutral-200">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-neutral-700">{title}</h3>
        {action && (
          <button className="text-xs text-primary-600 font-medium flex items-center gap-0.5 hover:underline">
            {action} <ChevronRight size={14} />
          </button>
        )}
      </div>
      {children}
    </Card>
  )
}
