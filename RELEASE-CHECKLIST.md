# Checklist de entrega ao cliente

Este documento define o processo obrigatório para gerar uma entrega. Não compacte a pasta de trabalho manualmente.

## 1. Proteção de dados

- [ ] Confirmar que `.env`, `.env.*`, `.data/` e `migracao/dados/` continuam ignorados pelo Git.
- [ ] Confirmar que nenhum banco SQLite, upload, PDF, planilha ou lote real foi adicionado ao commit.
- [ ] Confirmar que o backup do banco foi criado e validado antes de aplicar migrations.
- [ ] Não enviar a pasta `.git/`, `node_modules/`, `dist/`, `.wrangler/`, `.sites-runtime/`, `outputs/` ou `work/`.
- [ ] Não enviar configurações locais de IDE/agentes nem caminhos absolutos da estação de desenvolvimento.

## 2. Estado da release

- [ ] Trabalhar a partir da branch de estabilização.
- [ ] Exigir `git status` limpo.
- [ ] Revisar o diff completo em relação à release anterior.
- [ ] Executar o gate técnico definido para a release.
- [ ] Confirmar que migrations foram testadas em banco vazio e em cópia da versão anterior.
- [ ] Registrar a versão/tag e o commit exato entregue.

## 3. Conteúdo apresentado ao cliente

- [ ] Remover avisos de “demonstração”, “mock” e “integração em andamento”.
- [ ] Remover credenciais, usuários e massas de QA do pacote.
- [ ] Confirmar que a documentação corresponde ao Node, banco e comandos atuais.
- [ ] Confirmar que nenhum campo de upload promete persistência sem armazenar os bytes.
- [ ] Revisar permissões com perfis de leitura e escrita.

## 4. Geração e conferência do pacote

1. Com a árvore limpa, execute `npm run release:package`.
2. Use somente o ZIP criado em `outputs/`.
3. Confira o nome do commit exibido pelo comando.
4. Extraia o ZIP em uma pasta limpa e confirme que os materiais proibidos não existem.
5. Faça uma instalação de homologação usando exclusivamente o conteúdo extraído.

O arquivo é gerado a partir do commit atual por `git archive`. Arquivos ignorados, alterações não commitadas e itens marcados com `export-ignore` em `.gitattributes` não entram na entrega.

