import type { HTMLAttributes, ReactNode, Ref } from 'react'
import { clsx } from '../../util/clsx'
import { rowsOf, type Row } from './columns'

interface Props extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  lengths: number[]
  count: number
  bar?: number
  ref?: Ref<HTMLDivElement>
  // Added to the list of every row.
  rowClass?: string
  // Names the lists: the first one as given, the next ones with their row.
  label?: string
  // The cells of one row, in order.
  children: (row: Row) => ReactNode
}

// The chords' columns, wrapped into rows of whole bars when there are more chords than fit on one line. Every strip of a
// module uses it, so the rows and the bars line up from one strip to the next.
export function ChordRows({ lengths, count, bar, children, ref, rowClass, label, ...rest }: Props) {
  return (
    <div ref={ref} {...rest} className="cs-rows">
      {rowsOf(lengths, count, bar).map((row, r) => (
        <ol
          key={row.from}
          className={clsx('cs-chords', rowClass)}
          aria-label={label && (r === 0 ? label : `${label}, row ${r + 1}`)}
          style={{ gridTemplateColumns: row.columns }}
        >
          {children(row)}
        </ol>
      ))}
    </div>
  )
}
