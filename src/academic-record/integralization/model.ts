import { resolveCurriculumRequirements } from '@pomi/academic-domain/curriculum/requirements'
import type { IntegralizationInput as AcademicIntegralizationInput } from '@pomi/academic-domain/integralization'
import type {
  CatalogProgramOption,
  CourseId,
  CurriculumPlannerStaticData,
  CurriculumSelection,
} from '@pomi/planner-domain/curriculum'
import type { CoverageCourse } from '@pomi/academic-domain/coverage'
import type { CatalogCourse } from '@ominira/pomi-sdk/generated/data'
import type { StudentCourseAttempt } from '../data/studentApi'

export type IntegralizationInput = AcademicIntegralizationInput &
  Readonly<{
    historyAvailable: boolean
    coverageAvailable: boolean
  }>

export function historyCatalogYears(
  occurrences: ReadonlyArray<{
    studyPeriod: { year: number } | null
  }>,
): ReadonlyArray<number> {
  return occurrences.flatMap((item) =>
    item.studyPeriod ? [item.studyPeriod.year] : [],
  )
}

export type IntegralizationAttempt = Omit<
  StudentCourseAttempt,
  'origin' | 'studyPeriod'
> & {
  origin?: StudentCourseAttempt['origin']
  studyPeriod: StudentCourseAttempt['studyPeriod'] | null
}

export type IntegralizationCatalogData = Readonly<{
  entries: ReadonlyArray<CatalogCourse>
  historical: ReadonlyArray<
    Readonly<{ year: number; entries: ReadonlyArray<CatalogCourse> }>
  >
  coverageCourses: ReadonlyArray<CoverageCourse>
}>

export function estimateAttendedPeriods(entryYear?: number, now = new Date()) {
  if (!entryYear || !Number.isInteger(entryYear) || entryYear < 1900)
    return undefined
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(now)
  const year = Number(parts.find((part) => part.type === 'year')?.value)
  const month = Number(parts.find((part) => part.type === 'month')?.value)
  if (entryYear > year) return undefined
  return (year - entryYear) * 2 + (month <= 6 ? 1 : 2)
}

export function withoutCompletedCourseOccurrences(
  input: IntegralizationInput,
  completedCourseIds: ReadonlyArray<CourseId>,
): IntegralizationInput {
  if (!completedCourseIds.length) return input
  const completed = new Set(completedCourseIds)
  return {
    ...input,
    occurrences: input.occurrences.filter(
      (occurrence) => !completed.has(occurrence.courseId),
    ),
  }
}

export function selectionForProfile(
  data: CurriculumPlannerStaticData,
  profile?: {
    catalogId: number | null
    programId: number | null
    specializationId: number | null
    languageId: number | null
  },
): CurriculumSelection {
  const program = data.catalogPrograms.find(
    (item) =>
      Number(item.catalog.id) === profile?.catalogId &&
      Number(item.program.id) === profile.programId,
  )
  const variant =
    program?.variants.find(
      (item) => item.specializationId === profile?.specializationId,
    ) ?? (program?.variants.length === 1 ? program.variants[0] : undefined)
  return {
    catalogProgramId: program?.id,
    catalogProgramVariantId: variant?.id,
    languageId:
      profile?.languageId == null
        ? undefined
        : (String(profile.languageId) as CurriculumSelection['languageId']),
  }
}
export function buildIntegralizationInput({
  data,
  selection,
  attempts,
  catalog,
  historyAvailable,
}: {
  data: CurriculumPlannerStaticData
  selection: CurriculumSelection
  attempts: ReadonlyArray<IntegralizationAttempt>
  catalog?: IntegralizationCatalogData
  historyAvailable: boolean
}): IntegralizationInput | undefined {
  const program = data.catalogPrograms.find(
    (item) => item.id === selection.catalogProgramId,
  )
  if (!program) return undefined
  const requirements = resolveCurriculumRequirements({
    baseBlocks: program.baseBlocks,
    variants: program.variants,
    languages: program.languages,
    selectedVariantId: selection.catalogProgramVariantId,
    selectedLanguageId: selection.languageId,
  })
  const { variant, language } = requirements
  const entries = new Map(catalog?.entries.map((item) => [item.courseId, item]))
  const allCourses = new Map(data.courses.map((item) => [item.id, item]))
  for (const attempt of attempts)
    if (!allCourses.has(String(attempt.courseId) as CourseId))
      allCourses.set(String(attempt.courseId) as CourseId, {
        id: String(attempt.courseId) as CourseId,
        code: attempt.course.code,
        name: attempt.course.name,
        credits: attempt.course.credits,
      })
  const hours = (entry: CatalogCourse | undefined) =>
    entry?.workload.guidedExtensionHours != null &&
    entry.workload.practicalExtensionHours != null
      ? entry.workload.guidedExtensionHours +
        entry.workload.practicalExtensionHours
      : null
  const publishedExtensionHours =
    variant?.information?.integralizationExtensionHours ?? null
  const supervisedHours =
    variant?.information?.integralizationSupervisedHours ?? null
  const extensionHoursEstimated =
    [2023, 2024].includes(program.catalog.year) &&
    publishedExtensionHours === null &&
    supervisedHours !== null &&
    supervisedHours > 0
  return {
    courses: [...allCourses.values()],
    blocks: {
      ...requirements.blocks,
    },
    electiveLabels: [
      program.baseBlocks,
      ...(variant ? [variant.blocks] : []),
      ...(language ? [language.blocks] : []),
    ].flatMap((source) =>
      source.electives.map(
        (requirement, index) =>
          `${requirement.source.type === 'base' ? 'Núcleo comum' : requirement.source.type === 'variant' ? (variant?.name ?? 'Modalidade') : (language?.name ?? 'Língua')} · Bloco eletivo ${index + 1}`,
      ),
    ),
    totalCredits: variant?.information?.integralizationCredits ?? null,
    maximumSemesters:
      variant?.information?.integralizationMaximumSemesters ?? null,
    extensionHoursRequired: extensionHoursEstimated
      ? supervisedHours * 0.1
      : publishedExtensionHours,
    extensionHoursEstimated,
    extensionApplicable: program.catalog.year >= 2023,
    completeSelection: Boolean(
      (!program.variants.length || variant) &&
      (!program.languages.length || language),
    ),
    historyAvailable,
    coverageAvailable: Boolean(catalog),
    coverageCourses: catalog?.coverageCourses,
    courseDetails: [...allCourses.values()].map((course) => ({
      courseId: course.id,
      evaluationMode: entries.get(Number(course.id))?.evaluation ?? null,
      extensionHours: hours(entries.get(Number(course.id))),
    })),
    occurrences: attempts.map((attempt) => {
      const historical = catalog?.historical
        .find((item) => item.year === attempt.studyPeriod?.year)
        ?.entries.find((item) => item.courseId === attempt.courseId)
      return {
        id: String(attempt.id),
        courseId: String(attempt.courseId) as CourseId,
        status: attempt.status,
        evaluationMode: attempt.evaluationMode,
        grade: attempt.grade,
        credits: attempt.course.credits,
        origin:
          attempt.origin ??
          (attempt.status === 'APPROVED_BY_PROFICIENCY'
            ? 'PROFICIENCY'
            : 'UNKNOWN'),
        isFromOtherAdmission: attempt.isFromOtherAdmission,
        period: attempt.studyPeriod,
        extensionHours: hours(historical),
      }
    }),
  }
}
export function programForSelection(
  data: CurriculumPlannerStaticData,
  selection: CurriculumSelection,
): CatalogProgramOption | undefined {
  return data.catalogPrograms.find(
    (item) => item.id === selection.catalogProgramId,
  )
}
