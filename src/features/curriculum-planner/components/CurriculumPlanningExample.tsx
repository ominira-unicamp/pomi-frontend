import { CompactVisual } from './CourseCard'

export function CurriculumPlanningExample() {
  return (
    <div
      className="grid h-40 grid-cols-3 gap-2"
      aria-label="Exemplo ilustrativo de distribuição de disciplinas"
    >
      {[
        ['MC102', 'MA111'],
        ['MC202', 'MA211'],
        ['MC322', 'MA311'],
      ].map((codes, index) => (
        <div key={index} className="space-y-3 border-t border-border/35 pt-2">
          <p className="text-center text-xs font-bold">{index + 1}º semestre</p>
          <div className="flex flex-col items-center gap-2">
            {codes.map((code) => (
              <CompactVisual key={code} code={code} planned />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
