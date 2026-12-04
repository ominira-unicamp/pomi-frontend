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
    'keeps selection inside the %s and closes the list on Escape',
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
      const trigger = screen.getByRole('button', { name: 'Opção' })
      fireEvent.click(trigger)
      const radio = screen.getByRole('radio', { name: 'Segunda' })
      expect(radio.closest('[role="dialog"]')).toBeTruthy()
      fireEvent.click(radio)
      expect(onChange).toHaveBeenCalledWith('b')
      expect(screen.queryByRole('radio', { name: 'Segunda' })).toBeNull()
      fireEvent.click(trigger)
      trigger.focus()
      fireEvent.keyDown(trigger, { key: 'Escape' })
      expect(screen.queryByRole('radio', { name: 'Segunda' })).toBeNull()
      expect(onOpenChange).not.toHaveBeenCalled()
    },
  )
})
