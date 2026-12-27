import { Link } from '@tanstack/react-router'
import { PageHeader } from '@/components/PageLayout'
import { buttonVariants } from '@/components/ui/button'

export function GroupsAreaHeader({
  authenticated,
}: {
  authenticated: boolean
}) {
  return (
    <>
      <PageHeader
        eyebrow="Comunidade"
        title="Grupos"
        compact
        actions={
          authenticated && (
            <Link to="/grupos/novo" className={buttonVariants({ size: 'sm' })}>
              Criar grupo
            </Link>
          )
        }
      />
      <nav
        aria-label="Navegação de grupos"
        className="mb-6 flex gap-2 border-b border-border pb-2"
      >
        <Link
          to="/grupos"
          activeOptions={{ exact: true }}
          activeProps={{
            'aria-current': 'page',
            className: 'border-b-2 border-primary text-primary',
          }}
          className="pomi-focus px-3 py-2 text-sm font-bold"
        >
          Explorar
        </Link>
        <Link
          to="/meus-grupos"
          activeOptions={{ exact: true }}
          activeProps={{
            'aria-current': 'page',
            className: 'border-b-2 border-primary text-primary',
          }}
          className="pomi-focus px-3 py-2 text-sm font-bold"
        >
          Meus grupos
        </Link>
      </nav>
    </>
  )
}
