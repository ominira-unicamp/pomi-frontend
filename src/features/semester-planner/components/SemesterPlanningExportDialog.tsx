import { useState } from 'react'
import {
  exportPreferencesKey,
  readExportPreferences,
  resolveExportOptions,
} from '../model/semesterExportPreferences'
import { useSemesterPlanningExport } from '../hooks/useSemesterPlanningExport'
import { SemesterPlanningExport } from './SemesterPlanningExport'
import type { ResolvedTheme } from '@/components/ThemeProvider'
import type {
  ExportOptions,
  SemesterPlanningExportData,
} from '../model/semesterPlanningExport'
import type { ExportPreferences } from '../model/semesterExportPreferences'
import { ContextualSelect } from '@/components/patterns/ContextualSelect'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { Button, buttonVariants } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { studyPeriodCode } from '@/catalog/model/studyPeriod'

export function SemesterPlanningExportDialog({
  data,
  initialTheme,
  onClose,
}: {
  data: SemesterPlanningExportData
  initialTheme: ResolvedTheme
  onClose: () => void
}) {
  const [preferences, setPreferences] = useState(readExportPreferences)
  const [previewMode, setPreviewMode] = useState<'width' | 'fit' | 'actual'>(
    'width',
  )
  const options = resolveExportOptions(preferences)
  const {
    captureRef,
    url,
    error,
    isGenerating,
    retry,
    theme,
    setTheme,
    width,
    height,
  } = useSemesterPlanningExport(
    preferences.theme ?? initialTheme,
    JSON.stringify({ data, options }),
    options.quality,
  )
  function save(next: ExportPreferences) {
    setPreferences(next)
    try {
      localStorage.setItem(exportPreferencesKey, JSON.stringify(next))
    } catch {
      return
    }
  }
  function toggle(key: keyof ExportOptions, value: boolean) {
    save({
      ...preferences,
      overrides: { ...preferences.overrides, [key]: value },
    })
  }
  const controls: Array<[keyof ExportOptions, string, boolean]> = [
    ['fullWeek', 'Exibir dias sem aulas', options.model !== 'agenda'],
    [
      'compact',
      'Compactar intervalos livres de 2h ou mais',
      options.model !== 'agenda',
    ],
    ['rooms', 'Exibir salas', true],
    ['times', 'Horários nos blocos', options.model !== 'agenda'],
    ['professors', 'Exibir professores', true],
    ['legend', 'Legenda de disciplinas', true],
    ['legendTimes', 'Horários na legenda', options.legend],
    [
      'reservations',
      'Reservas de curso informadas',
      data.classes.some((item) => item.reservationPrograms !== undefined),
    ],
    ['summary', 'Resumo do planejamento', true],
    ['conflictDetails', 'Detalhes de conflitos', true],
    [
      'includeName',
      'Incluir nome do planejamento (pode conter dados pessoais)',
      true,
    ],
  ]
  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Exportar planejamento como PNG"
      description="Escolha uma composição para consultar ou compartilhar seu planejamento."
      dialogContentClassName="max-w-6xl max-h-[94dvh] flex flex-col overflow-hidden lg:h-[90dvh]"
      bodyClassName="min-h-0 overflow-y-auto lg:flex-1 lg:overflow-hidden"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
          {url ? (
            <a
              className={buttonVariants()}
              href={url}
              download={`planejamento-${studyPeriodCode(data.period)}.png`}
            >
              Baixar PNG
            </a>
          ) : (
            <Button disabled>Baixar PNG</Button>
          )}
        </div>
      }
    >
      <div className="grid gap-5 lg:h-full lg:min-h-0 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div
          role="region"
          aria-label="Configurações da exportação"
          tabIndex={0}
          className="space-y-4 lg:min-h-0 lg:overflow-y-auto lg:pr-3 lg:pb-2"
        >
          <div className="space-y-2">
            <p className="text-sm font-bold">Modelo</p>
            <ContextualSelect
              label="Modelo"
              value={preferences.model}
              onChange={(model) =>
                save({ ...preferences, model: model as ExportOptions['model'] })
              }
              options={[
                { value: 'schedule', label: 'Horário' },
                { value: 'complete', label: 'Completo' },
                { value: 'agenda', label: 'Agenda por dia' },
              ]}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-bold">Tema da imagem</p>
            <ContextualSelect
              label="Tema da imagem"
              value={theme}
              onChange={(value) => {
                setTheme(value as ResolvedTheme)
                save({ ...preferences, theme: value as ResolvedTheme })
              }}
              options={[
                { value: 'light', label: 'Claro' },
                { value: 'dark', label: 'Escuro' },
              ]}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-bold">Visualização da prévia</p>
            <ContextualSelect
              label="Visualização da prévia"
              value={previewMode}
              disabled={!url}
              onChange={(value) =>
                setPreviewMode(value as 'width' | 'fit' | 'actual')
              }
              options={[
                { value: 'width', label: 'Preencher largura' },
                { value: 'fit', label: 'Imagem inteira' },
                { value: 'actual', label: 'Tamanho original' },
              ]}
            />
          </div>
          <details>
            <summary className="cursor-pointer text-sm font-bold">
              Personalizar imagem
            </summary>
            <div className="space-y-4 pt-4">
              {controls
                .filter(([, , visible]) => visible)
                .map(([key, label]) => (
                  <label key={key} className="flex items-start gap-2 text-sm">
                    <Checkbox
                      checked={Boolean(options[key])}
                      onCheckedChange={(checked) =>
                        toggle(key, checked === true)
                      }
                    />
                    {label}
                  </label>
                ))}
              <p className="text-sm font-bold">Qualidade</p>
              <ContextualSelect
                label="Qualidade"
                value={String(options.quality)}
                onChange={(value) =>
                  save({
                    ...preferences,
                    overrides: {
                      ...preferences.overrides,
                      quality: Number(value) as 1 | 2 | 3,
                    },
                  })
                }
                options={[
                  { value: '1', label: 'Padrão · 1×' },
                  { value: '2', label: 'Alta · 2×' },
                  { value: '3', label: 'Máxima · 3×' },
                ]}
              />
              <p className="text-sm font-bold">Proporção</p>
              <ContextualSelect
                label="Proporção"
                value={options.aspect}
                onChange={(value) =>
                  save({
                    ...preferences,
                    overrides: {
                      ...preferences.overrides,
                      aspect: value as ExportOptions['aspect'],
                    },
                  })
                }
                options={[
                  { value: 'auto', label: 'Automática' },
                  { value: '9:16', label: '9:16 · vertical' },
                  { value: '4:5', label: '4:5' },
                  { value: '1:1', label: '1:1 · quadrada' },
                  { value: '16:9', label: '16:9 · horizontal' },
                ]}
              />
              <p className="text-xs text-muted-foreground">
                A escala da grade é{' '}
                {options.compact && options.model !== 'agenda'
                  ? 'compactada com intervalos identificados'
                  : 'proporcional'}
                .
              </p>
            </div>
          </details>
          <Button
            variant="ghost"
            onClick={() => {
              save({ model: 'schedule', overrides: {} })
              setTheme(initialTheme)
              setPreviewMode('width')
            }}
          >
            Restaurar padrões
          </Button>
        </div>
        <div className="min-w-0 space-y-2 lg:flex lg:min-h-0 lg:flex-col">
          <div className="shrink-0">
            <p className="text-sm font-bold">Pré-visualização</p>
          </div>
          <div
            tabIndex={previewMode !== 'fit' ? 0 : undefined}
            role={previewMode !== 'fit' ? 'region' : undefined}
            aria-label={
              previewMode !== 'fit'
                ? 'Pré-visualização: use as setas para percorrer'
                : undefined
            }
            aria-busy={isGenerating}
            className={`h-[48dvh] min-h-48 lg:h-auto lg:min-h-0 lg:flex-1 rounded-md border border-border bg-muted p-2 ${previewMode !== 'fit' ? 'overflow-auto' : 'flex items-center justify-center'}`}
          >
            {isGenerating && (
              <p role="status" className="p-6 text-center">
                Gerando PNG…
              </p>
            )}
            {error && (
              <div role="alert" className="space-y-3 p-4">
                <p>{error}</p>
                <Button variant="outline" onClick={retry}>
                  Tentar novamente
                </Button>
              </div>
            )}
            {url && (
              <img
                src={url}
                alt={`Prévia do planejamento no tema ${theme === 'dark' ? 'escuro' : 'claro'}`}
                className={
                  previewMode === 'fit'
                    ? 'max-h-full max-w-full object-contain'
                    : previewMode === 'width'
                      ? 'h-auto w-full max-w-none'
                      : 'h-auto max-w-none'
                }
                style={
                  previewMode === 'actual'
                    ? { width: width ? width / options.quality : undefined }
                    : undefined
                }
              />
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            PNG{width && height ? ` · ${width} × ${height} px` : ''} ·{' '}
            {options.quality}× · Sem identificação pessoal por padrão
          </p>
        </div>
      </div>
      <SemesterPlanningExport
        data={data}
        theme={theme}
        captureRef={captureRef}
        options={options}
      />
    </ResponsiveDialog>
  )
}
