import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute(
  '/grupos/$groupId_/gerenciar/acessos_/atribuicoes/$membershipId',
)({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/grupos/$groupId/gerenciar/pessoas/$membershipId',
      params,
      replace: true,
    })
  },
})
