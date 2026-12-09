import { PlanningSchedulePreview } from './PlanningSchedulePreview'

export function SemesterPlanningExample() {
  return (
    <PlanningSchedulePreview
      className="h-40 sm:h-40"
      item={{
        days: 3,
        plan: {
          name: 'exemplo ilustrativo',
          classes: [
            { id: 1, courseCode: 'MC102', code: 'A' },
            { id: 2, courseCode: 'MA111', code: 'A' },
          ],
        },
        meetings: [
          {
            id: 1,
            classId: 1,
            dayOfWeek: 'MONDAY',
            start: '08:00',
            end: '10:00',
            roomCode: '',
          },
          {
            id: 2,
            classId: 2,
            dayOfWeek: 'TUESDAY',
            start: '10:00',
            end: '12:00',
            roomCode: '',
          },
          {
            id: 3,
            classId: 1,
            dayOfWeek: 'WEDNESDAY',
            start: '08:00',
            end: '10:00',
            roomCode: '',
          },
        ],
      }}
    />
  )
}
