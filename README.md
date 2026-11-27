# Missão Aprovação — Biblioteca Externa de Materiais (`missao-aprovacao-materiais`)

Repositório independente e estático para hospedagem de materiais pedagógicos HTML interativos (via **GitHub Pages**), desacoplado do aplicativo principal Google Apps Script (**Missão Aprovação — Barra do Garças V3.3**).

## Estrutura de Pastas

```text
missao-aprovacao-materiais/
├── .nojekyll
├── index.html
├── catalog-sample.json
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

## Convenção de URLs (GitHub Pages)
Após publicar no GitHub Pages (somente quando autorizado), cada material segue a URL previsível:

`https://jamesvbs.github.io/missao-aprovacao-materiais/disciplinas/<DISCIPLINA>/<ID-ASSUNTO>/`

Exemplo do projeto-piloto:
`https://jamesvbs.github.io/missao-aprovacao-materiais/disciplinas/LP/ASS-LP-01/`

## Como Criar um Novo Material
1. Copie `templates/modelo-assunto.html` para `disciplinas/<DISC>/<ASSUNTO-ID>/index.html`.
2. Ajuste o atributo `data-disc="<DISC>"` no `<body>` (`LP`, `RL`, `HB`, `LEG` ou `ESP`) para aplicar automaticamente a cor oficial da disciplina.
3. Cadastre o link HTTPS na **Biblioteca de Materiais Didáticos** do Missão Aprovação (individualmente ou via **Importação em lote JSON** usando `catalog-sample.json` como referência).
4. Pré-visualize antes de publicar para a estudante.

## Segurança
- Páginas 100% estáticas, sem dependências externas, sem cookies e sem armazenamento de credenciais.
- Projetadas para funcionar isoladas dentro de `<iframe sandbox>` no Google Apps Script, sem receber tokens, senhas ou dados pessoais do aplicativo principal.
