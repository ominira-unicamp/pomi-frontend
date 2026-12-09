import { createFileRoute } from '@tanstack/react-router'

import { publicHead } from '@/app/ssr/seo'
import { HomePage } from '@/features/home'

export const Route = createFileRoute('/')({
  ssr: true,
  loader: () => ({ initialTime: new Date().toISOString() }),
  head: () =>
    publicHead(
      'Planeje sua graduação na Unicamp',
      'Consulte disciplinas, cursos e currículos da Unicamp e planeje sua vida acadêmica com o POMI.',
      '/',
    ),
  component: PlanningPage,
})

function PlanningPage() {
  return <HomePage initialTime={Route.useLoaderData().initialTime} />
}
