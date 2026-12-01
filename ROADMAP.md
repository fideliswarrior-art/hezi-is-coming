# ROADMAP.md — Tarefas Atômicas HEZI FAM

> Trabalhar **1 item por vez**, sempre após Auditoria crítica (Regra 5 do `AGENTS.md`) e validação com `npx tsc --noEmit && npm run build && VERCEL=1 npm run build`.

## Concluído Recentemente
- [x] Unificação do menu e redirecionamento para o Painel do Parceiro em 4 Pilares.
- [x] Matrícula múltipla por turma (`enrolledSlotIds`) + seleção de turma e repetição semanal na aba `Treino`.
- [x] `Parceiros · Hezi Pass` escopado por projeto (sem ranking global misturado).
- [x] `Histórico de Eventos` movido para botão compacto + modal de detalhes.
- [x] Contador de `Notificações` zerando ao visualizar notificações informativas (`notifSeenAt`).
- [x] Campo de link do Google Maps liberado para digitação e colagem livre.

## Plano Cirúrgico para o MVP Perfeito (Padrão UTR / FIBA 3x3 — até Janeiro)
- [x] **Etapa 1 — Unificação 100% Supabase (Parceiros, Endereço e Turmas):** Garantir que toda edição de identidade, endereço/Maps, professor e `trainingSlots` no Painel do Parceiro faça upsert automático em `useHeziPlatform.partners` (sincronizado no Supabase), refletindo instantaneamente em `/treinos`, `Admin > Parceiros` e `TodayTrainingCard` em qualquer aparelho.
- [x] **Etapa 2 — Painel do Parceiro "Beira de Quadra" (Padrão Clube Profissional):** Recolher formulários de criação (`+ Novo Evento`, `+ Nova Turma`, `+ Nova Etapa`) em botões que abrem sob demanda, deixando a tela limpa com foco no que está ativo hoje.
- [x] **Etapa 3 — Home & Descoberta Padrão UTR/FIBA:** Reordenar a Home (Resumo do Atleta / Proposta → Próximos Eventos & Treinos → Destaques de Ranking / Centros Oficiais → Loja compacta) e permitir abrir perfil público resumido ao clicar em atletas no Ranking.
- [x] **Etapa 4 — Teste Ponta a Ponta do Ciclo Competitivo (FIBA 3x3):** Validar Criar Torneio → Inscrever Atleta/Time → Súmula → Homologar → Exibir Hezi Points (HP) no `/rankings`.

## Pós-Auditoria dos Prints (Padrão CrossFit.com / UTR / FIBA 3x3)
- [x] **Etapa 5 — Integridade de Dados & Rankings Reais:** Exibir `???` para atletas sem avaliação real (Home, Perfil, Rankings e Painel do Parceiro), filtrar não avaliados e contas `partner` do `Destaques Técnicos · OVR Oficial`, corrigir sincronia de vínculos (`atletas / gestores` no Admin), corrigir contadores do Banco de Dados (eventos ativos + histórico e soma de usuários por tipo) e fazer `/api/hezi/billing/summary` ler do Supabase (`hezi.billingLogs` + fallback `gpHistory`).
- [x] **Etapa 6 — Fechamento do Painel do Parceiro (4 Pilares):** Remover vínculo direto em `Turmas & Chamada` (manter apenas convite bidirecional em `Alunos & OVR`), exibir configurador do Hezi Pass do parceiro na aba `Projeto & Hezi Pass`, corrigir label do botão do Passe Global no Admin e adicionar `<label>` explícitos em `Dados do Local & Treinos`.
- [x] **Etapa 7 — Higienização Legada & Passaporte Institucional:** Aposentar tela legada `Eventos` do Admin, limpar sobras de `Assinante` / `STATUS (ST)` em `Gestão de Usuários`, remover duplicidade de `Parceiros` no menu Admin, corrigir crases literais em `evaluations_history` e destacar selo de Avaliador/Centro Oficial no Passaporte do Atleta.

## HEZI Combine v2 (10 Testes Integrados + Diagnóstico Hal Wissel)
- [x] **Etapa 8 — Motor HEZI Combine v2 + Servidor + Testes:** Tipos `OvrV2Raw`/`OvrV2MissPattern`/`OvrDiagnosticTip`, novos pesos `W` (`qi: 10%`), Tabela Única Universal (`50–99`), estreia `[55, 78]`, EMA `70/30` + `cappedDelta` a partir da 2ª, `buildV2Diagnostics`, suporte v2 + janela 24h real em `/api/hezi/ovr/evaluate` e testes unitários.
- [ ] **Etapa 9 — Interface Beira de Quadra (10 Cards + Cronômetro) & Boletim/Diagnóstico v2:** Refatoração do `Avaliar` com T1–T10, cronômetro embutido em T2/T3/T4, penalidades, steppers bilaterais, chips Hal Wissel e Boletim do Atleta exibindo dados reais + diagnóstico técnico.
