import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { loadProfessorProfile, professorKeys } from './data'
import { positionLabel } from './model'
import { AboutProfessor } from './AcademicProfile'
import { ContextLink } from '@/app/navigation/NavigationContext'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { Button } from '@/components/ui/button'
import { loadPublicProfessorSummaries } from '@/catalog/data/publicCatalogResources'
import { publicQueryKeys } from '@/integrations/tanstack-query/queryKeys'
import { publicDataLifetime } from '@/lib/publicResourceCache'

function ProfessorSummary({ professorId }: { professorId: number }) {
  const client = useQueryClient()
  const profile = useQuery({
    queryKey: professorKeys.profile(professorId),
    queryFn: ({ signal }) => loadProfessorProfile(professorId, client, signal),
    staleTime: publicDataLifetime.stable,
    meta: { publicResources: ['professor-data-portal-profiles'] },
  })
  const evaluations = useQuery({
    queryKey: publicQueryKeys.semesterPlannerProfessorEvaluationSummaries(),
    queryFn: () => loadPublicProfessorSummaries(),
    staleTime: publicDataLifetime.offers,
  })
  const summary = evaluations.data?.find(
    (item) => item.professor.id === professorId,
  )
  return (
    <div className="space-y-5">
      {profile.isPending ? (
        <p role="status">Carregando resumo do professor…</p>
      ) : profile.isError ? (
        <div className="space-y-2">
          <p>Não foi possível carregar o perfil institucional.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void profile.refetch()}
          >
            Tentar novamente
          </Button>
        </div>
      ) : profile.data ? (
        <>
          <div className="text-sm">
            <p className="font-bold">{positionLabel(profile.data.position)}</p>
            <p>{profile.data.unit.name}</p>
            {profile.data.department && (
              <p className="text-muted-foreground">
                {profile.data.department.name}
              </p>
            )}
          </div>
          <AboutProfessor profile={profile.data} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Não há perfil institucional disponível.
        </p>
      )}
      <section className="space-y-2">
        <h2 className="font-bold">Avaliações dos estudantes</h2>
        {evaluations.isPending ? (
          <p role="status">Carregando avaliações…</p>
        ) : evaluations.isError ? (
          <div className="space-y-2">
            <p className="text-sm">Não foi possível carregar as avaliações.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void evaluations.refetch()}
            >
              Tentar novamente
            </Button>
          </div>
        ) : summary ? (
          <div className="space-y-1 text-sm">
            <p>{summary.responseCount} avaliações · Resumo global</p>
            <p>
              Voltaria a cursar {summary.wouldTakeAgain.toFixed(1)} · Justiça{' '}
              {summary.fairness.toFixed(1)}
            </p>
            <p>
              Clareza {summary.clarity.toFixed(1)} · Dificuldade{' '}
              {summary.difficulty.toFixed(1)}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Ainda não há avaliações disponíveis.
          </p>
        )}
      </section>
    </div>
  )
}

export function ProfessorSummaryTrigger({
  professor,
}: {
  professor: { id: number; name: string }
}) {
  const [open, setOpen] = useState(false)
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={setOpen}
      title={professor.name}
      description="Resumo do professor"
      trigger={
        <button
          type="button"
          className="pomi-focus max-w-full break-words text-left underline-offset-4 hover:underline"
        >
          {professor.name}
        </button>
      }
      dialogContentClassName="flex max-h-[88dvh] flex-col sm:max-w-xl"
      bodyClassName="min-h-0 overflow-y-auto"
      footer={
        <ContextLink
          to="/professores/$professorId"
          params={{ professorId: String(professor.id) }}
          className="pomi-focus text-sm font-bold text-primary underline underline-offset-4"
        >
          Ver perfil completo
        </ContextLink>
      }
    >
      {open && <ProfessorSummary professorId={professor.id} />}
    </ResponsiveDialog>
  )
}
