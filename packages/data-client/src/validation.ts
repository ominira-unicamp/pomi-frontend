function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function list(value: unknown, validate: (item: unknown) => boolean) {
  return Array.isArray(value) && value.every(validate)
}

function entity(value: unknown) {
  return (
    record(value) &&
    (typeof value.id === 'string' || typeof value.id === 'number')
  )
}

function course(value: unknown) {
  return (
    entity(value) &&
    record(value) &&
    typeof value.code === 'string' &&
    typeof value.name === 'string' &&
    typeof value.credits === 'number' &&
    (value.unitId === null || typeof value.unitId === 'number') &&
    list(
      value.containedIn,
      (item) =>
        record(item) &&
        list(
          item.all,
          (member) =>
            record(member) &&
            typeof member.courseId === 'number' &&
            typeof member.prerequisiteOnly === 'boolean',
        ),
    )
  )
}

function blocks(value: unknown): boolean {
  return (
    record(value) &&
    list(value.mandatory, (item) => record(item) && record(item.selector)) &&
    list(
      value.electives,
      (item) =>
        record(item) &&
        typeof item.requiredCredits === 'number' &&
        list(item.eligibleCourses, record),
    )
  )
}

function program(value: unknown) {
  return (
    entity(value) &&
    record(value) &&
    record(value.catalog) &&
    record(value.program) &&
    blocks(value.baseBlocks) &&
    list(value.variants, (item) => record(item) && blocks(item.blocks)) &&
    list(value.languages, (item) => record(item) && blocks(item.blocks))
  )
}

function finiteNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value)
}

function nullableNumber(value: unknown) {
  return value == null || finiteNumber(value)
}

function nullableString(value: unknown) {
  return value == null || typeof value === 'string'
}

function nullableChoice(value: unknown, choices: ReadonlyArray<string>) {
  return value == null || (typeof value === 'string' && choices.includes(value))
}

function remoteRequirement(value: unknown): boolean {
  if (!record(value) || !finiteNumber(value.id)) return false
  if (value.type === 'any') return true
  if (value.type === 'prefix')
    return record(value.prefix) && typeof value.prefix.value === 'string'
  return (
    value.type === 'specific' &&
    record(value.specific) &&
    finiteNumber(value.specific.courseId) &&
    typeof value.specific.courseCode === 'string' &&
    typeof value.specific.courseName === 'string' &&
    (value.specific.catalogCourseId === null ||
      finiteNumber(value.specific.catalogCourseId))
  )
}

function remoteBlocks(value: unknown): boolean {
  return (
    record(value) &&
    list(value.mandatory, remoteRequirement) &&
    list(
      value.electives,
      (item) =>
        record(item) &&
        finiteNumber(item.credits) &&
        list(item.courses, remoteRequirement),
    )
  )
}

function remoteVariant(value: unknown): boolean {
  return (
    record(value) &&
    finiteNumber(value.id) &&
    typeof value.code === 'string' &&
    typeof value.name === 'string' &&
    (value.curriculumSuggestionId === null ||
      finiteNumber(value.curriculumSuggestionId)) &&
    [
      'integralizationCredits',
      'integralizationSupervisedHours',
      'integralizationExtensionHours',
      'integralizationSemesters',
      'integralizationMaximumSemesters',
    ].every((field) => nullableNumber(value[field])) &&
    nullableString(value.professionalDescription) &&
    nullableString(value.recognitionDescription) &&
    remoteBlocks(value.blocks) &&
    ((value.type === 'PROGRAM' &&
      record(value.program) &&
      finiteNumber(value.program.programId)) ||
      (value.type === 'SPECIALIZATION' &&
        record(value.specialization) &&
        finiteNumber(value.specialization.specializationId)))
  )
}

function remoteProgram(value: unknown): boolean {
  return (
    record(value) &&
    ['id', 'catalogId', 'catalogYear', 'programId', 'programCode'].every(
      (field) => finiteNumber(value[field]),
    ) &&
    typeof value.title === 'string' &&
    typeof value.programName === 'string' &&
    nullableChoice(value.shift, ['DAYTIME', 'NIGHT']) &&
    nullableChoice(value.creditLimitType, ['FIXED', 'CR_FORMULA', 'NONE']) &&
    [
      'creditLimitFixedCredits',
      'creditLimitBeforeThresholdCredits',
      'creditLimitThresholdCredits',
      'creditLimitCrBase',
      'creditLimitCrMultiplier',
    ].every((field) => nullableNumber(value[field])) &&
    nullableString(value.professionalPracticeDescription) &&
    remoteBlocks(value.base) &&
    list(value.variants, remoteVariant) &&
    list(
      value.languages,
      (item) =>
        record(item) &&
        finiteNumber(item.languageId) &&
        typeof item.name === 'string' &&
        remoteBlocks(item.blocks),
    )
  )
}

export function isCompatiblePublicStaticData(
  key: string,
  value: unknown,
): boolean {
  if (key.startsWith('["public","resource-v2",')) {
    try {
      const parts: unknown = JSON.parse(key)
      if (!Array.isArray(parts)) return false
      const name: unknown = parts[3]
      if (name === 'catalog-course-evaluation')
        return value === null || typeof value === 'string'
      if (name === 'courses' || name === 'courses-in-catalog')
        return list(value, course)
      if (name === 'course-search')
        return (
          record(value) &&
          list(value.data, course) &&
          typeof value.total === 'number' &&
          record(value.links)
        )
      if (name === 'study-periods')
        return isCompatiblePublicStaticData(
          'semester-planner:study-periods',
          value,
        )
      if (name === 'classes')
        return isCompatiblePublicStaticData(
          'semester-planner:classes:v3',
          value,
        )
      if (name === 'class-schedules')
        return isCompatiblePublicStaticData(
          'semester-planner:meetings:v3',
          value,
        )
      if (name === 'professor-summaries')
        return isCompatiblePublicStaticData(
          'semester-planner:professor-evaluation-summaries',
          value,
        )
      if (name === 'catalogs')
        return list(
          value,
          (item) =>
            entity(item) && record(item) && typeof item.year === 'number',
        )
      if (name === 'units')
        return list(
          value,
          (item) =>
            entity(item) && record(item) && typeof item.code === 'string',
        )
      if (name === 'catalog-program') return remoteProgram(value)
      if (name === 'catalog-programs') return list(value, remoteProgram)
      if (name === 'catalog-courses')
        return list(
          value,
          (item) =>
            entity(item) &&
            record(item) &&
            typeof item.courseId === 'number' &&
            typeof item.code === 'string' &&
            record(item.prerequisites) &&
            Array.isArray(item.prerequisites.any),
        )
      if (name === 'suggestions' || name === 'tag-related-courses')
        return list(value, entity)
    } catch {
      return false
    }
  }
  if (key === 'curriculum-planner:static-data')
    return (
      record(value) &&
      list(value.courses, course) &&
      list(value.catalogPrograms, program)
    )
  if (key === 'semester-planner:study-periods')
    return list(
      value,
      (item) =>
        entity(item) &&
        record(item) &&
        typeof item.year === 'number' &&
        typeof item.yearPeriod === 'string',
    )
  if (key === 'semester-planner:courses') return list(value, course)
  if (key.startsWith('semester-planner:classes:'))
    return list(
      value,
      (item) =>
        entity(item) &&
        record(item) &&
        typeof item.code === 'string' &&
        typeof item.courseId === 'number' &&
        typeof item.courseCode === 'string' &&
        typeof item.isActive === 'boolean' &&
        list(
          item.professors,
          (professor) =>
            entity(professor) &&
            record(professor) &&
            typeof professor.name === 'string',
        ),
    )
  if (key.startsWith('semester-planner:meetings:'))
    return list(
      value,
      (item) =>
        entity(item) &&
        record(item) &&
        typeof item.classId === 'number' &&
        typeof item.courseId === 'number' &&
        typeof item.dayOfWeek === 'string' &&
        typeof item.start === 'string' &&
        typeof item.end === 'string' &&
        typeof item.roomCode === 'string',
    )
  if (key === 'semester-planner:professor-evaluation-summaries')
    return list(
      value,
      (item) =>
        record(item) &&
        entity(item.professor) &&
        record(item.professor) &&
        typeof item.professor.name === 'string' &&
        [
          'responseCount',
          'wouldTakeAgain',
          'fairness',
          'clarity',
          'difficulty',
        ].every((field) => typeof item[field] === 'number'),
    )
  return true
}
