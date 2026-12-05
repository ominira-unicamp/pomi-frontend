import { useState } from 'react'
import { scheduleDays } from '@pomi/planner-domain/semester'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/outfit'
import '../src/styles.css'
import { ThemeProvider, useTheme } from '../src/components/ThemeProvider'
import { SemesterPlanningExportDialog } from '../src/features/semester-planner/components/SemesterPlanningExportDialog'
import { semesterExportReferenceFixture } from '../src/features/semester-planner/model/fixtures/semesterExportFixture'
import type { SemesterPlanningExportData } from '../src/features/semester-planner/model/semesterPlanningExport'

const scenario = new URLSearchParams(window.location.search).get('scenario')
const reference = semesterExportReferenceFixture
const previewData: SemesterPlanningExportData =
  scenario === 'single'
    ? {
        ...reference,
        classes: reference.classes.slice(0, 1),
        courses: reference.courses.slice(0, 1),
        meetings: reference.meetings.slice(0, 1),
      }
    : scenario === 'empty'
      ? { ...reference, classes: [], courses: [], meetings: [] }
      : scenario === 'dense'
        ? {
            ...reference,
            classes: reference.classes.slice(0, 3),
            courses: reference.courses.slice(0, 3),
            meetings: scheduleDays.flatMap(([dayOfWeek], dayIndex) =>
              reference.classes.slice(0, 3).map((item, index) => ({
                ...reference.meetings[0],
                id: dayIndex * 100 + index,
                classId: item.id,
                dayOfWeek,
                start: '08:05',
                end: ['08:15', '08:20', '08:35'][index],
              })),
            ),
          }
        : reference

function Preview() {
  const [open, setOpen] = useState(true)
  const { resolvedTheme } = useTheme()
  return (
    <main className="p-6">
      <h1>Fixture pública de exportação PNG</h1>
      <button onClick={() => setOpen(true)}>Abrir exportação</button>
      {open && (
        <SemesterPlanningExportDialog
          data={previewData}
          initialTheme={resolvedTheme}
          onClose={() => setOpen(false)}
        />
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <Preview />
  </ThemeProvider>,
)
