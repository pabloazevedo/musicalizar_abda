# Prestação de contas contínua — alunos, aulas e professores

**Documento de produto · v1.0 · dez/2026**  
**Escopo:** alunos (beneficiários), turmas/aulas, professores/equipe, frequência e perfil do público atendido.  
**Fora do escopo:** financeiro, orçamento, notas fiscais, pagamentos.  
**Público:** engenharia, produto e coordenação da ONG.

Análise multiagente: inventário do sistema atual + requisitos típicos de OSC no Brasil (MROSC, LGPD, ECA) + roadmap do que pode ser feito.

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

Base: API FastAPI (`services/api/app/models/entities.py`).

| Necessidade | Suporte | Onde | Limitação |
|---|---|---|---|
| Identificar beneficiário | Sim | `Student`: nome, CPF, RG, nascimento, contatos, endereço | Sem gênero, raça/cor, PcD |
| Responsável legal | Sim | `guardian_*` | Um responsável |
| Consentimento LGPD + matrícula | Sim | `lgpd_consent`, `enrollment_consent`, `consent_*` | Sem uso de imagem; sem versão/revogação do termo |
| Ficha e prontuário social | Sim | `StudentDocument` (`REGISTRATION_FORM`, `SOCIAL_RECORD`) | Um arquivo por tipo; substituição sem histórico |
| Turma + professor | Sim | `ClassGroup` | Sem duração, local/núcleo, vagas, vigência; um dia/horário |
| Matrícula | Sim | `Enrollment` ACTIVE/PAUSED/ENDED | Sem motivo de desligamento; sem vínculo a parceria |
| Frequência | Sim | Sessão + registro PRESENT/ABSENT/LATE/EXCUSED | Sem status da aula, duração, conteúdo estruturado, professor efetivo |
| Consulta por período | Parcial | `GET .../attendance-sessions?from&to` | Só JSON; sem PDF/CSV consolidado |
| Equipe docente | Parcial | `Teacher` + `User` | Sem função/vínculo/formação/certidões; só quem tem login |
| Auditoria | Parcial | `AuditLog` (escrita) | **Não cobre** chamada, matrícula nem edição de aluno |

**Síntese:** a matéria-prima existe (quem, turma, dia, presença). **Falta produzir artefatos** de prestação de contas e blindar a evidência contra exclusão/sobrescrita sem rastro.

---

## 3. Lacunas críticas (MUST)

| # | Lacuna | Severidade |
|---|---|---|
| G1 | Sem relatório/export PDF ou CSV | Crítica |
| G2 | Sem entidade Parceria/Instrumento nem Meta (previsto × realizado) | Crítica |
| G3 | Risco de perda por `CASCADE` (apagar aluno/turma some histórico) | Crítica |
| G4 | Upsert de presença sem histórico/auditoria; sem fechamento de período | Crítica |
| G5 | Sem certidões de antecedentes da equipe (Lei 14.811) | Crítica se recurso público |
| G6 | Carga horária incalculável (sem duração) | Alta |
| G7 | Perfil do público incompleto (gênero, raça/cor, PcD) | Alta |
| G8 | Aula sem status (realizada/cancelada/reposição) | Alta |
| G9 | Equipe = só professores com login | Alta |
| G10 | Conteúdo da aula só em `notes` livre | Alta |
| G11 | Sem consentimento de uso de imagem | Alta |
| G12 | Auditoria parcial | Alta |
| G13 | Sem motivo de desligamento | Média |
| G14 | Sem local/núcleo na turma | Média |

---

## 4. O que pode ser feito — roadmap

### Onda 1 — Rápido (~2–4 semanas): proteger evidência + emitir lista

| Item | Benefício | Artefato |
|---|---|---|
| 1.1 Soft-delete / RESTRICT nas FKs de presença e documentos | Guarda de 10 anos | Política de arquivamento |
| 1.2 Auditoria before/after em chamada e matrícula | Quem lançou o quê | Trilha consultável |
| 1.3 Elegibilidade por “matriculado na **data da aula**” | Correção retroativa válida | — |
| 1.4 Duração da aula (turma + override na sessão) | Horas-aula / horas-aluno | Coluna de carga horária |
| 1.5 Status da aula (realizada/cancelada/feriado/reposição) | Previstas × realizadas | Motivos no relatório |
| 1.6 Conteúdo/atividade estruturado | Diário de classe | Diário mensal |
| 1.7 Motivo de desligamento | Evasão com causas | — |
| 1.8 Export CSV de frequência | Pedidos ad hoc | `frequencia_{periodo}.csv` |
| 1.9 **PDF lista de presença mensal por turma** | Principal meio de verificação | `lista_presenca_{turma}_{AAAA-MM}.pdf` |
| 1.10 Público atendido (únicos, idade, bairro, turma) | “Quantos e quem” | PDF/CSV do período |
| 1.11 Diário de classe mensal PDF | Execução do objeto | `diario_{turma}_{AAAA-MM}.pdf` |

**PDF da lista (mínimo):** cabeçalho ONG + turma + professor + mês; grade aluno × datas (P/F/A/J); totais e %; aulas canceladas no rodapé; assinaturas; data/hora/usuário/hash da emissão.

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

### Onda 3 — Avançado: pacote de prestação e governança

| Item | Artefato |
|---|---|
| 3.1 Rascunho do relatório de execução do objeto | DOCX/PDF editável |
| 3.2 Pacote ZIP por instrumento/período + manifesto com hash | Entrega padronizada |
| 3.3 Assinatura digital das listas | PDF assinado |
| 3.4 Retenção 10 anos + anonimização | Relatório anual de retenção |
| 3.5 Território normalizado (CEP → bairro/CRAS) | Tabela/mapa de atendimento |
| 3.6 Painel contínuo de indicadores | Dashboard + PDF executivo |
| 3.7 Transparência ativa (agregados públicos) | Página/PDF público |
| 3.8 Export no formato do concedente | Exportadores |

**Ordem crítica:** `1.1 → 1.2` antes de emitir PDFs oficiais; `2.7` antes de `2.6` (não coletar sensível sem ACL).

---

## 5. Dados a coletar (alinhado ao que já existe)

Legenda: **MUST** / **COND** / **NICE** · ✅ existe · ⚠️ parcial · ❌ falta · 🔒 sensível

### Aluno

| Campo | Class. | Situação |
|---|---|---|
| Nome, nascimento, endereço/bairro | MUST | ✅ / ⚠️ nascimento nullable |
| CPF | COND | ✅ obrigatório (avaliar flexibilizar) |
| Gênero, raça/cor 🔒, PcD 🔒 | MUST* | ❌ |
| Escola/série, NIS/CadÚnico 🔒 | COND | ⚠️ / ❌ |
| Ficha + prontuário | MUST / COND | ✅ |
| LGPD + matrícula | MUST | ✅ (falta versão/revogação) |
| Uso de imagem | MUST* se fotos | ❌ |
| Arquivamento (não exclusão) | MUST | ❌ |

### Responsável

| Campo | Class. | Situação |
|---|---|---|
| Nome, vínculo, docs, telefone | MUST (&lt;18) | ✅ |
| Autorizados a buscar / emergência | COND / NICE | ❌ / ⚠️ |

### Turma / aula

| Campo | Class. | Situação |
|---|---|---|
| Nome, instrumento, professor | MUST | ✅ |
| Dias/horários + duração | MUST | ⚠️ / ❌ |
| Local/núcleo, vigência, vagas | MUST* / COND | ❌ |
| Vínculo a instrumento/parceria | MUST | ❌ |
| Status da sessão + conteúdo + professor efetivo | MUST | ❌ / ⚠️ notes |

### Frequência

| Campo | Class. | Situação |
|---|---|---|
| Status por aluno | MUST | ✅ |
| Autor/hora/retificação | MUST | ⚠️ parcial |
| Fechamento de período | MUST | ❌ |
| Evidências / assinatura | COND | ❌ |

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

- **Atendido:** ≥ 1 presença (P ou atraso) no período — confirmar no instrumento (alguns contam só matrícula).
- **Aula válida:** status REALIZADA.
- **Frequência:** (P+atraso) / (P+atraso+falta); falta justificada **parametrizável**.
- Limite “frequência adequada” (ex. 75%): **só se o plano de trabalho definir** — não é regra legal genérica.

| ID | Indicador | Quando |
|---|---|---|
| I1 | Beneficiários únicos atendidos | Onda 1 |
| I2–I4 | Matrículas ativas, ingressos, evasão | Onda 1 (+ motivo) |
| I5–I6 | Frequência média e % acima do limite | Onda 1 |
| I7 | Aulas realizadas × previstas | Onda 2 |
| I8–I9 | Carga horária ofertada e horas-aluno | Onda 1 (+ duração) |
| I11–I13 | Perfil idade / gênero·raça·PcD / território | Onda 1–2 |
| I15 | Pontualidade do lançamento (≤48h) | Onda 1 |
| I16 | Alunos em risco (faltas seguidas) | Onda 2 |
| I17 | Conformidade de certidões | Onda 2 |
| I19 | Completude cadastral | Onda 1 |

---

## 7. Próxima pergunta à ONG

> **Quais instrumentos estão vigentes** (termos, convênios, editais, patrocínios) e, para cada um, podem enviar o **plano de trabalho** e os **modelos de relatório / lista de presença** do concedente?

Checklist por instrumento: concedente e vigência; metas e meios de verificação; se a lista exige assinatura manuscrita; periodicidade; definição de “atendido”; recortes de perfil; lista de equipe e se o recurso é público (certidões); locais; evidências aceitas; sistema/planilha do concedente.

Decisões internas em paralelo: DPO/encarregado; quem vê prontuário e dados sensíveis; regra da falta justificada; se aceitam aluno sem CPF.

---

## 8. Recomendação imediata

1. Blindar evidência (**1.1** + **1.2**) antes de qualquer PDF “oficial”.  
2. Entregar **lista de presença mensal** + **CSV** + **público atendido básico** (Onda 1).  
3. Só então modelar **Instrumento + Metas** e **certidões da equipe** (Onda 2).

Agentes usados nesta análise: inventário do código ([explore](6b6a63be-1c6c-46b1-aeef-640082c5f9d7)), requisitos regulatórios ([compliance](f2236362-acfd-42f6-a5b7-efbfce890e38)), síntese de produto ([síntese](bc2d85c7-911c-4b4e-9758-4368c8d6bee8)).
