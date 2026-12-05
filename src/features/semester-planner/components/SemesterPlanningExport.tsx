import { scheduleMinutes } from '@pomi/planner-domain/semester'
import { formatPlanningDuration } from '../model/semesterPlannerView'
import {
  buildSemesterPlanningExport,
  defaultExportOptions,
  exportAspectRatios,
  exportBlockDetailsHeight,
  exportTime,
  maximumInlineRoomLength,
} from '../model/semesterPlanningExport'
import type { RefObject } from 'react'
import type { ResolvedTheme } from '@/components/ThemeProvider'
import type {
  ExportOptions,
  SemesterPlanningExportData,
} from '../model/semesterPlanningExport'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'
import './semesterPlanningExport.css'

export function SemesterPlanningExport({
  data,
  theme,
  captureRef,
  options = defaultExportOptions,
}: {
  data: SemesterPlanningExportData
  theme: ResolvedTheme
  captureRef: RefObject<HTMLDivElement | null>
  options?: ExportOptions
}) {
  const model = buildSemesterPlanningExport(data, options)
  const width =
    options.model === 'agenda'
      ? 480
      : Math.max(model.width, options.aspect === '16:9' ? 1600 : 1200)
  const targetHeight =
    options.aspect === 'auto'
      ? undefined
      : Math.ceil(width / exportAspectRatios[options.aspect])
  const groups = new Map<string, typeof model.conflicts>()
  for (const conflict of model.conflicts) {
    const key = [conflict.first.classId, conflict.second.classId]
      .sort((a, b) => a - b)
      .join('-')
    groups.set(key, [...(groups.get(key) ?? []), conflict])
  }
  return (
    <div className="semester-export-stage" aria-hidden="true">
      <div
        ref={captureRef}
        style={{ width, minHeight: targetHeight }}
        data-target-height={targetHeight}
        className={`semester-export ${width < 1000 ? 'semester-export-narrow' : width >= 1600 ? 'semester-export-wide' : ''} ${theme === 'dark' ? 'dark' : 'semester-export-light'}`}
      >
        <header className="semester-export-header">
          <div className="semester-export-brand">
            <img src="/pomi-logo.svg" alt="POMI" />
            <div>
              <strong>POMI</strong>
              <p>Planejamento de semestre</p>
            </div>
          </div>
          <div className="semester-export-heading">
            <h1>{studyPeriodLabel(data.period)}</h1>
            {options.includeName && <p>{data.name}</p>}
          </div>
        </header>
        {options.summary && (
          <p className="semester-export-summary">
            {model.summary.disciplines}{' '}
            {model.summary.disciplines === 1 ? 'disciplina' : 'disciplinas'} ·{' '}
            {model.summary.credits} créditos ·{' '}
            {formatPlanningDuration(model.summary.weeklyMinutes)} semanais ·{' '}
            {model.summary.conflicts}{' '}
            {model.summary.conflicts === 1 ? 'conflito' : 'conflitos'}
          </p>
        )}
        {!model.blocks.length ? (
          <p className="semester-export-empty">
            {model.entries.length
              ? 'Nenhum horário cadastrado para as turmas selecionadas.'
              : 'Nenhuma turma selecionada neste planejamento.'}
          </p>
        ) : options.model === 'agenda' ? (
          <div className="semester-export-agenda">
            {model.days.map(([day, label]) => (
              <section key={day}>
                <h2>{label}</h2>
                {model.blocks
                  .filter((block) => block.dayOfWeek === day)
                  .map((block) => (
                    <div
                      key={block.id}
                      className={`semester-export-agenda-entry semester-export-color-${block.classItem.colorIndex} ${block.hasConflict ? 'semester-export-conflict' : ''}`}
                    >
                      <strong>
                        {block.start}–{block.end} · {block.classItem.courseCode}{' '}
                        · {block.classItem.code}
                      </strong>
                      {options.rooms && block.roomCode && (
                        <span>{block.roomCode}</span>
                      )}
                      {options.professors && (
                        <span>
                          {block.classItem.professors
                            .map((p) => p.name)
                            .join(', ')}
                        </span>
                      )}
                      {block.hasConflict && (
                        <strong>⚠ Conflito · aulas simultâneas</strong>
                      )}
                    </div>
                  ))}
              </section>
            ))}
          </div>
        ) : (
          <div className="semester-export-grid">
            <div
              className="semester-export-days"
              style={{
                gridTemplateColumns: `64px repeat(${model.days.length}, 1fr)`,
              }}
            >
              <div />
              {model.days.map(([day, label]) => (
                <strong key={day}>{label}</strong>
              ))}
            </div>
            <div
              className="semester-export-hours"
              style={{ height: model.height }}
            >
              {model.ticks.map((tick) => (
                <div
                  key={tick.label}
                  className="semester-export-hour"
                  style={{ top: tick.top }}
                >
                  <span>{tick.label}</span>
                </div>
              ))}
              <div
                className="semester-export-columns"
                style={{
                  gridTemplateColumns: `repeat(${model.days.length}, 1fr)`,
                }}
              >
                {model.days.map(([day]) => (
                  <div key={day} />
                ))}
              </div>
              <div className="semester-export-blocks">
                {model.blocks.map((block) => (
                  <div
                    key={block.id}
                    className={`semester-export-block semester-export-color-${block.classItem.colorIndex} ${block.lanes > 1 ? 'semester-export-block-compact' : ''} ${block.hasConflict ? 'semester-export-conflict' : ''} ${block.height < exportBlockDetailsHeight ? 'semester-export-block-short' : ''}`}
                    style={{
                      top: block.top + 2,
                      height: Math.max(1, block.height - 4),
                      left: `calc(${((block.dayIndex + block.lane / block.lanes) * 100) / model.days.length}% + 3px)`,
                      width: `calc(${100 / model.days.length / block.lanes}% - 6px)`,
                    }}
                  >
                    <strong className="semester-export-block-heading">
                      {block.hasConflict && (
                        <span aria-label="Conflito">⚠</span>
                      )}
                      {block.classItem.courseCode}
                      <span className="semester-export-block-detail">
                        · {block.classItem.code}
                      </span>
                    </strong>
                    {options.rooms &&
                      block.roomCode &&
                      block.roomCode.length <= maximumInlineRoomLength &&
                      block.height >= exportBlockDetailsHeight && (
                        <span>{block.roomCode}</span>
                      )}
                    {options.times &&
                      block.height >= exportBlockDetailsHeight && (
                        <span className="semester-export-block-time">
                          {block.start}–{block.end}
                        </span>
                      )}
                  </div>
                ))}
              </div>
              {model.gaps.map((gap) => (
                <div
                  key={gap.start}
                  className="semester-export-gap"
                  style={{ top: gap.top }}
                >
                  {exportTime(gap.start)}–{exportTime(gap.end)} · intervalo
                  livre
                </div>
              ))}
            </div>
          </div>
        )}
        {model.summary.conflicts > 0 && (
          <section className="semester-export-conflicts">
            <h2>
              ⚠ {model.summary.conflicts}{' '}
              {model.summary.conflicts === 1 ? 'conflito' : 'conflitos'} de
              horário
            </h2>
            {options.conflictDetails &&
              [...groups].map(([key, conflicts]) => (
                <div key={key}>
                  <strong>
                    {[conflicts[0].first.classId, conflicts[0].second.classId]
                      .map((id) => {
                        const item = model.entries.find(
                          (entry) => entry.id === id,
                        )!
                        return `${item.courseCode} · ${item.code}`
                      })
                      .join(' × ')}
                  </strong>
                  {conflicts.map(({ first, second }) => (
                    <p key={`${first.id}-${second.id}`}>
                      {model.days.find(([day]) => day === first.dayOfWeek)?.[1]}{' '}
                      ·{' '}
                      {exportTime(
                        Math.max(
                          scheduleMinutes(first.start),
                          scheduleMinutes(second.start),
                        ),
                      )}
                      –
                      {exportTime(
                        Math.min(
                          scheduleMinutes(first.end),
                          scheduleMinutes(second.end),
                        ),
                      )}
                      {(first.start !== second.start ||
                        first.end !== second.end) && (
                        <small className="semester-export-conflict-times">
                          Aulas:{' '}
                          {
                            model.entries.find(
                              (item) => item.id === first.classId,
                            )?.courseCode
                          }{' '}
                          ·{' '}
                          {
                            model.entries.find(
                              (item) => item.id === first.classId,
                            )?.code
                          }{' '}
                          {first.start}–{first.end} /{' '}
                          {
                            model.entries.find(
                              (item) => item.id === second.classId,
                            )?.courseCode
                          }{' '}
                          ·{' '}
                          {
                            model.entries.find(
                              (item) => item.id === second.classId,
                            )?.code
                          }{' '}
                          {second.start}–{second.end}
                        </small>
                      )}
                    </p>
                  ))}
                </div>
              ))}
          </section>
        )}
        {options.legend && model.entries.length > 0 && (
          <section className="semester-export-legend">
            <h2>Disciplinas planejadas</h2>
            {[...model.entries]
              .sort(
                (a, b) =>
                  a.courseCode.localeCompare(b.courseCode) ||
                  a.code.localeCompare(b.code),
              )
              .map((item) => (
                <div key={item.id}>
                  <strong>
                    <span
                      className={`semester-export-swatch semester-export-color-${item.colorIndex}`}
                    />
                    {item.courseCode}
                    <small>Turma {item.code}</small>
                  </strong>
                  <span className="semester-export-course-details">
                    {item.name}
                    {options.professors && item.professors.length > 0 && (
                      <small className="semester-export-detail">
                        {item.professors.length === 1
                          ? 'Professor'
                          : 'Professores'}
                        : {item.professors.map((p) => p.name).join(', ')}
                      </small>
                    )}
                    {(options.legendTimes ? item.meetings : []).map(
                      (meeting) => (
                        <small
                          className="semester-export-meeting"
                          key={meeting.id}
                        >
                          {
                            model.days.find(
                              ([day]) => day === meeting.dayOfWeek,
                            )?.[1]
                          }{' '}
                          · {meeting.start}–{meeting.end}
                          {options.rooms && meeting.roomCode
                            ? ` · ${meeting.roomCode}`
                            : ''}
                        </small>
                      ),
                    )}
                    {!item.meetings.length && (
                      <small>Horário não informado</small>
                    )}
                  </span>
                  <span className="semester-export-credits">
                    {item.credits === undefined
                      ? 'Créditos não informados'
                      : `${item.credits} créditos`}
                  </span>
                </div>
              ))}
          </section>
        )}
        {!options.legend &&
          model.entries.some((item) => !item.meetings.length) && (
            <section>
              <h2>Horário não informado</h2>
              {model.entries
                .filter((item) => !item.meetings.length)
                .map((item) => (
                  <p key={item.id}>
                    {item.courseCode} · {item.code} — {item.name}
                  </p>
                ))}
            </section>
          )}
        {!(options.legend && options.legendTimes) &&
          options.model !== 'agenda' &&
          model.blocks.some(
            (block) =>
              block.height < exportBlockDetailsHeight ||
              (options.rooms &&
                block.roomCode.length > maximumInlineRoomLength),
          ) && (
            <section>
              <h2>Detalhes de encontros</h2>
              {model.blocks
                .filter(
                  (block) =>
                    block.height < exportBlockDetailsHeight ||
                    (options.rooms &&
                      block.roomCode.length > maximumInlineRoomLength),
                )
                .map((block) => (
                  <p key={block.id}>
                    {model.days[block.dayIndex][1]} · {block.start}–{block.end}{' '}
                    · {block.classItem.courseCode} · {block.classItem.code}
                    {options.rooms && block.roomCode
                      ? ` · ${block.roomCode}`
                      : ''}
                    {block.hasConflict ? ' · Conflito' : ''}
                  </p>
                ))}
            </section>
          )}
        {options.professors &&
          model.entries.some((item) => item.professors.length) &&
          !options.legend &&
          options.model !== 'agenda' && (
            <section className="semester-export-extra">
              <h2>Professores</h2>
              {model.entries
                .filter((item) => item.professors.length)
                .map((item) => (
                  <p key={item.id}>
                    <strong>
                      {item.courseCode} · {item.code}
                    </strong>{' '}
                    — {item.professors.map((p) => p.name).join(', ')}
                  </p>
                ))}
            </section>
          )}
        {options.reservations &&
          model.entries.some(
            (item) => item.reservationPrograms !== undefined,
          ) && (
            <section className="semester-export-extra">
              <h2>Reservas informadas</h2>
              <p>
                Reservas de curso não confirmam nem impedem a matrícula por si
                só.
              </p>
              {model.entries.map((item) => (
                <p key={item.id}>
                  <strong>
                    {item.courseCode} · {item.code}
                  </strong>{' '}
                  —{' '}
                  {item.reservationPrograms === undefined
                    ? 'Reservas indisponíveis'
                    : !item.reservationPrograms.length
                      ? 'Nenhuma reserva informada'
                      : item.reservationPrograms
                          .map((program) => `${program.code} · ${program.name}`)
                          .join('; ')}
                </p>
              ))}
            </section>
          )}
        <footer>
          Planejado no POMI · Planejamento não é matrícula confirmada.
        </footer>
      </div>
    </div>
  )
}
