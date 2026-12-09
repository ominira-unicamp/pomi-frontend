import { Outlet, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/cursos')({
  ssr: true,
  component: Outlet,
})
