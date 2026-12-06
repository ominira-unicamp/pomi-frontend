import { useState } from 'react'
import type { CoverageProof } from '@pomi/planner-domain/academic-coverage'

function historyCourseCodes(proof: CoverageProof): Array<string> {
  const codes = new Map<number, string>()
  const visited = new Set<CoverageProof>()
  const pending = [proof]
  while (pending.length) {
    const current = pending.pop()!
    if (visited.has(current)) continue
    visited.add(current)
    if (current.type === 'history')
      codes.set(current.courseId, current.courseCode)
    else pending.push(...[...current.members].reverse())
  }
  return [...codes.values()]
}

export function CourseCoverageExplanation({
  proof,
  summaryPrefix,
}: {
  proof: CoverageProof
  summaryPrefix?: string
}) {
  const [expanded, setExpanded] = useState(false)
  if (proof.type === 'history')
    return <span className="break-words">{proof.courseCode}</span>
  const hasLongPath = proof.members.some(
    (member) => member.type === 'containment',
  )
  const historyCodes = historyCourseCodes(proof).join(' + ')
  const summaryText = summaryPrefix
    ? `${summaryPrefix} ${historyCodes}`
    : `${proof.courseCode} está contida em ${historyCodes}`
  const fullSummary = `${summaryText}${
    proof.prerequisiteOnly ? ' · somente para pré-requisito' : ''
  }`
  if (!hasLongPath) return <span className="break-words">{fullSummary}</span>
  return (
    <details
      className="inline min-w-0 break-words align-baseline"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold">
        {summaryText}
        {proof.prerequisiteOnly ? ' · somente para pré-requisito' : ''}
      </summary>
      {expanded && (
        <>
          <p className="mt-1">
            {proof.courseCode} está contida em{' '}
            {proof.members.map((member) => member.courseCode).join(' + ')}
          </p>
          {proof.members.length > 1 && (
            <p className="mt-1 block">
              Todos os membros deste conjunto são necessários (E).
            </p>
          )}
          <ul className="mt-1 block space-y-1 border-l border-border pl-2">
            {proof.members.map((member) => (
              <li key={member.courseId}>
                <CourseCoverageExplanation proof={member} />
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  )
}
