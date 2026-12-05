import type { ReactNode } from 'react'
import type { SceneName } from '@/theme/types'

type Props = {
  name: SceneName
  as?: 'section' | 'div' | 'header' | 'footer'
  className?: string
  children: ReactNode
}

export function Scene({ name, as: Tag = 'section', className, children }: Props) {
  return (
    <Tag data-scene={name} className={className}>
      {children}
    </Tag>
  )
}
