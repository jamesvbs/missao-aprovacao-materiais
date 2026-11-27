# Missão Aprovação — Biblioteca Externa de Materiais (`missao-aprovacao-materiais`)

Repositório independente e estático para hospedagem de materiais pedagógicos HTML interativos (via **GitHub Pages**), desacoplado do aplicativo principal Google Apps Script (**Missão Aprovação — Barra do Garças V3.3.1**).

## Estrutura de Pastas

```text
missao-aprovacao-materiais/
├── .nojekyll
├── catalog.json                    # Catálogo central sincronizado pelo painel admin via UrlFetchApp
├── catalog-sample.json             # Exemplo para importação manual em lote JSON
├── package.json
├── index.html
├── scripts/
│   └── add-material.js             # CLI de cadastro, validação HTML e atualização do catalog.json
├── assets/
│   ├── material.css
│   └── material.js
├── templates/
│   └── modelo-assunto.html
└── disciplinas/
    ├── LP/
    │   └── ASS-LP-01/
    │       └── index.html          # Projeto-piloto completo
    ├── RL/
    ├── HB/
    ├── LEG/
    └── ESP/
```

## Múltiplos Materiais por Assunto
Cada assunto aceita múltiplos arquivos HTML organizados em `disciplinas/<DISCIPLINA>/<ID-ASSUNTO>/`:
- `index.html` → `https://jamesvbs.github.io/missao-aprovacao-materiais/disciplinas/LP/ASS-LP-01/`
- `aprofundamento-pegadinhas.html` → `https://jamesvbs.github.io/missao-aprovacao-materiais/disciplinas/LP/ASS-LP-01/aprofundamento-pegadinhas.html`

Categorias suportadas: `Teórico`, `Aprofundamento`, `Infográfico`, `Revisão` e `Exercícios interativos`.

## Procedimento Simplificado para Novos HTMLs
1. Cadastre e valide localmente um novo arquivo HTML (a partir de um arquivo pronto `--source` ou do modelo `--from-template`):
   ```powershell
   node scripts/add-material.js --assunto ASS-LP-02 --titulo "Tipologia Textual" --descricao "Resumo objetivo SELECON" --source caminho\do\arquivo.html --categoria "Teórico" --duracao 15 --prepare-git
   ```
2. Valide todo o catálogo e HTMLs a qualquer momento:
   ```powershell
   npm run validate
   ```
3. Somente após revisar e aprovar os arquivos (confirmando ausência de dados pessoais ou conteúdo de terceiros sem autorização), publique no GitHub Pages:
   ```powershell
   git commit -m "Adicionar material ASS-LP-02"
   git push origin main
   ```
4. No painel administrativo do **Missão Aprovação**, abra **Biblioteca de Materiais Didáticos** e clique em **Sincronizar biblioteca GitHub** para pré-visualizar e importar o novo material como **Rascunho**.
