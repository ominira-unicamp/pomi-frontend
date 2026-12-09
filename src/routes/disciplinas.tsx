import { Outlet, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/disciplinas')({
  ssr: true,
  component: Outlet,
})
