import { describe, expect, it } from 'vitest'
import { cropRegion } from './imageCrop'

describe('avatar crop geometry', () => {
  it('centers portrait and landscape images', () => {
    expect(cropRegion(800, 400, 1, 0, 0)).toEqual({
      size: 400,
      left: 200,
      top: 0,
    })
    expect(cropRegion(400, 800, 1, 0, 0)).toEqual({
      size: 400,
      left: 0,
      top: 200,
    })
  })
  it('keeps the crop within the image at maximum zoom and position', () => {
    expect(cropRegion(900, 600, 3, 100, -100)).toEqual({
      size: 200,
      left: 700,
      top: 0,
    })
  })
})
