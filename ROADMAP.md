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
- [ ] **Etapa 3 — Home & Descoberta Padrão UTR/FIBA:** Reordenar a Home (Resumo do Atleta / Proposta → Próximos Eventos & Treinos → Destaques de Ranking / Centros Oficiais → Loja compacta) e permitir abrir perfil público resumido ao clicar em atletas no Ranking.
- [ ] **Etapa 4 — Teste Ponta a Ponta do Ciclo Competitivo (FIBA 3x3):** Validar Criar Torneio → Inscrever Atleta/Time → Súmula → Homologar → Exibir Hezi Points (HP) no `/rankings`.
