import { indexDocuments } from './model'
import type { SearchCategory, SearchDocument } from './model'
import { appApiUrl, dataApiUrl, pomiSdk } from '@/api/client'
import { loadPublicCourses } from '@/catalog/data/publicCatalogResources'
import { publicDataLifetime, publicResources } from '@/lib/publicResourceCache'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'

type Context = {
  userId?: number
  getAccessToken: () => Promise<string>
  signal: AbortSignal
}
const document = (
  category: SearchCategory,
  id: number | string,
  name: string,
  code?: string,
  description?: string,
): SearchDocument => ({
  category,
  id: String(id),
  title: name,
  code,
  description,
  fields: [{ name, code }],
})
const publicCollection = <T>(
  name: string,
  origin: string,
  load: (signal: AbortSignal) => Promise<T>,
) =>
  publicResources.load({
    name,
    origin,
    lifetime: publicDataLifetime.stable,
    load,
  })
export async function loadSearchCategory(
  category: SearchCategory,
  context: Context,
) {
  const { signal, userId, getAccessToken } = context
  const options = { signal, getAccessToken }
  let documents: Array<SearchDocument>
  switch (category) {
    case 'courses':
      documents = (await loadPublicCourses({ signal })).map((item) =>
        document(
          category,
          item.id,
          item.name,
          item.code,
          `${item.credits} créditos`,
        ),
      )
      break
    case 'programs':
      documents = (
        await publicCollection('search-programs', dataApiUrl, (requestSignal) =>
          pomiSdk.data.programs.listAll({}, { signal: requestSignal }),
        )
      ).map((item) => document(category, item.id, item.name, String(item.code)))
      break
    case 'professors':
      documents = (
        await publicCollection('professors', dataApiUrl, (requestSignal) =>
          pomiSdk.data.professors.listAll(
            { page: 1, pageSize: 100 },
            { signal: requestSignal },
          ),
        )
      ).map((item) => document(category, item.id, item.name))
      break
    case 'tags':
      documents = (await pomiSdk.app.tags.listAll({}, { signal })).map((item) =>
        document(category, item.id, item.name),
      )
      break
    case 'groups':
      documents = (await pomiSdk.app.groups.listAll({}, { signal })).map(
        (item) => document(category, item.id, item.name),
      )
      break
    case 'events':
      documents = (
        await pomiSdk.app.groupCommunity.listGroupEventsAll({}, { signal })
      ).map((item) => {
        const date = item.startsAt ? new Date(item.startsAt) : undefined
        const ended = item.endsAt
          ? new Date(item.endsAt).getTime() < Date.now()
          : Boolean(date && date.getTime() < Date.now())
        return document(
          category,
          item.id,
          item.name,
          undefined,
          date
            ? `${date.toLocaleDateString('pt-BR')}${ended ? ' · Passado' : ''}`
            : 'Data não informada',
        )
      })
      break
    case 'exchange':
      documents = (
        await pomiSdk.data.exchangeNotices.listAll({}, { signal })
      ).map((item) =>
        document(
          category,
          item.id,
          item.title || 'Edital sem título',
          item.number ?? undefined,
          item.registrationEnd
            ? `Inscrições até ${item.registrationEnd}${item.registrationEnd < new Date().toLocaleDateString('en-CA') ? ' · Encerrado' : ''}`
            : 'Prazo não informado',
        ),
      )
      break
    case 'curricula':
      documents = (
        await pomiSdk.app.curriculums.listAll(userId!, {}, options)
      ).map((item) => document(category, item.id, item.name))
      break
    case 'plans':
      documents = (
        await pomiSdk.app.periodPlans.listAll(userId!, {}, options)
      ).map((item) =>
        document(
          category,
          item.id,
          item.name,
          undefined,
          studyPeriodLabel({
            year: item.studyPeriodYear,
            yearPeriod: item.studyPeriodYearPeriod,
          }),
        ),
      )
      break
    case 'history':
      documents = (
        await pomiSdk.app.courseAttempts.listAll(userId!, {}, options)
      )
        .filter((item) => item.status !== 'ENROLLED')
        .map((item) => ({
          ...document(
            category,
            item.id,
            item.course.name,
            item.course.code,
            item.studyPeriod
              ? studyPeriodLabel(item.studyPeriod)
              : 'Período não informado',
          ),
          courseCode: item.course.code,
        }))
      break
    case 'people':
      documents = []
      break
  }
  return indexDocuments(documents)
}
export const privateCategories = new Set<SearchCategory>([
  'people',
  'curricula',
  'plans',
  'history',
])
export { appApiUrl, dataApiUrl }
