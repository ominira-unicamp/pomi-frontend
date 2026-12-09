import { notFound } from '@tanstack/react-router'
import { ApiError } from '@/api/errors'
import { getCourse } from '@/catalog/data/courseCatalogApi'

export async function resolveCourseCode(value: string, signal?: AbortSignal) {
  if (/^\d+$/.test(value)) {
    try {
      return (await getCourse(Number(value), signal)).code
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  }
  return value.trim().toUpperCase()
}
