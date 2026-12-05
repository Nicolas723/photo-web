'use client'

import { ErrorView } from '@/components/page/ErrorView'

export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <ErrorView error={error} retry={retry} scope="gallery" />
}
