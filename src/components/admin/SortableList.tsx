'use client'

import { useState, type ReactNode } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

const btn =
  'inline-flex min-h-11 min-w-11 items-center justify-center border border-line px-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-line disabled:hover:text-inherit'

type ItemProps = {
  id: string
  index: number
  total: number
  label: string
  onMove: (to: number) => void
  children: ReactNode
}

function Item({ id, index, total, label, onMove, children }: ItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex flex-wrap items-center gap-3 border border-line bg-bg p-3 ${isDragging ? 'relative z-10 opacity-80' : ''}`}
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
        <button type="button" className={btn} disabled={index === 0} onClick={() => onMove(index - 1)} aria-label={`Subir ${label}`}>
          Subir
        </button>
        <button type="button" className={btn} disabled={index === total - 1} onClick={() => onMove(index + 1)} aria-label={`Bajar ${label}`}>
          Bajar
        </button>
      </div>
    </li>
  )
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

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= ids.length) return
    onReorder(arrayMove(ids, from, to))
    setAnnouncement(`Movido a la posición ${to + 1} de ${ids.length}`)
  }
  function onDragEnd({ active, over }: DragEndEvent) {
    if (over) move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
  }

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul aria-label={label} className="grid gap-2">
            {items.map((item, i) => (
              <Item
                key={getId(item)}
                id={getId(item)}
                index={i}
                total={items.length}
                label={getLabel ? getLabel(item) : `elemento ${i + 1}`}
                onMove={(to) => move(i, to)}
              >
                {renderItem(item, i)}
              </Item>
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </>
  )
}
