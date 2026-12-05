import type { ReactNode } from 'react'
import { RevealOnMount } from '@/components/motion/RevealOnMount'

export default function Template({ children }: { children: ReactNode }) {
  return <RevealOnMount>{children}</RevealOnMount>
}
