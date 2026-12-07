import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useBlocker } from '@tanstack/react-router'
import { Check, Minus } from 'lucide-react'
import { welcomeReturnTo } from './welcomeNavigation'
import { AcademicWelcomeStep, ProfileWelcomeStep } from './WelcomeSteps'
import { useCurrentUser } from '@/features/identity/index'
import { HistoryImportPanel } from '@/academic-record/components/HistoryImportPanel'
import { pomiSdk } from '@/api/client'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Brand } from '@/components/Brand'
import { Section, SectionTitle } from '@/components/patterns/Section'
import { InlineMessage } from '@/components/patterns/InlineMessage'
import { ThemeMenu } from '@/components/ThemeMenu'
import {
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
} from '@/components/PageLayout'
import { WelcomeSemesterPlanning } from '@/features/semester-planner'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'

const steps = [
  {
    name: 'Sua graduação',
    benefit:
      'Configure seu curso para orientar os planejamentos e consultar seu currículo.',
  },
  {
    name: 'Seu histórico',
    benefit:
      'Traga as disciplinas que você já cursou para consultar seu progresso e orientar os próximos planejamentos.',
  },
  {
    name: 'Perfil e privacidade',
    benefit:
      'Escolha como se apresentar e com quem compartilhar suas informações. Preencher seu perfil não ativa o compartilhamento.',
  },
  {
    name: 'Tudo pronto',
    benefit:
      'Você já pode começar. Suas informações podem ser complementadas depois em Minha conta e Situação do curso.',
  },
]

export function WelcomePage() {
  const auth = useOptionalAuth()
  const current = useCurrentUser()
  if (!auth.initialized || (auth.isAuthenticated && current.isPending))
    return (
      <PageContainer>
        <LoadingState label="Carregando sua conta" />
      </PageContainer>
    )
  if (!auth.isAuthenticated)
    return (
      <PageContainer>
        <PageHeader title="Boas-vindas ao POMI" />
        <Button onClick={() => void auth.login(window.location.href)}>
          Entrar
        </Button>
      </PageContainer>
    )
  if (current.isError)
    return (
      <PageContainer>
        <ErrorState
          title="Não foi possível carregar sua conta"
          description="Tente novamente para continuar."
        />
        <Button onClick={() => void current.refetch()}>Tentar novamente</Button>
      </PageContainer>
    )
  if (!current.data?.welcomePending)
    return (
      <PageContainer>
        <PageHeader title="Minha conta" />
        <Button onClick={() => window.location.assign('/perfil')}>
          Acessar minha conta
        </Button>
      </PageContainer>
    )
  if (typeof current.data.userId !== 'number')
    return (
      <PageContainer>
        <ErrorState
          title="Conta de usuário necessária"
          description="Entre com uma conta pessoal para configurar seu perfil."
        />
      </PageContainer>
    )
  return (
    <WelcomeFlow
      key={`${auth.sessionSubject}:${current.data.userId}`}
      userId={current.data.userId}
    />
  )
}

function WelcomeFlow({ userId }: { userId: number }) {
  const auth = useOptionalAuth()
  const client = useQueryClient()
  const [step, setStep] = useState(0)
  const [visited, setVisited] = useState([0])
  const [completed, setCompleted] = useState<Array<number>>([])
  const [skipped, setSkipped] = useState<Array<number>>([])
  const [dirty, setDirty] = useState<Record<number, boolean>>({})
  const [busy, setBusy] = useState<Record<number, boolean>>({})
  const [ready, setReady] = useState<Record<number, boolean>>({ 1: true })
  const leaving = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const anyDirty = Object.values(dirty).some(Boolean)
  const anyBusy = Object.values(busy).some(Boolean)
  const returnTo = welcomeReturnTo(
    new URLSearchParams(window.location.search).get('returnTo'),
    window.location.origin,
  )
  const finish = useMutation({
    mutationFn: async (destination: string) => {
      await pomiSdk.app.currentUser.completeWelcome(userId, {
        getAccessToken: auth.getAccessToken,
      })
      leaving.current = true
      window.location.assign(destination)
      void client.invalidateQueries({
        queryKey: privateQueryKeys.currentUser(
          auth.sessionSubject ?? 'unknown-session',
        ),
      })
    },
  })
  useBlocker({
    disabled: !anyDirty && !anyBusy,
    enableBeforeUnload: () => !leaving.current && (anyDirty || anyBusy),
    shouldBlockFn: () =>
      !leaving.current &&
      (anyBusy ||
        !window.confirm(
          'Sair e descartar alterações não salvas? Os dados já salvos serão mantidos.',
        )),
  })
  useEffect(() => {
    heading.current?.focus()
  }, [step])
  const changeStep = (value: number) => {
    setStep(value)
    setVisited((previous) =>
      previous.includes(value) ? previous : [...previous, value],
    )
  }
  const updateDirty = useCallback(
    (index: number, value: boolean) =>
      setDirty((previous) =>
        previous[index] === value ? previous : { ...previous, [index]: value },
      ),
    [],
  )
  const updateBusy = useCallback(
    (index: number, value: boolean) =>
      setBusy((previous) =>
        previous[index] === value ? previous : { ...previous, [index]: value },
      ),
    [],
  )
  const updateReady = useCallback(
    (index: number, value: boolean) =>
      setReady((previous) =>
        previous[index] === value ? previous : { ...previous, [index]: value },
      ),
    [],
  )
  const dirty0 = useCallback(
    (value: boolean) => updateDirty(0, value),
    [updateDirty],
  )
  const dirty1 = useCallback(
    (value: boolean) => updateDirty(1, value),
    [updateDirty],
  )
  const dirty2 = useCallback(
    (value: boolean) => updateDirty(2, value),
    [updateDirty],
  )
  const busy0 = useCallback(
    (value: boolean) => updateBusy(0, value),
    [updateBusy],
  )
  const busy1 = useCallback(
    (value: boolean) => updateBusy(1, value),
    [updateBusy],
  )
  const busy2 = useCallback(
    (value: boolean) => updateBusy(2, value),
    [updateBusy],
  )
  const busy3 = useCallback(
    (value: boolean) => updateBusy(3, value),
    [updateBusy],
  )
  const ready0 = useCallback(
    (value: boolean) => updateReady(0, value),
    [updateReady],
  )
  const ready2 = useCallback(
    (value: boolean) => updateReady(2, value),
    [updateReady],
  )
  const complete = (index: number) => {
    updateDirty(index, false)
    setCompleted((previous) =>
      previous.includes(index) ? previous : [...previous, index],
    )
    setSkipped((previous) => previous.filter((value) => value !== index))
    changeStep(Math.min(index + 1, 3))
  }
  const mayLeave = () =>
    !anyBusy &&
    !finish.isPending &&
    (!anyDirty ||
      window.confirm(
        'Descartar alterações não salvas e encerrar a configuração? Os dados já salvos serão mantidos.',
      ))
  const finishFlow = () => {
    if (mayLeave()) finish.mutate(returnTo)
  }
  const locked = anyBusy || finish.isPending
  const formId = `welcome-form-${step}`
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <PageContainer className="max-w-3xl py-5 sm:py-5">
        <header className="flex items-center justify-between gap-2 border-b border-border pb-4">
          <Brand surface="page" />
          <div className="flex items-center gap-1">
            <ThemeMenu surface="page" />
            <Button
              variant="ghost"
              disabled={locked}
              onClick={() => {
                if (
                  !anyDirty ||
                  window.confirm(
                    'Sair e descartar alterações não salvas? Os dados já salvos serão mantidos.',
                  )
                ) {
                  leaving.current = true
                  void auth.logout()
                }
              }}
            >
              Sair da conta
            </Button>
          </div>
        </header>
      </PageContainer>
      <main>
        <PageContainer className="max-w-3xl space-y-5 pt-0 sm:pt-0">
          <PageHeader
            compact
            title="Boas-vindas ao POMI"
            description="Personalize sua experiência acadêmica. Todas as etapas são opcionais."
          />
          <nav aria-label="Progresso das boas-vindas">
            <p className="mb-2 text-sm font-semibold sm:hidden">
              Etapa {step + 1} de {steps.length} · {steps[step].name}
            </p>
            <ol
              className="grid grid-cols-4 gap-2"
              aria-label="Etapas da configuração"
            >
              {steps.map((item, index) => {
                const status =
                  index === step
                    ? 'Atual'
                    : skipped.includes(index)
                      ? 'Pulada'
                      : completed.includes(index)
                        ? 'Concluída'
                        : 'Pendente'
                return (
                  <li
                    key={item.name}
                    aria-current={index === step ? 'step' : undefined}
                    className={`min-w-0 border-b-2 pb-3 text-sm ${index === step ? 'border-primary font-bold' : 'border-border text-muted-foreground'}`}
                  >
                    <span className="flex items-center gap-1">
                      <span aria-hidden="true">
                        {status === 'Concluída' ? (
                          <Check className="size-4" />
                        ) : status === 'Pulada' ? (
                          <Minus className="size-4" />
                        ) : (
                          index + 1
                        )}
                      </span>
                      <span className="hidden sm:inline">{item.name}</span>
                      <span className="sr-only sm:hidden">{item.name}</span>
                    </span>
                    <span className="mt-1 block text-xs">{status}</span>
                  </li>
                )
              })}
            </ol>
          </nav>
          <Section
            variant="bordered"
            className="space-y-5 p-4 sm:p-6"
            aria-labelledby="welcome-step-title"
          >
            <header className="space-y-2">
              <SectionTitle
                ref={heading}
                tabIndex={-1}
                id="welcome-step-title"
                className="outline-none"
              >
                {steps[step].name}
              </SectionTitle>
              <p className="text-sm text-muted-foreground">
                {steps[step].benefit}
              </p>
            </header>
            <div hidden={step !== 0}>
              <AcademicWelcomeStep
                userId={userId}
                formId="welcome-form-0"
                onContinue={() => complete(0)}
                onDirtyChange={dirty0}
                onSavingChange={busy0}
                onReadyChange={ready0}
              />
            </div>
            {visited.includes(1) && (
              <div hidden={step !== 1}>
                <HistoryImportPanel
                  showIntroduction={false}
                  userId={userId}
                  onDirtyChange={dirty1}
                  onSavingChange={busy1}
                />
              </div>
            )}
            {visited.includes(2) && (
              <div hidden={step !== 2}>
                <ProfileWelcomeStep
                  userId={userId}
                  formId="welcome-form-2"
                  onContinue={() => complete(2)}
                  onDirtyChange={dirty2}
                  onSavingChange={busy2}
                  onReadyChange={ready2}
                />
              </div>
            )}
            {visited.includes(3) && (
              <div hidden={step !== 3} className="space-y-5">
                <WelcomeSemesterPlanning
                  onBeforeCreate={mayLeave}
                  onSavingChange={busy3}
                  onCreated={async (id) => {
                    await finish.mutateAsync(`/planejamentos-de-semestre/${id}`)
                  }}
                />
              </div>
            )}
            {finish.isError && (
              <InlineMessage variant="error">
                Não foi possível concluir as boas-vindas. Seus dados salvos
                foram mantidos; tente novamente.
              </InlineMessage>
            )}
            <footer className="space-y-2 border-t border-border pt-3">
              {step < 3 ? (
                <>
                  {dirty[step] && (
                    <p className="text-xs text-muted-foreground">
                      Você tem alterações não salvas. Ao voltar ou pular, elas
                      ficam disponíveis nesta sessão até você encerrar as
                      boas-vindas.
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {step > 0 && (
                        <Button
                          variant="outline"
                          disabled={locked}
                          onClick={() => changeStep(step - 1)}
                        >
                          Voltar
                        </Button>
                      )}
                      <Button
                        className="min-h-11 h-auto max-w-full whitespace-normal px-2 text-xs font-medium text-muted-foreground"
                        variant="ghost"
                        disabled={locked}
                        onClick={finishFlow}
                      >
                        Configurar depois e acessar o POMI
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="ghost"
                        disabled={locked}
                        onClick={() => {
                          setSkipped((previous) =>
                            previous.includes(step)
                              ? previous
                              : [...previous, step],
                          )
                          setCompleted((previous) =>
                            previous.filter((index) => index !== step),
                          )
                          changeStep(step + 1)
                        }}
                      >
                        Pular etapa
                      </Button>
                      <Button
                        type="submit"
                        form={formId}
                        disabled={
                          locked || !ready[step] || (step === 1 && dirty[1])
                        }
                        onClick={() => {
                          if (!document.getElementById(formId)) complete(step)
                        }}
                      >
                        {locked
                          ? 'Aguarde…'
                          : dirty[step]
                            ? 'Salvar e continuar'
                            : 'Continuar'}
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-wrap justify-between gap-2">
                  <Button
                    variant="outline"
                    disabled={locked}
                    onClick={() => changeStep(2)}
                  >
                    Voltar
                  </Button>
                  <Button
                    variant="outline"
                    disabled={locked}
                    onClick={finishFlow}
                  >
                    {finish.isPending
                      ? 'Concluindo…'
                      : returnTo !== '/'
                        ? 'Continuar para onde você estava'
                        : 'Explorar o POMI'}
                  </Button>
                </div>
              )}
            </footer>
          </Section>
        </PageContainer>
      </main>
    </div>
  )
}
