import type { ComponentProps } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function CourseInformationSection({
  className,
  ...props
}: ComponentProps<typeof Card>) {
  return (
    <Card
      className={cn(
        'max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none',
        className,
      )}
      {...props}
    />
  )
}

export function CourseInformationSectionHeader({
  className,
  ...props
}: ComponentProps<typeof CardHeader>) {
  return (
    <CardHeader
      className={cn('max-sm:px-0 max-sm:pt-0 max-sm:pb-3', className)}
      {...props}
    />
  )
}

export function CourseInformationSectionContent({
  className,
  ...props
}: ComponentProps<typeof CardContent>) {
  return (
    <CardContent
      className={cn('max-sm:px-0 max-sm:pb-0', className)}
      {...props}
    />
  )
}
