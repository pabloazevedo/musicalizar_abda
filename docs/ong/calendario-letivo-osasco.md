# Calendário letivo — listas de presença (Osasco/SP)

**Documento operacional · Instituto Abda / Musicalizar**  
**Local:** Osasco, SP  
**Uso:** identificação de dias não letivos nas listas de presença preenchidas pelos professores.

## Premissa da ONG

Não existe **recesso geral** da instituição. O que ocorre na prática são **pausas por serviço/turma** (em geral cerca de **15 dias**), que devem:

1. Ser cadastradas no sistema (menu Prestação de contas → **Pausas de serviço**).
2. Aparecer na **lista de presença PDF** da turma afetada.
3. Sugerir status **Feriado / pausa** na chamada quando a data cair na pausa.

## O que o sistema classifica automaticamente

| Tipo | Regra |
|---|---|
| Fins de semana | Sábado e domingo |
| Feriados nacionais | Leis federais (abaixo) |
| Feriado estadual SP | 9 de julho — Revolução Constitucionalista |
| Feriados municipais Osasco | Emancipação (19/02), Santo Antônio (13/06), Paixão de Cristo, Corpus Christi |
| Dia útil | Segunda–sexta **sem** feriado (nacional/estadual/municipal) |
| Dia letivo (turma) | Dia útil **fora** de pausa cadastrada para aquela turma |

**Pontos facultativos** (Carnaval, emendas de expediente municipal etc.) **não** suspendem aulas automaticamente (Lei 662/1949 art. 3º). Se a coordenação decidir pausar um serviço nessas datas, cadastre uma **pausa de serviço**.

## Fontes oficiais consultadas

### Nacionais

| Norma | Conteúdo relevante |
|---|---|
| [Lei 662/1949](https://www.planalto.gov.br/ccivil_03/leis/l0662.htm) (redação [Lei 10.607/2002](https://www.planalto.gov.br/ccivil_03/leis/2002/l10607.htm)) | 1º/jan, 21/abr, 1º/mai, 7/set, 2/nov, 15/nov, 25/dez |
| [Lei 6.802/1980](https://www.planalto.gov.br/ccivil_03/leis/l6802.htm) | 12/out — Nossa Senhora Aparecida |
| [Lei 14.759/2023](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/l14759.htm) | 20/nov — Dia Nacional de Zumbi e da Consciência Negra |
| [Lei 9.093/1995](https://www.planalto.gov.br/ccivil_03/leis/l9093.htm) | Feriados civis (federais + data magna estadual) e religiosos municipais (até 4, incluída a Paixão) |

### Estado de São Paulo

- **9 de julho** — data magna estadual (Revolução Constitucionalista de 1932), enquadrada como feriado civil pela Lei 9.093/1995 art. 1º, II.

### Município de Osasco

- Página oficial: [Feriados Municipais — Prefeitura de Osasco](https://osasco.sp.gov.br/feriados-municipais/)
- Decreto nº **14.514/2024** (expediente 2025)
- Decreto nº **14.952/2025** (expediente 2026 — IOMO)

Feriados municipais recorrentes usados no motor:

- **19/02** — Emancipação da Cidade de Osasco  
- **Paixão de Cristo** (Sexta-feira Santa, móvel)  
- **Corpus Christi** (móvel, 60 dias após a Páscoa)  
- **13/06** — Dia de Santo Antônio (padroeiro)

## API

| Método | Caminho | Descrição |
|---|---|---|
| GET | `/api/v1/calendar/day?date=&classGroupId=` | Classifica um dia (com pausas da turma) |
| GET | `/api/v1/calendar/range?from=&to=&classGroupId=` | Intervalo + totais de dias úteis/letivos |
| GET/POST/PATCH/DELETE | `/api/v1/calendar/breaks` | CRUD de pausas (escrita: staff) |

Lista de presença: `GET /api/v1/accountability/attendance-sheet.pdf` inclui legenda de feriados e **pausas do serviço** no mês.

## Código

- Motor: `services/api/app/services/academic_calendar.py`
- Pausas: `services/api/app/services/calendar_breaks.py`, `routers/calendar.py`
- PDF: `services/api/app/services/accountability_reports.py`
- UI: `apps/web/src/pages/AccountabilityPage.tsx` (aba Pausas de serviço), `ClassesPage.tsx` (alerta na chamada)
