import { describe, expect, it } from 'vitest'
import { emptyGuide } from '@pomi/planner-domain/semester'
import { buildSemesterGuideView } from './semesterGuideView'
import type {
  CatalogId,
  CatalogProgramId,
  CatalogProgramVariantId,
  CourseId,
  ProgramId,
} from '@pomi/planner-domain/curriculum'
import type { SemesterPlanningDocument } from '@pomi/planner-domain/semester'

type Input = Parameters<typeof buildSemesterGuideView>[0]
const courses = [
  { id: 1, code: 'MC101', name: 'Primeira', credits: 4 },
  { id: 2, code: 'MC102', name: 'Segunda', credits: 4 },
  { id: 3, code: 'MC103', name: 'Terceira', credits: 4 },
  { id: 4, code: 'MC104', name: 'Customizada', credits: 4 },
]
const specific = (id: number) => ({
  type: 'specificCourse' as const,
  courseId: String(id) as CourseId,
})
function fixture(mode: 'program' | 'custom_curriculum' = 'program'): Input {
  const document: SemesterPlanningDocument = {
    name: 'Plano',
    studyPeriodId: 1,
    curriculumId: 8,
    classIds: [],
    guide: { ...emptyGuide(), mode, customCurriculumId: 8 },
  }
  return {
    data: { courses, classes: [], meetings: [], studyPeriods: [] },
    snapshot: { document, selectedClasses: [], conflicts: [] },
    document,
    curriculum: {
      name: 'Meu currículo',
      isFavorite: false,
      selection: {
        catalogProgramId: null,
        catalogProgramVariantId: null,
        languageId: null,
      },
      planningStart: null,
      currentPeriodId: null,
      periods: [{ id: '1', position: 3 }],
      courses: [{ courseId: '4', periodId: '1' }],
    },
    anonymousSuggestionCourseIds: [
      { semester: 2, courseIds: [2] },
      { semester: 1, courseIds: [1] },
    ],
    completedCourseIds: new Set(),
    eligibility: {
      prerequisitesReady: false,
      reservationsReady: false,
      acceptedCourseIds: new Set(),
      matchedClassIds: new Set(),
      prerequisites: new Map(),
      reservations: new Map(),
    } as Input['eligibility'],
    filters: {
      search: '',
      courseId: '',
      start: '',
      end: '',
      timePeriods: [],
      days: [],
      withoutUnavailable: false,
      withoutCompleted: false,
      withoutIncluded: false,
      withoutConflict: false,
      prerequisitesSatisfied: false,
      reservationMatched: false,
    },
    guideCurriculumId: 8,
    guideMode: mode,
    manualCourseIds: [],
    programLanguageId: '',
    programCatalogProgramVariantId: '7',
    selectedProgramCatalog: {
      id: '5' as CatalogProgramId,
      title: 'Curso',
      catalog: { id: '1' as CatalogId, year: 2026 },
      program: { id: '1' as ProgramId, code: '1', name: 'Curso' },
      baseBlocks: {
        mandatory: [
          { type: 'course', source: { type: 'base' }, selector: specific(1) },
          { type: 'course', source: { type: 'base' }, selector: specific(3) },
        ],
        electives: [
          {
            type: 'electiveCredits',
            source: { type: 'base' },
            requiredCredits: 8,
            eligibleCourses: [{ type: 'prefix', prefix: 'MC' }],
          },
        ],
      },
      variants: [
        {
          id: '7' as CatalogProgramVariantId,
          code: '7',
          name: 'Modalidade',
          specializationId: null,
          blocks: { mandatory: [], electives: [] },
        },
      ],
      languages: [],
    },
  }
}
describe('semester guide composition', () => {
  it('orders suggestion semesters and keeps each discipline in only its first occurrence', () => {
    const view = buildSemesterGuideView(fixture())!
    expect(view.visibleDisciplineGroups.map((group) => group.semester)).toEqual(
      [1, 2],
    )
    expect(
      view.visibleDisciplineGroups.flatMap((group) =>
        group.courses.map(({ course }) => course.id),
      ),
    ).toEqual([1, 2])
    expect([...view.suggestionCourseIds]).toEqual([1, 2])
  })
  it('excludes suggested disciplines from elective options while preserving the credits and selectors', () => {
    const view = buildSemesterGuideView(fixture())!
    const elective = view.selectedProgramBlocks[0].blocks.electives[0]
    expect(
      view.selectedProgramBlocks[0].blocks.mandatory.map(
        (item) => item.selector,
      ),
    ).toEqual([specific(3)])
    expect(elective.requiredCredits).toBe(8)
    expect(elective.eligibleCourses).toEqual([{ type: 'prefix', prefix: 'MC' }])
    expect(
      view.coursesForElectiveRequirement(elective).map((course) => course.id),
    ).toEqual([3, 4])
    expect(view.guideClassContext.courseIds.has(1)).toBe(true)
    expect(view.guideClassContext.courseIds.has(3)).toBe(true)
  })
  it('keeps suggested disciplines out of the trailing blocks even when filters hide them', () => {
    const input = fixture()
    input.completedCourseIds = new Set([1])
    input.filters = { ...input.filters, withoutCompleted: true }
    const view = buildSemesterGuideView(input)!
    expect(
      view.visibleDisciplineGroups.flatMap((group) =>
        group.courses.map(({ course }) => course.id),
      ),
    ).not.toContain(1)
    expect(view.suggestionCourseIds.has(1)).toBe(true)
  })
  it('uses only saved curriculum periods and courses in custom mode', () => {
    const view = buildSemesterGuideView(fixture('custom_curriculum'))!
    expect(view.visibleDisciplineGroups.map((group) => group.semester)).toEqual(
      [3],
    )
    expect(
      view.visibleDisciplineGroups[0].courses.map(({ course }) => course.id),
    ).toEqual([4])
    expect(view.guideClassContext.courseIds.has(1)).toBe(false)
    expect(view.guideClassContext.courseIds.has(4)).toBe(true)
  })
  it('keeps a program without suggestion available through its blocks', () => {
    const input = fixture()
    input.anonymousSuggestionCourseIds = []
    const view = buildSemesterGuideView(input)!
    expect(view.visibleDisciplineGroups).toEqual([])
    expect(view.selectedProgramBlocks[0].blocks.mandatory).toHaveLength(2)
    expect(view.suggestionCourseIds.size).toBe(0)
  })
})

it('places a repeated discipline in its earliest suggested semester', () => {
  const input = fixture()
  input.anonymousSuggestionCourseIds = [
    { semester: 3, courseIds: [2] },
    { semester: 1, courseIds: [2] },
  ]
  const view = buildSemesterGuideView(input)!
  expect(view.visibleDisciplineGroups).toHaveLength(1)
  expect(view.visibleDisciplineGroups[0].semester).toBe(1)
})

it('hides covered courses consistently and lists every covered guide course regardless of search', () => {
  const input = fixture()
  const proof = {
    type: 'containment' as const,
    courseId: 1,
    courseCode: 'MC101',
    prerequisiteOnly: false,
    members: [
      {
        type: 'history' as const,
        courseId: 9,
        courseCode: 'MC999',
        attemptId: 1,
        period: null,
      },
    ],
  }
  input.eligibility.coverage = {
    directAlternatives: new Map(),
    hypotheticalGeneral: new Map([[1, proof]]),
    hypotheticalPrerequisites: new Map(),
    alternativesGeneral: new Map(),
    alternativesPrerequisites: new Map(),
    general: new Map([[1, proof]]),
    direct: new Map(),
    prerequisites: new Map(),
    possibleGeneral: new Map(),
    possiblePrerequisites: new Map(),
  }
  input.data = {
    ...input.data!,
    classes: [
      { id: 10, code: 'A', courseId: 1, courseCode: 'MC101', professors: [] },
    ],
  }
  input.filters = { ...input.filters, withoutCompleted: true }
  const view = buildSemesterGuideView(input)!
  expect(view.filteredGuideClasses).toEqual([])
  expect(
    view.visibleDisciplineGroups.flatMap((group) =>
      group.courses.map(({ course }) => course.id),
    ),
  ).not.toContain(1)
  expect(view.excludedCoverageCourses.map(({ course }) => course.id)).toEqual([
    1,
  ])
  input.filters = { ...input.filters, search: 'inexistente' }
  expect(
    buildSemesterGuideView(input)!.excludedCoverageCourses.map(
      ({ course }) => course.id,
    ),
  ).toEqual([1])
  input.filters = { ...input.filters, search: '', withoutCompleted: false }
  expect(
    buildSemesterGuideView(input)!.filteredGuideClasses.map((item) => item.id),
  ).toEqual([10])
  expect(buildSemesterGuideView(input)!.excludedCoverageCourses).toEqual([])
})
