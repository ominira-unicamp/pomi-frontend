import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import { ResponsiveColumns } from './ResponsiveColumns'

it('includes both columns in server HTML without requiring DOM portals', () => {
  const html = renderToString(
    <ResponsiveColumns
      items={[
        { id: 'main', column: 'main', content: <p>Conteúdo principal</p> },
        {
          id: 'secondary',
          column: 'secondary',
          content: <p>Conteúdo secundário</p>,
        },
      ]}
    />,
  )
  expect(html).toContain('Conteúdo principal')
  expect(html).toContain('Conteúdo secundário')
})
