import { useEffect, useState } from 'react'

export function useHomeClock(initialTime?: string) {
  const [now, setNow] = useState(() => new Date(initialTime ?? Date.now()))
  useEffect(() => {
    const update = () => setNow(new Date())
    const timer = window.setInterval(update, 30_000)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('focus', update)
    }
  }, [])
  return now
}
