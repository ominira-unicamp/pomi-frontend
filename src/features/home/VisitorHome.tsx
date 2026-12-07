import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { Suspense, lazy } from 'react'
import { HomeMeals } from './HomeMeals'
import { PlanningCreationCard } from './PlanningCreationCard'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { PageContainer, PageHeader } from '@/components/PageLayout'
import { ResponsiveColumns } from '@/components/patterns/ResponsiveColumns'
import { SectionTitle } from '@/components/patterns/Section'
import { Button } from '@/components/ui/button'

const HomeUniversity = lazy(() =>
  import('./HomeUniversity').then((module) => ({
    default: module.HomeUniversity,
  })),
)
const destinations = [
  {
    to: '/disciplinas',
    title: 'Disciplinas',
    description: 'Ementas, pré-requisitos e oferecimentos.',
  },
  {
    to: '/cursos',
    title: 'Cursos',
    description: 'Catálogos, currículos e requisitos acadêmicos.',
  },
  {
    to: '/professores',
    title: 'Professores',
    description: 'Perfis, avaliações e histórico de oferecimentos.',
  },
  {
    to: '/taxonomia',
    title: 'Tags e assuntos',
    description: 'Explore as disciplinas por temas e áreas de interesse.',
  },
  {
    to: '/editais-de-intercambio',
    title: 'Intercâmbio',
    description: 'Consulte editais e oportunidades.',
  },
] as const

export function VisitorHome({
  now,
  date,
  onDateChange,
}: {
  now: Date
  date: string
  onDateChange: (date: string) => void
}) {
  const auth = useOptionalAuth()
  return (
    <PageContainer className="space-y-6">
      <PageHeader
        compact
        eyebrow="Vida universitária"
        title="Explore a Unicamp com o POMI"
        description="Planeje sua graduação, consulte informações acadêmicas e descubra a comunidade universitária."
      />
      <ResponsiveColumns
        items={[
          {
            id: 'planning',
            column: 'main',
            content: (
              <section
                aria-labelledby="visitor-planning-title"
                className="@container space-y-4"
              >
                <SectionTitle id="visitor-planning-title">
                  Planeje sua vida acadêmica
                </SectionTitle>
                <div className="grid gap-4 @min-[30rem]:grid-cols-2">
                  <PlanningCreationCard kind="curriculum" />
                  <PlanningCreationCard kind="semester" />
                </div>
                <p className="text-sm text-muted-foreground">
                  Experimente sem criar conta. Entre quando quiser salvar seus
                  planejamentos na conta.
                </p>
              </section>
            ),
          },
          {
            id: 'meals',
            column: 'secondary',
            content: <HomeMeals date={date} onDateChange={onDateChange} />,
          },
          {
            id: 'catalog',
            column: 'main',
            content: (
              <section
                aria-labelledby="visitor-catalog-title"
                className="space-y-3 border-t border-border/35 pt-5"
              >
                <SectionTitle id="visitor-catalog-title">
                  Explore o catálogo acadêmico
                </SectionTitle>
                <ul className="divide-y divide-border/35">
                  {destinations.map((item) => (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        className="pomi-focus flex min-h-16 items-center justify-between gap-3 rounded-sm py-3 hover:bg-accent"
                      >
                        <span>
                          <span className="block font-bold">{item.title}</span>
                          <span className="text-sm text-muted-foreground">
                            {item.description}
                          </span>
                        </span>
                        <ChevronRight
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ),
          },
          {
            id: 'university',
            column: 'main',
            content: (
              <Suspense fallback={null}>
                <HomeUniversity now={now} discovery />
              </Suspense>
            ),
          },
          {
            id: 'account',
            column: 'secondary',
            content: (
              <section
                aria-labelledby="visitor-account-title"
                className="space-y-3 border-t border-border/35 pt-5"
              >
                <SectionTitle id="visitor-account-title">
                  Acompanhe sua vida acadêmica
                </SectionTitle>
                <p className="text-sm text-muted-foreground">
                  Com uma conta, salve planejamentos e acompanhe suas
                  disciplinas, horários, faltas e histórico acadêmico. Participe
                  de grupos e conecte-se à comunidade.
                </p>
                <Button
                  variant="outline"
                  onClick={() => void auth.register(window.location.href)}
                >
                  Criar conta
                </Button>
              </section>
            ),
          },
        ]}
      />
    </PageContainer>
  )
}
