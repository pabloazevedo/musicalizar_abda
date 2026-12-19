# Prestação de contas contínua — alunos, aulas e professores

**Documento de produto · v1.3 · 18/dez/2026**  
**Escopo:** alunos (beneficiários), turmas/aulas, professores/equipe, frequência e perfil do público atendido.  
**Fora do escopo:** financeiro, orçamento, notas fiscais, pagamentos.  
**Público:** engenharia, produto e coordenação da ONG.

| Entrega | Status |
|---|---|
| **Onda 1** (evidência + exports + menu Prestação de contas) | **Implementada** |
| Edição de aluno (ficha completa na UI) | **Implementada** |
| **Onda 3** (indicadores, pacote ZIP, DOCX, assinatura, retenção, território, transparência) | **Implementada** — exceto 3.8 (formato do concedente) |
| Onda 2 | Pendente |

Análise multiagente original + implementação alinhada à API FastAPI e ao app web.

---

## 1. Premissa e aviso legal

> **Este documento não é parecer jurídico.** Não substitui o termo de colaboração/fomento, o plano de trabalho, o edital nem as orientações do órgão concedente, do contador ou do advogado da ONG. A regra mais restritiva do **instrumento vigente** prevalece.

### Premissas de produto

1. O **plano de trabalho** define metas, indicadores e meios de verificação; o sistema guarda o previsto e calcula o realizado.
2. A **evidência primária** é o registro diário de aula + frequência. Sem isso, listas e relatórios perdem valor.
3. O que foi entregue numa prestação precisa ser **reproduzível** por cerca de **10 anos** (guarda típica no MROSC).
4. Coletar o **mínimo necessário** (LGPD), com finalidade, acesso restrito e uso agregado em perfil sensível.
5. Público majoritariamente criança/adolescente → ECA + LGPD art. 14 (melhor interesse, responsável).

### Marcos legais que orientam o desenho

| Norma | Relevância no escopo |
|---|---|
| **Lei 13.019/2014 (MROSC)** e regulamentos (ex.: Decreto 8.726/2016) | Relatório de **execução do objeto**: atividades, metas previsto × realizado, comprovação (listas de presença, fotos etc.). Guarda típica de documentos da parceria por **10 anos**. Transparência das parcerias. |
| **LGPD (Lei 13.709/2018)** | Dados de crianças/adolescentes; dados sensíveis (raça/cor, saúde/PcD); conservação por obrigação legal; registro de operações. |
| **ECA (Lei 8.069/1990)** | Imagem, identidade, proteção; inscrição de programas em conselhos quando aplicável. |
| **Lei 14.811/2024** (ECA art. 59-A) | Com **recursos públicos** e atendimento a crianças/adolescentes: **certidões de antecedentes** de colaboradores, **atualizadas a cada 6 meses**. |
| **Lei 9.608/1998** | Termo de adesão para **voluntários**. |

**Regimes comuns (exigências variam):** termo municipal/estadual MROSC, FIA/CMDCA, SUAS/SCFV (se assistência social), leis de incentivo à cultura, editais privados. Sempre validar o instrumento concreto.

---

## 2. O que o sistema já permite hoje

Base: API FastAPI (`services/api/app/`) + web (`apps/web`).

### 2.1 Cadastro e operação pedagógica

| Necessidade | Suporte | Onde | Limitação restante |
|---|---|---|---|
| Identificar beneficiário | Sim | `Student`: nome, CPF, RG, nascimento, contatos, endereço | Sem gênero, raça/cor, PcD |
| **Criar e editar aluno** | Sim | UI `/alunos/novo` e `/alunos/:id/editar`; `POST/PATCH /students` | — |
| Responsável legal | Sim | `guardian_*` | Um responsável |
| Consentimento LGPD + matrícula | Sim | `lgpd_consent`, `enrollment_consent`, `consent_*` | Sem uso de imagem; sem versão/revogação do termo |
| Ficha e prontuário social | Sim | `StudentDocument`; upload/substituição na ficha | Um arquivo por tipo; sem versionamento/hash |
| Turma + professor | Sim | `ClassGroup` + `duration_minutes`, horário | Sem local/núcleo, vagas, vigência; um dia/horário |
| Matrícula | Sim | `Enrollment` + **`end_reason`** ao encerrar | Sem vínculo a parceria |
| Frequência | Sim | Sessão com **status** (HELD/CANCELLED/HOLIDAY/MAKEUP), **content**, **duration**; registros P/F/A/J | Sem professor efetivo (substituto); sem fechamento de período |
| Elegibilidade da chamada | Sim | Matrícula vigente **na data da aula** (não só ACTIVE agora) | — |
| Equipe docente | Parcial | `Teacher` + `User` | Sem função/vínculo/formação/certidões; só quem tem login |

### 2.2 Prestação de contas (Onda 1)

Menu web: **Prestação de contas** (`/prestacao-contas`).

| Artefato | Endpoint | UI |
|---|---|---|
| Lista de presença mensal (PDF) | `GET /api/v1/accountability/attendance-sheet.pdf?classGroupId&year&month` | Aba Lista de presença |
| Frequência (CSV) | `GET /api/v1/accountability/attendance.csv?from&to&classGroupId?` | Aba Frequência CSV |
| Diário de classe (PDF) | `GET /api/v1/accountability/class-diary.pdf?classGroupId&year&month` | Aba Diário de classe |
| Público atendido (JSON/CSV/PDF) | `GET /api/v1/accountability/served-public?from&to&format=` | Aba Público atendido |

Critério de **atendido** no relatório de público: ≥ 1 presença (PRESENT ou LATE) em aula com status **HELD**.

PDF da lista inclui: cabeçalho ONG/turma/professor/mês; grade aluno × datas (P/F/A/J); totais e %; aulas canceladas; campos de assinatura; emissor + **hash SHA-256** (`X-Document-SHA256`).

### 2.3 Proteção de evidência e auditoria

| Controle | Status |
|---|---|
| FKs de matrícula/presença/documentos/avaliações em **RESTRICT** (não apaga histórico em cascata) | Feito (`bootstrap_db` + modelo) |
| `archived_at` em aluno e turma | Feito (campo; fluxo de UI de arquivamento ainda limitado) |
| Auditoria de chamada (`attendance.create` / `attendance.update` com before/after) | Feito |
| Auditoria de matrícula (`enrollment.create` / `enrollment.update`) | Feito |
| Auditoria de emissão de relatórios | Feito |
| Auditoria de edição de aluno (`student.update`) | Feito |
| Fechamento mensal de período (lock) | Pendente (Onda 2) |
| API de consulta/export do `AuditLog` | Pendente |

**Síntese:** a Onda 1 entrega a **matéria-prima operacional** e os **artefatos básicos** de prestação de contas. Ainda faltam parceria/metas, perfil sociodemográfico sensível com ACL, certidões da equipe e fechamento formal de período.

---

## 3. Lacunas críticas (MUST) — atualizado pós-Onda 1

| # | Lacuna | Severidade | Status |
|---|---|---|---|
| G1 | Sem relatório/export PDF ou CSV | Crítica | **Resolvida** (Onda 1) |
| G2 | Sem entidade Parceria/Instrumento nem Meta (previsto × realizado) | Crítica | Aberta (Onda 2) |
| G3 | Risco de perda por `CASCADE` | Crítica | **Mitigada** (RESTRICT + `archived_at`) |
| G4 | Upsert de presença sem histórico/auditoria; sem fechamento de período | Crítica | **Parcial** — auditoria ok; fechamento ainda falta |
| G5 | Sem certidões de antecedentes da equipe (Lei 14.811) | Crítica se recurso público | Aberta (Onda 2) |
| G6 | Carga horária incalculável | Alta | **Resolvida** (`duration_minutes` turma/sessão) |
| G7 | Perfil do público incompleto (gênero, raça/cor, PcD) | Alta | Aberta (Onda 2; exige ACL antes) |
| G8 | Aula sem status | Alta | **Resolvida** (`SessionStatus`) |
| G9 | Equipe = só professores com login | Alta | Aberta (Onda 2) |
| G10 | Conteúdo da aula só em `notes` | Alta | **Resolvida** (campo `content`) |
| G11 | Sem consentimento de uso de imagem | Alta | Aberta (Onda 2) |
| G12 | Auditoria parcial | Alta | **Parcial** — cobre chamada, matrícula, aluno, exports; sem API de leitura |
| G13 | Sem motivo de desligamento | Média | **Resolvida** (`end_reason`) |
| G14 | Sem local/núcleo na turma | Média | Aberta |

---

## 4. Roadmap

### Onda 1 — Implementada

| Item | Status | Onde / notas |
|---|---|---|
| 1.1 Soft-delete / RESTRICT | Feito | `entities.py`, `scripts/bootstrap_db.py` |
| 1.2 Auditoria chamada e matrícula | Feito | `class_groups.py` + `audit.py` |
| 1.3 Elegibilidade por data da aula | Feito | `enrollment_eligibility.py` |
| 1.4 Duração da aula | Feito | Turma + override na sessão; UI na chamada |
| 1.5 Status da aula | Feito | HELD / CANCELLED / HOLIDAY / MAKEUP |
| 1.6 Conteúdo/atividade | Feito | `AttendanceSession.content` |
| 1.7 Motivo de desligamento | Feito | `end_reason` + UI “Encerrar” na turma |
| 1.8 Export CSV frequência | Feito | `/accountability/attendance.csv` |
| 1.9 PDF lista de presença | Feito | `/accountability/attendance-sheet.pdf` |
| 1.10 Público atendido | Feito | `/accountability/served-public` |
| 1.11 Diário de classe PDF | Feito | `/accountability/class-diary.pdf` |
| Menu Prestação de contas | Feito | `apps/web` → `/prestacao-contas` |
| Testes | Feito | `tests/integration/test_accountability_onda1.py` (+ cadastro/unit) |

### Complemento operacional (fora do roadmap original, já feito)

| Item | Status |
|---|---|
| Editar aluno na UI (ficha completa + docs) | Feito — `/alunos/:id/editar` |
| `PATCH /students/{id}` com auditoria | Feito |

### Onda 2 — Médio (~1–2 meses): previsto × realizado + equipe

| Item | Benefício | Artefato |
|---|---|---|
| 2.1 Instrumento/Parceria (sem financeiro) | Separar evidências por fonte | Ficha do instrumento |
| 2.2 Turma ↔ Instrumento | Filtrar relatórios por projeto | — |
| 2.3 Metas (previsto) + 2.4 apuração (realizado) | Quadro MROSC | PDF/CSV previsto × realizado |
| 2.5 Fechamento mensal da frequência | Integridade do que foi entregue | Selo “período fechado” |
| 2.6 Perfil (gênero, raça/cor, PcD…) **depois** de 2.7 ACL | Relatório de perfil | Agregados (suprimir células &lt; 5) |
| 2.7 Controle de acesso a dados sensíveis | LGPD antes de coletar 2.6 | Matriz de permissões |
| 2.8 Equipe desacoplada de login | Coordenação, monitores, voluntários | Relatório de equipe |
| 2.9 Certidões + validade 6 meses + alertas | Lei 14.811 | Painel de conformidade |
| 2.10 Consentimento de imagem | Fotos como evidência | Lista “não fotografar” |
| 2.11 Anexos por aula (com bloqueio se sem consentimento) | Meio de verificação | Galeria por mês |
| 2.12 Alertas de evasão (ex.: 3 faltas seguidas) | Busca ativa | Lista semanal |
| 2.13–2.14 Múltiplos horários + calendário previsto | Previstas × realizadas | Calendário da turma |
| Calendário Osasco + pausas por serviço (~15 dias) | Dias não letivos na lista PDF / chamada | **Parcial** — ver `docs/ong/calendario-letivo-osasco.md` |

### Onda 3 — Avançado: pacote de prestação e governança (implementada em 18/dez/2026)

A Onda 2 ainda não existe, então não há entidade de instrumento/parceria. Onde o roadmap dizia “por instrumento”, a Onda 3 usa **período + turma (opcional)**. Quando a Onda 2 criar o instrumento, basta acrescentar esse filtro nos mesmos endpoints.

| Item | Status | Endpoint / UI | Notas |
|---|---|---|---|
| 3.1 Rascunho do relatório de execução do objeto | **Feito** | `GET /accountability/execution-report.docx?from&to&classGroupId?` · aba **Pacote de entrega** | DOCX editável: identificação, síntese, quadro de metas a preencher, atividades/conteúdo por turma, público/território, ações corretivas, meios de verificação, assinaturas |
| 3.2 Pacote ZIP + manifesto com hash | **Feito** | `GET /accountability/package.zip?from&to&classGroupId?` (máx. 366 dias) | Listas e diários por turma/mês, frequência CSV, público PDF/CSV, território CSV, indicadores PDF e relatório DOCX. Inclui `manifest.json` com o SHA-256 de cada arquivo, `manifest.sha256` (verificável com `shasum -c`) e `LEIA-ME.txt`. O header `X-Manifest-SHA256` fica no audit |
| 3.3 Assinatura digital | **Feito** (depende de certificado) | `?signed=true` na lista de presença e no diário; o pacote assina automaticamente; `GET /accountability/signing-status` | PAdES via pyHanko com o certificado PKCS#12 da ONG (e-CNPJ A1 ICP-Brasil), configurado em `PDF_SIGNING_P12_PATH` ou `PDF_SIGNING_P12_B64` + `PDF_SIGNING_P12_PASSWORD`. Sem certificado, `signed=true` retorna 409 `SIGNING_NOT_CONFIGURED` |
| 3.4 Retenção 10 anos + anonimização | **Feito** | `GET /accountability/retention?format=json\|csv` (staff) · `POST /accountability/retention/anonymize` (só coordenação; `dryRun` por padrão) · aba **Retenção** | Prazo = última atividade (presença, matrícula, encerramento ou consentimento) + `RETENTION_YEARS` (padrão 10). Matrícula aberta suspende o prazo. A anonimização remove nome, CPF, RG, contatos, endereço, responsável e documentos anexos. Mantém o ano de nascimento e o bairro, para os agregados, e preserva a frequência. Coluna `students.anonymized_at` |
| 3.5 Território normalizado | **Feito** | `GET /accountability/territory?format=json\|csv` · aba **Público e território** | Normaliza Jd./Vl./Pq., acentos e caixa. CRAS de referência vem de `services/api/app/data/territorios.json`, que ainda está vazio: **preencher com a tabela oficial de Osasco** (sem ela, aparece “Não mapeado”) |
| 3.6 Painel contínuo de indicadores | **Feito** | `GET /accountability/indicators?from&to&classGroupId?&threshold=75&format=json\|pdf` · aba **Indicadores** | I1 atendidos, aulas realizadas/canceladas, carga horária, horas-aluno, matrículas vigentes/ingressos/evasão por motivo, frequência média e % acima da meta, pontualidade do lançamento (≤ 2 dias), alunos em risco (3+ faltas seguidas), completude cadastral e tabela por turma. PDF executivo |
| 3.7 Transparência ativa | **Feito** | `GET /public/transparency?year&format=json\|pdf` (sem login) · página pública **`/transparencia`** (link no login) | Só agregados, sem nomes nem professores. Contagens de 1 a 4 são suprimidas (“< 5”) |
| 3.8 Export no formato do concedente | **Pendente** | — | Depende do modelo do concedente (pergunta da seção 7). O pacote ZIP já serve de entrega genérica |

**Ordem crítica restante:** `2.7` antes de `2.6` (não coletar dado sensível sem ACL). `2.5` (fechamento mensal) vem antes de tratar os PDFs como “fechados oficiais”: até lá, assinatura e hash provam integridade, mas não impedem retificação posterior da chamada.

---

## 5. Dados a coletar (alinhado ao código atual)

Legenda: **MUST** / **COND** / **NICE** · ✅ existe · ⚠️ parcial · ❌ falta · 🔒 sensível

### Aluno

| Campo | Class. | Situação |
|---|---|---|
| Nome, nascimento, endereço/bairro | MUST | ✅ (nascimento obrigatório no create) |
| CPF | COND | ✅ obrigatório (avaliar flexibilizar) |
| Edição cadastral completa | MUST | ✅ UI + API |
| Gênero, raça/cor 🔒, PcD 🔒 | MUST* | ❌ |
| Escola/série, NIS/CadÚnico 🔒 | COND | ⚠️ turno escolar / ❌ NIS |
| Ficha + prontuário | MUST / COND | ✅ |
| LGPD + matrícula | MUST | ✅ (falta versão/revogação) |
| Uso de imagem | MUST* se fotos | ❌ |
| Arquivamento (não exclusão) | MUST | ⚠️ campo `archived_at`; UI limitada |

### Responsável

| Campo | Class. | Situação |
|---|---|---|
| Nome, vínculo, docs, telefone | MUST (&lt;18) | ✅ |
| Autorizados a buscar / emergência | COND / NICE | ❌ / ⚠️ |

### Turma / aula

| Campo | Class. | Situação |
|---|---|---|
| Nome, instrumento, professor | MUST | ✅ |
| Dias/horários + duração | MUST | ⚠️ um horário · ✅ duração |
| Local/núcleo, vigência, vagas | MUST* / COND | ❌ |
| Vínculo a instrumento/parceria | MUST | ❌ |
| Status da sessão + conteúdo | MUST | ✅ |
| Professor efetivo (substituto) | MUST | ❌ |

### Frequência

| Campo | Class. | Situação |
|---|---|---|
| Status por aluno | MUST | ✅ |
| Autor/hora/retificação | MUST | ✅ via `AuditLog` |
| Fechamento de período | MUST | ❌ |
| Evidências / assinatura | COND | ❌ (PDF tem campos manuais) |

### Equipe

| Campo | Class. | Situação |
|---|---|---|
| Identificação | MUST | ✅ |
| Função, vínculo, início/fim | MUST | ❌ |
| Certidões 6 meses 🔒 | MUST** recurso público | ❌ |
| Termo de voluntariado | COND | ❌ |

---

## 6. Indicadores contínuos recomendados

Convenções a documentar no rodapé de cada relatório:

- **Atendido:** ≥ 1 presença (P ou atraso) no período — confirmar no instrumento (alguns contam só matrícula). *Já usado no público atendido.*
- **Aula válida:** status HELD (realizada).
- **Frequência:** (P+atraso) / (P+atraso+falta); falta justificada **parametrizável**.
- Limite “frequência adequada” (ex. 75%): **só se o plano de trabalho definir** — não é regra legal genérica.

| ID | Indicador | Quando | Status |
|---|---|---|---|
| I1 | Beneficiários únicos atendidos | Onda 1 | **Disponível** (relatório público) |
| I2–I4 | Matrículas ativas, ingressos, evasão | Onda 1 (+ motivo) | Dados ok; relatório dedicado ainda manual/CSV |
| I5–I6 | Frequência média e % acima do limite | Onda 1 | Na lista PDF por aluno; consolidado global pendente |
| I7 | Aulas realizadas × previstas | Onda 2 | Pendente (calendário previsto) |
| I8–I9 | Carga horária ofertada e horas-aluno | Onda 1 | **Parcial** (duração na lista/diário) |
| I11–I13 | Perfil idade / gênero·raça·PcD / território | Onda 1–2 | Idade + bairro ok; resto Onda 2 |
| I15 | Pontualidade do lançamento (≤48h) | Onda 1 | Dados em audit; painel pendente |
| I16 | Alunos em risco (faltas seguidas) | Onda 2 | Pendente |
| I17 | Conformidade de certidões | Onda 2 | Pendente |
| I19 | Completude cadastral | Onda 1 | Pendente como relatório |

---

## 7. Próxima pergunta à ONG

> **Quais instrumentos estão vigentes** (termos, convênios, editais, patrocínios) e, para cada um, podem enviar o **plano de trabalho** e os **modelos de relatório / lista de presença** do concedente?

Checklist por instrumento: concedente e vigência; metas e meios de verificação; se a lista exige assinatura manuscrita; periodicidade; definição de “atendido”; recortes de perfil; lista de equipe e se o recurso é público (certidões); locais; evidências aceitas; sistema/planilha do concedente.

Decisões internas em paralelo: DPO/encarregado; quem vê prontuário e dados sensíveis; regra da falta justificada; se aceitam aluno sem CPF.

---

## 8. Próximos passos recomendados

1. **Usar a Onda 1 em produção:** lançar chamada com conteúdo/duração/status; emitir lista PDF + CSV + público atendido pelo menu **Prestação de contas**.
2. **Validar com a ONG** o modelo da lista contra o que o concedente exige (assinatura, campos, critério de atendido).
3. **Onda 2 prioritária:** Instrumento + Metas (previsto × realizado), fechamento mensal, ACL + perfil, certidões da equipe (se recurso público).

---

## 9. Referência rápida de código

| Área | Caminhos principais |
|---|---|
| Modelo / enums | `services/api/app/models/entities.py`, `enums.py` |
| Bootstrap DDL Onda 1 | `services/api/scripts/bootstrap_db.py` |
| Chamada / matrícula | `services/api/app/routers/class_groups.py` |
| Relatórios | `services/api/app/routers/accountability.py`, `services/api/app/services/accountability_reports.py` |
| Onda 3 | `services/api/app/services/indicators.py`, `delivery_package.py`, `retention.py`, `territory.py`, `pdf_signing.py`; `routers/public.py`; UI `apps/web/src/pages/accountability/*`, `PublicTransparencyPage.tsx`; testes `tests/integration/test_accountability_onda3.py` |
| Alunos (CRUD) | `services/api/app/routers/students.py` |
| UI Prestação de contas | `apps/web/src/pages/AccountabilityPage.tsx`, menu em `AppShell.tsx` |
| UI editar aluno | `apps/web/src/pages/StudentCreatePage.tsx` (`/alunos/:id/editar`), `StudentsPage.tsx` |
| Testes | `services/api/tests/integration/test_accountability_onda1.py` |

Agentes da análise inicial: inventário ([explore](6b6a63be-1c6c-46b1-aeef-640082c5f9d7)), requisitos regulatórios ([compliance](f2236362-acfd-42f6-a5b7-efbfce890e38)), síntese de produto ([síntese](bc2d85c7-911c-4b4e-9758-4368c8d6bee8)).
