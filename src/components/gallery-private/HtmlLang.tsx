'use client'

import { useEffect } from 'react'

/** El layout raíz de /g no conoce la galería: esta pieza ajusta `<html lang>` al idioma del cliente. */
export function HtmlLang({ lang }: { lang: string }) {
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  return null
}
