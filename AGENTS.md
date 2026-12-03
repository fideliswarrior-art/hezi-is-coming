<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# Regras do Projeto HEZI FAM

1. **Mapa antes de editar:** Antes de qualquer alteração estrutural, consultar `ARCHITECTURE.md` para localizar os arquivos, stores e endpoints exatos.
2. **Não quebrar fluxos existentes:** Nunca remover funções, rotas ou regras de negócio (como 1x GP, EMA 70/30 do OVR, ou auditoria de HP) sem confirmação explícita.
3. **Validação obrigatória:** Sempre rodar `npx tsc --noEmit && npm run build && VERCEL=1 npm run build` antes de commitar.
4. **Deploy em produção:** Publicar sempre na branch `master` (`git push origin master`), que é a Production Branch da Vercel (a `main` fica apenas como reserva).
5. **Advogado do Diabo (Auditoria antes de codar):** Sempre que uma nova feature for proposta e ainda não estiver no `ROADMAP.md`, executar primeiro a auditoria crítica (furos lógicos, benchmarking de UX e veredito) **sem alterar arquivos**, aguardando aprovação antes de implementar.
6. **Documentação viva:** Ao concluir qualquer feature grande do `ROADMAP.md`, atualizar o `ARCHITECTURE.md` e marcar o item como concluído no `ROADMAP.md`.
