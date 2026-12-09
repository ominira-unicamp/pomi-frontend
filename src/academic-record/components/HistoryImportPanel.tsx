import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { StudentHistoryImportSummary } from '@/academic-record/data/studentApi'
import { useHistoryImport } from '@/academic-record/hooks/useHistoryImport'
import { HistoryImportDialog } from '@/academic-record/components/HistoryImportDialog'
import { LambdaHistoryImportDialog } from '@/academic-record/components/LambdaHistoryImportDialog'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { listStudentCourseAttempts } from '@/academic-record/data/studentApi'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'

export function HistoryImportPanel({
  userId,
  onDirtyChange,
  onSavingChange,
  onSummary,
  showIntroduction = true,
}: {
  userId: number
  showIntroduction?: boolean
  onDirtyChange?: (dirty: boolean) => void
  onSavingChange?: (saving: boolean) => void
  onSummary?: (summary: StudentHistoryImportSummary) => void
}) {
  const auth = useOptionalAuth()
  const fileInput = useRef<HTMLInputElement>(null)
  const { pending, setPending, busy, error, summary, parse, confirm } =
    useHistoryImport(userId, onSummary)
  const [lambdaOpen, setLambdaOpen] = useState(false)
  const [lambdaBusy, setLambdaBusy] = useState(false)
  const attemptsKey = privateQueryKeys.courseAttempts(
    auth.sessionSubject ?? 'unknown-session',
    userId,
  )
  const attempts = useQuery({
    queryKey: attemptsKey,
    queryFn: () => listStudentCourseAttempts(userId, auth.getAccessToken),
  })
  useEffect(() => {
    onDirtyChange?.(!!pending || lambdaOpen)
  }, [pending, lambdaOpen, onDirtyChange])
  useEffect(() => {
    onSavingChange?.(busy || lambdaBusy)
  }, [busy, lambdaBusy, onSavingChange])
  return (
    <div className="space-y-4">
      {showIntroduction && (
        <p>
          As disciplinas e seus resultados ajudam a consultar o progresso no
          curso e a considerar aprovações no planejamento. Não é necessário
          configurar um vínculo acadêmico para importar.
        </p>
      )}
      {attempts.isPending && (
        <p role="status">Consultando seu histórico salvo…</p>
      )}
      {attempts.isSuccess && (
        <p className="text-sm text-muted-foreground">
          {attempts.data.length > 0
            ? `Você já tem ${attempts.data.length} ${attempts.data.length === 1 ? 'registro salvo' : 'registros salvos'}. Uma nova importação permite comparar e atualizar os dados.`
            : 'Você ainda não tem registros acadêmicos salvos.'}
        </p>
      )}
      <details className="rounded-md border border-border p-3">
        <summary className="min-h-8 cursor-pointer font-semibold">
          Como preparar o PDF da DAC
        </summary>
        <div className="mt-2 space-y-2 text-sm">
          <p>
            No e-DAC, acesse Documentos → Histórico Escolar. Prefira o histórico
            analítico, com todas as disciplinas e resultados.
          </p>
          <p>
            O PDF é lido no navegador. Antes de salvar, você revisa os registros
            e escolhe o que importar; divergências exigem confirmação.
          </p>
          <a
            className="pomi-focus text-primary underline"
            href="https://www.dac.unicamp.br/portal/servicos/servicos-oferecidos/documentos-academicos"
            target="_blank"
            rel="noreferrer"
          >
            Orientações da DAC sobre o histórico escolar
          </a>
        </div>
      </details>
      {attempts.isError && (
        <div role="alert">
          <p>
            Não foi possível consultar os registros existentes para comparar o
            histórico.
          </p>
          <Button onClick={() => void attempts.refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      <input
        ref={fileInput}
        aria-label="PDF do histórico da DAC"
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void parse(file)
        }}
      />
      <div className="flex flex-wrap gap-3">
        <Button
          disabled={busy || !attempts.isSuccess}
          onClick={() => fileInput.current?.click()}
        >
          Selecionar PDF da DAC
        </Button>
        <Button
          variant="outline"
          disabled={busy || !attempts.isSuccess}
          onClick={() => setLambdaOpen(true)}
        >
          Importação automática (experimental)
        </Button>
      </div>
      {busy && <p role="status">Processando histórico…</p>}
      {error && !pending && <p role="alert">{error}</p>}
      {summary && (
        <div role="status">
          <p>Histórico importado e salvo.</p>
          <p>
            {summary.created} registros criados · {summary.updated} atualizados.
          </p>
          <p>{summary.skipped} registros ignorados.</p>
          {summary.warnings.map((warning, index) => (
            <p key={index}>
              {warning.code ? `${warning.code}: ` : ''}
              {warning.message}
            </p>
          ))}
        </div>
      )}
      <HistoryImportDialog
        key={pending ? JSON.stringify(pending.value) : 'empty'}
        value={pending}
        attempts={attempts.data ?? []}
        importing={busy}
        error={error || undefined}
        onOpenChange={(open) => {
          if (!open && !busy) setPending(undefined)
        }}
        onConfirm={(value) => void confirm(value)}
      />
      <LambdaHistoryImportDialog
        open={lambdaOpen}
        onBusyChange={setLambdaBusy}
        onOpenChange={setLambdaOpen}
        onResult={(result) => {
          setPending(result)
        }}
      />
    </div>
  )
}
