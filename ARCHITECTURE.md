# ARCHITECTURE.md — Mapa do Sistema HEZI FAM

## 1. Stack Principal
- **Frontend:** React + TypeScript + Vite + TanStack Router (`src/routes/`) + Tailwind CSS + Lucide Icons.
- **Estado Global (Client):** Zustand (`useHeziPlatform` em `src/lib/hezi/store.ts`, `usePartnerStore` em `src/features/partners/services/partnerService.ts`, `usePelada` em `src/lib/pelada/store.ts`, `useTeamStore` em `src/features/teams/services/teamService.ts`).
- **Backend / API:** Nitro / H3 server em `src/server.ts` (`/api/hezi/*`), deployado na Vercel (`VERCEL=1 npm run build`).
- **Persistência:** Supabase (`src/lib/db/supabase.ts`) em produção + SQLite (`src/lib/db/sqlite.ts`) local/fallback.

---

## 2. Mapa de Pastas e Arquivos-Chave

### Rotas & Navegação
- `src/routes/index.tsx`: Shell principal, navbar, menu do usuário (`Meu Perfil` > `Perfil` / `Hezi Pass & Projetos`, `PAINEL DO PARCEIRO` ou `GERENCIAR PARCEIROS` sem duplicidade no Admin, `Notificações` com `notifSeenAt`), roteamento de abas (`home`, `pelada`, `rankings`, `teams`, `partner_panel`, `painel`, `assinante`).
- `src/routes/pelada.tsx`: Tela dedicada do Court Master (`/pelada?eventId=...`).

### Componentes Principais (`src/components/hezi/`)
- `HomeAndEvents.tsx`: Hero da Home (visitante vs. logado), `TodayTrainingCard`, `HomePartnerBanner`, `Eventos Disponíveis`, Loja (`Drop 001`), e fluxo de fila de pelada.
- `PlayerProfile.tsx`: Perfil do atleta (`Painel`), OVR (`???` até 1ª avaliação)/Radar/Badges, `Boletim` (dados reais Combine v2 + Diagnóstico Técnico Hal Wissel, com fallback v1), `Parceiros · Hezi Pass`, `NotificacoesPlayerModal`, `RankingsPage` (HP oficial + `Destaques Técnicos` apenas avaliados + Passaporte com selos).
- `CombineV2Evaluator.tsx`: Interface beira de quadra com os 10 testes integrados (T1–T10), cronômetro embutido (`00.00 s`), penalidades, steppers bilaterais e chips Hal Wissel.
- `AdminPanels.tsx`: `Avaliar` (HEZI Combine v2 + janela 24h), `Assinantes`, `UsuariosGeral`, `Eventos`, `ParceirosPanel` (Hub & Spoke + `PartnerGpConfigCard` + Faturamento), `Staff` (Admin/Professor).
- `AuthComponents.tsx`: Login e Cadastro.

### Parceiros & Treinos (`src/features/partners/`)
- `pages/PartnerDashboardPage.tsx`: Painel unificado do parceiro em **4 Pilares**:
  1. `Eventos & Peladas`: criar `Pelada / Racha`, `Treino` (com seletor de Turma + repetição semanal), `Torneio Único`, `Circuito`, gerenciar fila/encerramento e `Histórico de Eventos` (botão + modal).
  2. `Turmas & Chamada`: CRUD de turmas (`trainingSlots`) e check-in diário (`Presença de Hoje`, direcionando convites de novos alunos para `Alunos & OVR`).
  3. `Alunos & OVR`: matrícula múltipla por turma (`enrolledSlotIds`), status (`regular`/`pendente`/`cancelada`), `Avaliar /20`, convite LGPD, entrega de prêmio do Hezi Pass.
  4. `Projeto & Hezi Pass`: identidade, endereço/Maps/horários (vitrine `/treinos`), e configuração do Hezi Pass do projeto.
- `pages/TreinosPage.tsx`: Vitrine `/treinos` (lista e mapa dos centros qualificados).
- `pages/PartnerHubPage.tsx`: Hub público do parceiro (`/:slug`).
- `components/TodayTrainingCard.tsx`: Card de treino na Home/Eventos (lê `usePartnerStore` + fallback `useHeziPlatform().partners`).
- `services/partnerService.ts`: Store `usePartnerStore` (`trainingSlots`, `trainingCheckins`, `circuits`, `subEvents`, `registrations`, `matches`, `confirmTrainingCheckin` com 1x GP e ofensiva semanal).

### Backend (`src/server.ts`)
- `/api/hezi/state`: Bootstrap do estado público/autenticado.
- `/api/hezi/partner/events`: CRUD de `HeziEventItem` (`create`, `update`, `delete`).
- `/api/hezi/partner/link-student` e `/api/hezi/partner/unlink-student`: Vínculo oficial de aluno ao projeto.
- `/api/hezi/partner/training-checkin`: Confirmação de presença e crédito de GP.
- `/api/hezi/ovr/evaluate`: Avaliação `/20` validada no servidor (`hasEvaluatedOvr` / `formatOvrDisplay` exibem `???` para atletas não avaliados).
- `/api/hezi/events/homologate`: Homologação de torneios e crédito de Hezi Points (HP).
- `/api/hezi/pass/claim-reward`: Entrega de recompensa do Hezi Pass.
- `/api/hezi/billing/summary`: Faturamento mensal de alunos ativos agregado diretamente dos `billingLogs` persistidos no Supabase (+ fallback `gpHistory`).
