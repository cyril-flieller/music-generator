import type { ReactNode } from 'react'

export interface SummaryItem {
  label: string
  value: ReactNode
}

// The chosen options of a stopped module, as one slim line of label and value chips.
export function OptionsLine({ items, children }: { items: SummaryItem[]; children?: ReactNode }) {
  return (
    <div className="cs-options">
      {items.map((item) => (
        <span
          key={item.label}
          className="cs-opt"
          title={
            typeof item.value === 'string' || typeof item.value === 'number'
              ? `${item.label}: ${item.value}`
              : undefined
          }
        >
          <span className="cs-opt-label">{item.label}</span>
          <span className="cs-opt-value">{item.value}</span>
        </span>
      ))}
      {children}
    </div>
  )
}
