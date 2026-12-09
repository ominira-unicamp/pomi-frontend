import { createFileRoute } from '@tanstack/react-router'
import { publicHead } from '@/app/ssr/seo'

import { PrivacyPolicyPage } from '@/features/privacy'

export const Route = createFileRoute('/privacidade')({
  ssr: true,
  head: () =>
    publicHead(
      'Política de privacidade',
      'Saiba como o POMI utiliza e protege seus dados.',
      '/privacidade',
    ),
  component: PrivacyPolicyPage,
})
