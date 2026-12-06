'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type ScreenReaderInstructions,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

const btn =
  'inline-flex min-h-11 min-w-11 items-center justify-center border border-line px-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent aria-disabled:opacity-40 aria-disabled:hover:border-line aria-disabled:hover:text-inherit'

type ItemProps = {
  id: string
  index: number
  total: number
  label: string
  onMove: (to: number, kind?: 'up' | 'down') => void
  children: ReactNode
}

function Item({ id, index, total, label, onMove, children }: ItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex min-w-0 flex-wrap items-center gap-3 border border-line bg-bg p-3 ${isDragging ? 'relative z-10 opacity-80' : ''}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Arrastrar ${label}`}
        className={`${btn} cursor-grab touch-none`}
      >
        ⠿
      </button>
      <div className="min-w-0 flex-1">{children}</div>
      <div className="flex gap-1">
        <button
          type="button"
          className={btn}
          data-move="up"
          data-id={id}
          aria-disabled={index === 0}
          onClick={() => index > 0 && onMove(index - 1, 'up')}
          aria-label={`Subir ${label}`}
        >
          Subir
        </button>
        <button
          type="button"
          className={btn}
          data-move="down"
          data-id={id}
          aria-disabled={index === total - 1}
          onClick={() => index < total - 1 && onMove(index + 1, 'down')}
          aria-label={`Bajar ${label}`}
        >
          Bajar
        </button>
      </div>
    </li>
  )
}

const INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    'Para reordenar, pulsa la barra espaciadora o Intro. Mueve con las flechas arriba y abajo, suelta con espacio o Intro, cancela con Escape. También puedes usar los botones Subir y Bajar.',
}

type Props<T> = {
  items: T[]
  getId: (item: T) => string
  renderItem: (item: T, index: number) => ReactNode
  /** Recibe el nuevo orden como lista de ids. */
  onReorder: (ids: string[]) => void
  /** Nombre de la lista, para lectores de pantalla. */
  label: string
  getLabel?: (item: T) => string
}

/** Lista reordenable con ratón/táctil, teclado (dnd-kit) y botones Subir/Bajar; anuncia cada movimiento. */
export function SortableList<T>({ items, getId, renderItem, onReorder, label, getLabel }: Props<T>) {
  const [announcement, setAnnouncement] = useState('')
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const ids = items.map(getId)

  const root = useRef<HTMLDivElement>(null)
  const refocus = useRef<{ id: string; kind: 'up' | 'down' } | null>(null)

  // Tras reordenar, el foco vuelve al mismo botón del mismo elemento (la lista con claves puede soltarlo).
  useEffect(() => {
    const target = refocus.current
    if (!target) return
    refocus.current = null
    root.current
      ?.querySelectorAll<HTMLElement>(`[data-move="${target.kind}"]`)
      .forEach((b) => b.dataset.id === target.id && b.focus())
  }, [items])

  const nameOf = (id: string | number) => {
    const i = ids.indexOf(String(id))
    return getLabel && i >= 0 ? getLabel(items[i]) : `elemento ${i + 1}`
  }
  // Con teclado o ratón, dnd-kit anuncia el arrastre con su propia región (en español, abajo). La nuestra
  // solo anuncia los botones Subir/Bajar, así no se oye dos veces.
  const announcements: Announcements = {
    onDragStart: ({ active }) => `${nameOf(active.id)} recogido, posición ${ids.indexOf(String(active.id)) + 1} de ${ids.length}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active.id)} sobre la posición ${ids.indexOf(String(over.id)) + 1} de ${ids.length}.` : `${nameOf(active.id)} fuera de la lista.`,
    onDragEnd: ({ active, over }) =>
      over ? `${nameOf(active.id)} soltado en la posición ${ids.indexOf(String(over.id)) + 1} de ${ids.length}.` : `${nameOf(active.id)} soltado sin moverse.`,
    onDragCancel: ({ active }) => `Arrastre cancelado: ${nameOf(active.id)} vuelve a su sitio.`,
  }

  function move(from: number, to: number, kind?: 'up' | 'down') {
    if (from === to || to < 0 || to >= ids.length) return
    if (kind) refocus.current = { id: ids[from], kind }
    onReorder(arrayMove(ids, from, to))
    // Solo los botones anuncian aquí: el arrastre ya lo anuncia dnd-kit.
    if (kind) setAnnouncement(`${nameOf(ids[from])}: movido a la posición ${to + 1} de ${ids.length}`)
  }
  function onDragEnd({ active, over }: DragEndEvent) {
    if (over) move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
  }

  return (
    <div ref={root}>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={{ announcements, screenReaderInstructions: INSTRUCTIONS }}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul aria-label={label} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
            {items.map((item, i) => (
              <Item
                key={getId(item)}
                id={getId(item)}
                index={i}
                total={items.length}
                label={getLabel ? getLabel(item) : `elemento ${i + 1}`}
                onMove={(to, kind) => move(i, to, kind)}
              >
                {renderItem(item, i)}
              </Item>
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <div role="status" className="sr-only">
        {announcement}
      </div>
    </div>
  )
}
