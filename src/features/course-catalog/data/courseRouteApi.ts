import { getCourse } from '@/catalog/data/courseCatalogApi'

export async function resolveCourseCode(value: string) {
  if (/^\d+$/.test(value)) return (await getCourse(Number(value))).code
  return value.trim().toUpperCase()
}
