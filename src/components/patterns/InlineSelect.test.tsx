import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { InlineSelect } from './InlineSelect'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'

const options = [
  { value: 'a', label: 'Primeira' },
  { value: 'b', label: 'Segunda' },
]

describe('InlineSelect', () => {
  it.each(['dialog', 'sheet'] as const)(
    'shows choices immediately inside the %s',
    (surface) => {
      const onOpenChange = vi.fn()
      const onChange = vi.fn()
      const selector = (
        <InlineSelect
          label="Opção"
          value="a"
          options={options}
          onChange={onChange}
        />
      )
      render(
        surface === 'dialog' ? (
          <Dialog open onOpenChange={onOpenChange}>
            <DialogContent>
              <DialogTitle>Teste</DialogTitle>
              {selector}
            </DialogContent>
          </Dialog>
        ) : (
          <Sheet open onOpenChange={onOpenChange}>
            <SheetContent side="bottom">
              <SheetTitle>Teste</SheetTitle>
              {selector}
            </SheetContent>
          </Sheet>
        ),
      )
      const radio = screen.getByRole('radio', { name: 'Segunda' })
      expect(radio.closest('[role="dialog"]')).toBeTruthy()
      fireEvent.click(radio)
      expect(onChange).toHaveBeenCalledWith('b')
      expect(onOpenChange).not.toHaveBeenCalled()
    },
  )
})
