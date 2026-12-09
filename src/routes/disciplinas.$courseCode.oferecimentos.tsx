import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/disciplinas/$courseCode/oferecimentos')({
  ssr: true,
  component: () => null,
})
