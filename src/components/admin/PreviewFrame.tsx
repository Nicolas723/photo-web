'use client'

import { forwardRef, useImperativeHandle, useRef } from 'react'
import type { ThemeTokens } from '@/theme/types'

export type PreviewFrameHandle = { postTheme: (tokens: ThemeTokens) => void }

/** Vista previa del sitio (Draft Mode) en un iframe del mismo origen; recibe el tema por `postMessage`. */
export const PreviewFrame = forwardRef<PreviewFrameHandle, { path?: string; onLoad?: () => void }>(function PreviewFrame(
  { path = '/', onLoad },
  ref,
) {
  const frame = useRef<HTMLIFrameElement>(null)
  useImperativeHandle(ref, () => ({
    postTheme(tokens) {
      frame.current?.contentWindow?.postMessage({ type: 'corte:theme', tokens }, window.location.origin)
    },
  }))
  return (
    <iframe
      ref={frame}
      title="Vista previa del sitio"
      src={`/api/admin/preview?enable=1&path=${encodeURIComponent(path)}`}
      onLoad={onLoad}
      className="h-[70vh] w-full border border-line bg-bg"
    />
  )
})
