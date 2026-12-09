import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { IntegralizationDetails } from './IntegralizationDetails'

it('does not construct collapsed content and releases it when closed', () => {
  const renderContent = vi.fn(() => <p>Detailed requirements</p>)
  render(
    <IntegralizationDetails summary={<summary>Requirements</summary>}>
      {renderContent}
    </IntegralizationDetails>,
  )
  expect(renderContent).not.toHaveBeenCalled()
  const details = screen.getByText('Requirements').closest('details')!
  details.open = true
  fireEvent(details, new Event('toggle'))
  expect(screen.getByText('Detailed requirements')).toBeTruthy()
  details.open = false
  fireEvent(details, new Event('toggle'))
  expect(screen.queryByText('Detailed requirements')).toBeNull()
  const calls = renderContent.mock.calls.length
  fireEvent(details, new Event('toggle'))
  expect(renderContent).toHaveBeenCalledTimes(calls)
})
