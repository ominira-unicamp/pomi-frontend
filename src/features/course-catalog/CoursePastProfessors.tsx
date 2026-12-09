import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { loadCourseOfferings } from './data/courseOfferingsApi'
import {
  CourseInformationSection as Card,
  CourseInformationSectionContent as CardContent,
  CourseInformationSectionHeader as CardHeader,
} from './CourseInformationSection'
import { Button } from '@/components/ui/button'
import { CardTitle } from '@/components/ui/card'
import { publicDataLifetime } from '@/lib/publicResourceCache'
import { ProfessorSummaryTrigger } from '@/features/professors'

export function CoursePastProfessors({ courseId }: { courseId: number }) {
  const fromYear = new Date().getFullYear() - 5
  const query = useQuery({
    queryKey: ['public', 'course-offerings', courseId],
    queryFn: ({ signal }) => loadCourseOfferings(courseId, signal),
    enabled: courseId > 0,
    staleTime: publicDataLifetime.offers,
    meta: { publicResources: ['classes'] },
  })
  const professors = useMemo(() => {
    const unique = new Map<
      number,
      { professor: { id: number; name: string }; classIds: Set<number> }
    >()
    for (const item of query.data ?? []) {
      if (!item.studyPeriodYear || item.studyPeriodYear < fromYear) continue
      for (const professor of item.professors) {
        const existing = unique.get(professor.id) ?? {
          professor,
          classIds: new Set<number>(),
        }
        existing.classIds.add(item.id)
        unique.set(professor.id, existing)
      }
    }
    return [...unique.values()]
      .map(({ professor, classIds }) => ({
        ...professor,
        classCount: classIds.size,
      }))
      .sort(
        (a, b) =>
          b.classCount - a.classCount || a.name.localeCompare(b.name, 'pt-BR'),
      )
  }, [fromYear, query.data])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Professores</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          Professores que já ministraram a disciplina desde {fromYear}.
        </p>
        {query.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando professores…
          </p>
        ) : query.isError ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Não foi possível carregar os professores dos oferecimentos.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void query.refetch()}
            >
              Tentar novamente
            </Button>
          </div>
        ) : professors.length ? (
          <ul className="space-y-2">
            {professors.map((professor) => (
              <li key={professor.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <ProfessorSummaryTrigger professor={professor} />
                  <span className="text-sm text-muted-foreground">
                    {professor.classCount}{' '}
                    {professor.classCount === 1 ? 'turma' : 'turmas'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Não há professores associados aos oferecimentos publicados desde{' '}
            {fromYear}.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
