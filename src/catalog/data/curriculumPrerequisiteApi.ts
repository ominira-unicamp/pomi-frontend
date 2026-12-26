import { prerequisiteAlternativeKey } from '@pomi/academic-domain/prerequisite/rules'
import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import type { CourseId } from '@pomi/academic-domain/curriculum/model'
import type {
  CoursePrerequisiteRule,
  PrerequisiteItem,
} from '@pomi/academic-domain/prerequisite/rules'
import type { CatalogCourse } from '@ominira/pomi-sdk/generated/data'
import {
  loadPublicCatalogCourses,
  loadPublicCatalogs,
} from '@/catalog/data/publicCatalogResources'

type CurriculumApiCatalogCourse = CatalogCourse
type CurriculumApiPrerequisiteItem =
  CatalogCourse['prerequisites']['any'][number]['all'][number]

export type CurrentYearPrerequisites = Readonly<{
  catalogId: number
  year: number
  courseIds: ReadonlyArray<CourseId>
  rules: ReadonlyArray<CoursePrerequisiteRule>
}>

export class CurrentCatalogUnavailableError extends Error {
  constructor(readonly year: number) {
    super(`Current catalog ${year} is unavailable`)
    this.name = 'CurrentCatalogUnavailableError'
  }
}

export function currentCatalogYear(date = new Date()) {
  return Number(
    new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      timeZone: 'America/Sao_Paulo',
    }).format(date),
  )
}

function prerequisiteItemFromApi(
  item: CurriculumApiPrerequisiteItem,
): PrerequisiteItem {
  if (item.type === 'SPECIAL_REQUIREMENT') {
    const specialRequirement = item.specialRequirement
    return {
      target: {
        type: 'special',
        requirementType:
          specialRequirement.type === 'AUTHORIZATION'
            ? 'AUTHORIZATION'
            : 'PROGRESSION_COEFFICIENT',
        value:
          specialRequirement.type === 'AUTHORIZATION'
            ? 0
            : specialRequirement.progressionCoefficient.value,
      },
    }
  }
  if (item.course.courseId !== null) {
    return {
      target: {
        type: 'course',
        courseId: String(item.course.courseId) as CourseId,
        fulfillment: item.course.fulfillment,
      },
    }
  }
  return {
    target: {
      type: 'unresolvedCourse',
      fulfillment: item.course.fulfillment,
    },
  }
}

export function ruleFromApi(
  course: CurriculumApiCatalogCourse,
): CoursePrerequisiteRule {
  return {
    courseId: String(course.courseId) as CourseId,
    alternatives: course.prerequisites.any
      .map((alternative) => {
        const allOf = alternative.all.map(prerequisiteItemFromApi)
        return { key: prerequisiteAlternativeKey(allOf), allOf }
      })
      .sort((left, right) => left.key.localeCompare(right.key)),
  }
}

async function loadForYear(
  year: number,
  options?: PublicLoadOptions,
): Promise<CurrentYearPrerequisites> {
  const catalogs = await loadPublicCatalogs(options)
  const catalog = catalogs.find((item) => item.year === year)
  if (!catalog) throw new CurrentCatalogUnavailableError(year)
  const courses = await loadPublicCatalogCourses(catalog.id, undefined, options)
  return {
    catalogId: catalog.id,
    year,
    courseIds: courses.map((course) => String(course.courseId) as CourseId),
    rules: courses
      .map(ruleFromApi)
      .filter((rule) => rule.alternatives.length > 0)
      .sort((left, right) => left.courseId.localeCompare(right.courseId)),
  }
}

export function loadCatalogPrerequisites(
  year: number,
  options?: PublicLoadOptions,
) {
  return loadForYear(year, options)
}

export function loadCurrentYearPrerequisites(date = new Date()) {
  return loadCatalogPrerequisites(currentCatalogYear(date))
}
