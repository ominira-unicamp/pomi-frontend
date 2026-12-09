import type { SemesterPlanningExportData } from '../semesterPlanningExport'
import type { ClassMeeting } from '@pomi/planner-domain/semester'

const courses = [
  ['CE304', 2],
  ['F359', 4],
  ['MC558', 4],
  ['MC921', 6],
  ['MC750', 4],
  ['CE738', 4],
  ['MC832', 4],
  ['MC732', 4],
  ['MC833', 2],
] as const
const days: Array<
  [ClassMeeting['dayOfWeek'], Array<[string, string, string]>]
> = [
  [
    'MONDAY',
    [
      ['CE304', '08:00', '10:00'],
      ['F359', '14:00', '16:00'],
      ['MC558', '19:00', '21:00'],
    ],
  ],
  [
    'TUESDAY',
    [
      ['MC921', '08:00', '10:00'],
      ['MC750', '14:00', '16:00'],
      ['CE738', '14:00', '16:00'],
      ['MC832', '19:00', '21:00'],
      ['MC732', '21:00', '23:00'],
    ],
  ],
  [
    'WEDNESDAY',
    [
      ['MC833', '08:00', '10:00'],
      ['MC558', '21:00', '23:00'],
    ],
  ],
  [
    'THURSDAY',
    [
      ['MC921', '08:00', '10:00'],
      ['MC921', '10:00', '12:00'],
      ['MC750', '14:00', '16:00'],
      ['CE738', '14:00', '16:00'],
      ['MC732', '19:00', '21:00'],
      ['MC832', '21:00', '23:00'],
    ],
  ],
]
export const semesterExportReferenceFixture: SemesterPlanningExportData = {
  name: 'Fixture pública de planejamento',
  period: {
    id: 1,
    year: 2027,
    yearPeriod: 'FIRST_SEMESTER',
    startDate: '2027-03-01',
  },
  courses: courses.map(([code, credits], index) => ({
    id: index + 1,
    code,
    name: `Disciplina de demonstração ${code}`,
    credits,
  })),
  classes: courses.map(([code], index) => ({
    id: index + 1,
    courseId: index + 1,
    courseCode: code,
    code: code === 'CE738' ? 'D' : 'A',
    professors: [{ id: index + 1, name: 'Docente de demonstração' }],
    reservationPrograms: [],
  })),
  meetings: days.flatMap(([dayOfWeek, meetings], dayIndex) =>
    meetings.map(([code, start, end], index) => ({
      id: dayIndex * 100 + index + 1,
      classId: courses.findIndex(([courseCode]) => code === courseCode) + 1,
      dayOfWeek,
      start,
      end,
      roomCode: 'PB01',
    })),
  ),
}
