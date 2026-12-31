import {
  CalendarOutlined,
  CheckCircleOutlined,
  ClearOutlined,
  FileProtectOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  DatePicker,
  Input,
  InputNumber,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { EmptyState } from '../components/EmptyState';

type Row = Record<string, unknown>;

const ATT_OPTS = [
  { value: 'PRESENT', label: 'P', title: 'Presente', color: '#0a6b33', onColor: '#fff', text: '#0a6b33' },
  { value: 'ABSENT', label: 'F', title: 'Falta', color: '#b42318', onColor: '#fff', text: '#b42318' },
  { value: 'LATE', label: 'A', title: 'Atraso (conta na frequência)', color: '#fac033', onColor: '#3d2600', text: '#8a5300' },
  { value: 'EXCUSED', label: 'J', title: 'Justificada', color: '#4f5b73', onColor: '#fff', text: '#4f5b73' },
] as const;

const SESSION_OPTS = [
  {
    value: 'HELD',
    label: 'Aula realizada',
    hint: 'Houve aula — marque a presença de cada aluno.',
  },
  {
    value: 'CANCELLED',
    label: 'Cancelada',
    hint: 'Aula prevista cancelada (sem lista de presença).',
  },
  {
    value: 'HOLIDAY',
    label: 'Feriado / pausa',
    hint: 'Dia não letivo ou pausa de serviço — sem presença individual.',
  },
  {
    value: 'MAKEUP',
    label: 'Reposição',
    hint: 'Aula de reposição (registre como realizada se houver alunos).',
  },
];

function enrolledOnDate(enrollment: Row, isoDate: string): boolean {
  const enrolledAt = String(enrollment.enrolledAt ?? '');
  const endedAt = enrollment.endedAt ? String(enrollment.endedAt) : null;
  if (!enrolledAt || enrolledAt > isoDate) return false;
  if (endedAt && endedAt < isoDate) return false;
  return true;
}

function studentName(enrollment: Row): string {
  return String((enrollment.student as Row | undefined)?.fullName ?? enrollment.studentId);
}

type Props = {
  classGroupId: string;
  className: string;
  enrollments: Row[];
  defaultDuration: number;
};

export function AttendancePanel({
  classGroupId,
  className,
  enrollments,
  defaultDuration,
}: Props) {
  const [sessionDate, setSessionDate] = useState(dayjs());
  const [sessionStatus, setSessionStatus] = useState('HELD');
  const [statusReason, setStatusReason] = useState('');
  const [content, setContent] = useState('');
  const [notes, setNotes] = useState('');
  const [duration, setDuration] = useState(defaultDuration);
  const [statusMap, setStatusMap] = useState<Record<string, string>>({});
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [dayHint, setDayHint] = useState<Row | null>(null);
  const [existingId, setExistingId] = useState<string | null>(null);
  const [loadingDay, setLoadingDay] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState<{
    summary: string;
    monthPath: string;
  } | null>(null);

  const isoDate = sessionDate.format('YYYY-MM-DD');

  const eligible = useMemo(
    () => enrollments.filter((e) => enrolledOnDate(e, isoDate)),
    [enrollments, isoDate],
  );

  const counts = useMemo(() => {
    const c = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0, unset: 0 };
    for (const e of eligible) {
      const st = statusMap[String(e.studentId)];
      if (st && st in c) c[st as keyof typeof c] += 1;
      else c.unset += 1;
    }
    return c;
  }, [eligible, statusMap]);

  const resetBlankHeld = useCallback(() => {
    setSessionStatus('HELD');
    setStatusReason('');
    setContent('');
    setNotes('');
    setDuration(defaultDuration);
    setStatusMap({});
    setNoteMap({});
    setExistingId(null);
  }, [defaultDuration]);

  const applySession = useCallback(
    (session: Row | null, calendar: Row | null) => {
      if (session) {
        setExistingId(String(session.id));
        setSessionStatus(String(session.status ?? 'HELD'));
        setStatusReason(String(session.statusReason ?? ''));
        setContent(String(session.content ?? ''));
        setNotes(String(session.notes ?? ''));
        setDuration(
          typeof session.durationMinutes === 'number'
            ? session.durationMinutes
            : defaultDuration,
        );
        const nextStatus: Record<string, string> = {};
        const nextNotes: Record<string, string> = {};
        for (const r of (session.records as Row[] | undefined) ?? []) {
          nextStatus[String(r.studentId)] = String(r.status);
          if (r.notes) nextNotes[String(r.studentId)] = String(r.notes);
        }
        setStatusMap(nextStatus);
        setNoteMap(nextNotes);
        return;
      }

      setExistingId(null);
      setContent('');
      setNotes('');
      setDuration(defaultDuration);
      setStatusMap({});
      setNoteMap({});

      if (calendar && !calendar.isSchoolDay) {
        const holidayOrPause = Boolean(calendar.isHoliday || calendar.isRecess);
        if (holidayOrPause) {
          setSessionStatus('HOLIDAY');
          const marks = (calendar.marks as Row[] | undefined) ?? [];
          const label =
            marks.map((m) => String(m.name)).filter(Boolean).join(' · ') ||
            String(calendar.label ?? 'Dia não letivo');
          setStatusReason(label);
          return;
        }
      }
      setSessionStatus('HELD');
      setStatusReason('');
    },
    [defaultDuration],
  );

  useEffect(() => {
    setDuration(defaultDuration);
  }, [defaultDuration]);

  useEffect(() => {
    let cancelled = false;
    setLoadingDay(true);
    setSavedFlash(null);
    void (async () => {
      try {
        const [sessions, calendar] = await Promise.all([
          api.listAttendance(classGroupId, isoDate, isoDate),
          api.calendarDay(isoDate, classGroupId).catch(() => null),
        ]);
        if (cancelled) return;
        setDayHint(calendar);
        applySession(sessions[0] ?? null, calendar);
      } catch (e) {
        if (!cancelled) {
          message.error(e instanceof Error ? e.message : 'Erro ao carregar o dia');
          resetBlankHeld();
          setDayHint(null);
        }
      } finally {
        if (!cancelled) setLoadingDay(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [classGroupId, isoDate, applySession, resetBlankHeld]);

  const onDateChange = (d: Dayjs | null) => {
    if (!d) return;
    setSessionDate(d);
  };

  const markAll = (status: string) => {
    const next: Record<string, string> = {};
    for (const e of eligible) next[String(e.studentId)] = status;
    setStatusMap(next);
  };

  const clearMarks = () => setStatusMap({});

  const sessionHint = SESSION_OPTS.find((o) => o.value === sessionStatus)?.hint;

  const save = async () => {
    if (sessionStatus === 'HELD') {
      if (!eligible.length) {
        message.warning('Não há alunos matriculados nesta data.');
        return;
      }
      const missing = eligible.filter((e) => !statusMap[String(e.studentId)]);
      if (missing.length) {
        message.warning(
          `Marque a presença de todos (${missing.length} sem marcação). Use “Marcar todos presentes” se for o caso.`,
        );
        return;
      }
    }

    setSaving(true);
    try {
      await api.createAttendance(classGroupId, {
        sessionDate: isoDate,
        status: sessionStatus,
        statusReason: statusReason || null,
        content: content || null,
        notes: notes || null,
        durationMinutes: duration,
        records:
          sessionStatus === 'HELD'
            ? eligible.map((e) => ({
                studentId: e.studentId,
                status: statusMap[String(e.studentId)],
                notes: noteMap[String(e.studentId)] || null,
              }))
            : [],
      });

      const summary =
        sessionStatus === 'HELD'
          ? `${counts.PRESENT} presente(s), ${counts.ABSENT} falta(s), ${counts.LATE} atraso(s), ${counts.EXCUSED} justificada(s)`
          : `Situação: ${SESSION_OPTS.find((o) => o.value === sessionStatus)?.label ?? sessionStatus}`;

      message.success(
        existingId ? `Chamada atualizada · ${summary}` : `Chamada salva · ${summary}`,
      );
      setExistingId((id) => id ?? 'saved');
      setSavedFlash({
        summary,
        monthPath: `/prestacao-contas`,
      });

      const refreshed = await api.listAttendance(classGroupId, isoDate, isoDate);
      if (refreshed[0]) applySession(refreshed[0], dayHint);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Erro ao salvar chamada');
    } finally {
      setSaving(false);
    }
  };

  if (!enrollments.length) {
    return (
      <EmptyState
        title="Sem matrículas nesta turma"
        description="Matricule alunos para registrar a chamada do dia."
      />
    );
  }

  return (
    <div className="abda-attendance">
      <div className="abda-attendance__head">
        <div>
          <Typography.Title level={4} className="abda-attendance__title">
            Chamada de {className}
            <span className="abda-attendance__title-date">
              {' '}
              — {sessionDate.format('DD/MM/YYYY')}
            </span>
          </Typography.Title>
          <Typography.Text type="secondary">
            Evidência diária da aula. O PDF mensal de prestação de contas usa estas chamadas.
          </Typography.Text>
        </div>
        <Space wrap>
          {existingId ? (
            <Tag icon={<CheckCircleOutlined />} color="success">
              Editando chamada já salva
            </Tag>
          ) : (
            <Tag icon={<CalendarOutlined />} color="processing">
              Nova chamada deste dia
            </Tag>
          )}
          {loadingDay ? <Tag>Carregando…</Tag> : null}
        </Space>
      </div>

      {dayHint && !dayHint.isSchoolDay ? (
        <Alert
          type={dayHint.isRecess ? 'warning' : 'info'}
          showIcon
          className="abda-attendance__alert"
          message={
            dayHint.isRecess
              ? `Pausa de serviço neste dia: ${String(dayHint.label)}`
              : `Dia não letivo (Osasco/SP): ${String(dayHint.label)}`
          }
          description={
            dayHint.isRecess
              ? 'Registre como Feriado/pausa para constar na lista de presença mensal.'
              : 'Fim de semana ou feriado. Situação sugerida: Feriado / pausa.'
          }
        />
      ) : null}

      <section className="abda-attendance__step abda-surface-panel">
        <Typography.Text strong className="abda-attendance__step-label">
          1. Situação do dia
        </Typography.Text>
        <Typography.Paragraph type="secondary" className="abda-attendance__step-hint">
          {sessionHint}
        </Typography.Paragraph>
        <Space wrap size="middle" style={{ width: '100%' }}>
          <div>
            <div className="abda-attendance__field-label">Data</div>
            <DatePicker value={sessionDate} onChange={onDateChange} allowClear={false} />
          </div>
          <div>
            <div className="abda-attendance__field-label">Situação</div>
            <Select
              style={{ minWidth: 200 }}
              options={SESSION_OPTS.map((o) => ({ value: o.value, label: o.label }))}
              value={sessionStatus}
              onChange={setSessionStatus}
            />
          </div>
          <div>
            <div className="abda-attendance__field-label">Duração</div>
            <InputNumber
              min={15}
              max={480}
              value={duration}
              onChange={(v) => setDuration(typeof v === 'number' ? v : defaultDuration)}
              addonAfter="min"
            />
          </div>
        </Space>

        {sessionStatus !== 'HELD' ? (
          <Input
            style={{ marginTop: 12 }}
            placeholder="Motivo (cancelamento / feriado / pausa de serviço / reposição)"
            value={statusReason}
            onChange={(e) => setStatusReason(e.target.value)}
          />
        ) : null}

        <Input.TextArea
          style={{ marginTop: 12 }}
          rows={2}
          placeholder="Conteúdo / atividade desenvolvida"
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <Input.TextArea
          style={{ marginTop: 8 }}
          rows={2}
          placeholder="Observações da aula (opcional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </section>

      {sessionStatus === 'HELD' ? (
        <section className="abda-attendance__step abda-surface-panel">
          <Typography.Text strong className="abda-attendance__step-label">
            2. Presenças
          </Typography.Text>
          <Typography.Paragraph type="secondary" className="abda-attendance__step-hint">
            Só entram alunos com matrícula vigente nesta data. Na frequência do PDF: P e A
            contam; J não entra no denominador de faltas da mesma forma — use a legenda.
          </Typography.Paragraph>

          <div className="abda-attendance__legend">
            {ATT_OPTS.map((o) => (
              <span key={o.value} className="abda-attendance__legend-item">
                <strong style={{ color: o.text }}>{o.label}</strong> {o.title}
              </span>
            ))}
          </div>

          <Space wrap style={{ marginBottom: 12 }}>
            <Tag icon={<UserOutlined />} color="success">
              {counts.PRESENT} presentes
            </Tag>
            <Tag color="error">{counts.ABSENT} faltas</Tag>
            <Tag color="warning">{counts.LATE} atrasos</Tag>
            <Tag>{counts.EXCUSED} justificadas</Tag>
            {counts.unset > 0 ? (
              <Tag color="processing">{counts.unset} sem marcação</Tag>
            ) : null}
            <Tag icon={<TeamOutlined />}>{eligible.length} na data</Tag>
          </Space>

          <Space wrap style={{ marginBottom: 16 }}>
            <Button size="small" type="default" onClick={() => markAll('PRESENT')}>
              Marcar todos presentes
            </Button>
            <Button size="small" icon={<ClearOutlined />} onClick={clearMarks}>
              Limpar marcações
            </Button>
          </Space>

          {!eligible.length ? (
            <EmptyState
              title="Nenhum aluno matriculado nesta data"
              description="Ajuste a data ou matricule alunos com data de início adequada."
            />
          ) : (
            <ul className="abda-attendance__list">
              {eligible.map((e) => {
                const sid = String(e.studentId);
                const current = statusMap[sid];
                return (
                  <li key={sid} className="abda-attendance__row">
                    <div className="abda-attendance__student">
                      <span className="abda-attendance__student-name">{studentName(e)}</span>
                      {e.status !== 'ACTIVE' ? (
                        <Tag style={{ marginLeft: 8 }}>{String(e.status)}</Tag>
                      ) : null}
                    </div>
                    <div className="abda-att-btns" role="group" aria-label={`Presença de ${studentName(e)}`}>
                      {ATT_OPTS.map((o) => {
                        const active = current === o.value;
                        return (
                          <Button
                            key={o.value}
                            className="abda-att-btn"
                            type={active ? 'primary' : 'default'}
                            title={o.title}
                            aria-pressed={active}
                            style={
                              active
                                ? { background: o.color, borderColor: o.color, color: o.onColor }
                                : undefined
                            }
                            onClick={() =>
                              setStatusMap((m) => ({ ...m, [sid]: o.value }))
                            }
                          >
                            {o.label}
                          </Button>
                        );
                      })}
                    </div>
                    <Input
                      className="abda-attendance__note"
                      placeholder="Observação do dia (opcional)"
                      value={noteMap[sid] ?? ''}
                      onChange={(ev) =>
                        setNoteMap((m) => ({ ...m, [sid]: ev.target.value }))
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : (
        <Alert
          type="info"
          showIcon
          message="Presença individual não se aplica"
          description="Com situação diferente de “Aula realizada”, a chamada registra só o dia (sem P/F/A/J por aluno)."
        />
      )}

      <div className="abda-attendance__footer">
        <Button type="primary" size="large" loading={saving} onClick={() => void save()}>
          {existingId ? 'Atualizar chamada do dia' : 'Salvar chamada do dia'}
        </Button>
        {savedFlash ? (
          <Alert
            type="success"
            showIcon
            className="abda-attendance__saved"
            message={savedFlash.summary}
            description={
              <span>
                Para o PDF mensal (lista de presença gerada a partir das chamadas):{' '}
                <Link to={savedFlash.monthPath}>
                  <FileProtectOutlined /> Abrir Prestação de contas
                </Link>
              </span>
            }
          />
        ) : null}
      </div>
    </div>
  );
}
