import { createFileRoute } from '@tanstack/react-router'
import { publicHead } from '@/app/ssr/seo'

import { AboutPage } from '@/features/about'

export const Route = createFileRoute('/sobre')({
  ssr: true,
  head: () =>
    publicHead(
      'Sobre o POMI',
      'Conheça o POMI, suas funcionalidades e o projeto Ominira.',
      '/sobre',
    ),
  component: AboutPage,
})
