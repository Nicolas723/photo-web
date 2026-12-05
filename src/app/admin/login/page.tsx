import { Suspense } from 'react'
import { LoginForm } from '@/components/admin/LoginForm'
import { safeAdminNext } from '@/lib/admin/safe-next'
import { hasBackend } from '@/server/env'
import { signIn } from './actions'

async function LoginContent({ searchParams }: { searchParams: PageProps<'/admin/login'>['searchParams'] }) {
  const { next } = await searchParams
  return <LoginForm signIn={signIn} next={safeAdminNext(typeof next === 'string' ? next : null)} disabled={!hasBackend()} />
}

export default function LoginPage(props: PageProps<'/admin/login'>) {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="grid w-full max-w-md gap-10">
        <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Acceso</h1>
        <Suspense>
          <LoginContent searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  )
}
