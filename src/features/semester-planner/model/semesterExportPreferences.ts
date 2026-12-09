import { defaultExportOptions } from './semesterPlanningExport'
import type { ResolvedTheme } from '@/components/ThemeProvider'
import type { ExportOptions } from './semesterPlanningExport'

export const exportPreferencesKey = 'pomi-semester-export-v1'
export type ExportPreferences = {
  model: ExportOptions['model']
  theme?: ResolvedTheme
  overrides: Partial<ExportOptions>
}
export function readExportPreferences(): ExportPreferences {
  const fallback: ExportPreferences = { model: 'schedule', overrides: {} }
  try {
    const parsed = JSON.parse(
      localStorage.getItem(exportPreferencesKey) ?? 'null',
    )
    if (!parsed || !['schedule', 'complete', 'agenda'].includes(parsed.model))
      return fallback
    const overrides: Partial<ExportOptions> = {}
    for (const key of Object.keys(defaultExportOptions) as Array<
      keyof ExportOptions
    >) {
      if (
        typeof defaultExportOptions[key] === 'boolean' &&
        typeof parsed.overrides?.[key] === 'boolean'
      )
        Object.assign(overrides, { [key]: parsed.overrides[key] })
    }
    if ([1, 2, 3].includes(parsed.overrides?.quality))
      overrides.quality = parsed.overrides.quality
    if (
      ['auto', '9:16', '4:5', '1:1', '16:9'].includes(parsed.overrides?.aspect)
    )
      overrides.aspect = parsed.overrides.aspect
    return {
      model: parsed.model,
      theme: ['light', 'dark'].includes(parsed.theme)
        ? parsed.theme
        : undefined,
      overrides,
    }
  } catch {
    return fallback
  }
}
export function resolveExportOptions(
  preferences: ExportPreferences,
): ExportOptions {
  return {
    ...defaultExportOptions,
    legend: preferences.model === 'complete',
    professors: preferences.model === 'complete',
    conflictDetails: preferences.model === 'complete',
    ...preferences.overrides,
    model: preferences.model,
  }
}
