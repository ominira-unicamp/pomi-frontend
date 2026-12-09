import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/disciplinas/$courseCode/')({
  ssr: true,
  component: () => null,
})
