# ROADMAP.md — Tarefas Atômicas HEZI FAM

> Trabalhar **1 item por vez**, sempre após Auditoria rápida dos arquivos envolvidos e validação com `npx tsc --noEmit && npm run build && VERCEL=1 npm run build`.

## Concluído Recentemente
- [x] Unificação do menu e redirecionamento para o Painel do Parceiro em 4 Pilares.
- [x] Matrícula múltipla por turma (`enrolledSlotIds`) + seleção de turma e repetição semanal na aba `Treino`.
- [x] `Parceiros · Hezi Pass` escopado por projeto (sem ranking global misturado).
- [x] `Histórico de Eventos` movido para botão compacto + modal de detalhes.
- [x] Contador de `Notificações` zerando ao visualizar notificações informativas (`notifSeenAt`).
- [x] Campo de link do Google Maps liberado para digitação e colagem livre.

## Próximos Passos (Prioridade até Janeiro)
1. **Unificação definitiva `S.partners` ↔ `usePartnerStore.partners`**: Garantir que todo parceiro criado ou editado no Painel do Parceiro ou Admin sincronize `address`, `coach_display_name` e `trainingSlots` no Supabase sem depender de `localStorage`.
2. **Fluxo completo de Torneios (Inscrição → Súmula → Homologação HP)**: Testar ponta a ponta 1x1, 3x3 e 5x5 garantindo que `/rankings` exiba os Hezi Points homologados.
3. **Polimento de UX Mobile (Beira de Quadra)**: Revisar espaçamentos, estados vazios e feedbacks de erro em todas as telas principais.
