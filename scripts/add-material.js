#!/usr/bin/env node
'use strict';

/**
 * Ferramenta local de cadastro, validação e preparo de publicação de materiais HTML
 * para o repositório missao-aprovacao-materiais (GitHub Pages).
 *
 * Exige aprovação explícita antes de realizar commit/push para o repositório público.
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { execFileSync } = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const CATALOG_PATH = path.join(REPO_ROOT, 'catalog.json');
const TEMPLATE_PATH = path.join(REPO_ROOT, 'templates', 'modelo-assunto.html');
const BASE_URL = 'https://jamesvbs.github.io/missao-aprovacao-materiais/';

const VALID_ASSUNTOS = new Set([
  ...Array.from({ length: 15 }, (_, i) => `ASS-LP-${String(i + 1).padStart(2, '0')}`),
  ...Array.from({ length: 15 }, (_, i) => `ASS-RL-${String(i + 1).padStart(2, '0')}`),
  ...Array.from({ length: 7 }, (_, i) => `ASS-HB-${String(i + 1).padStart(2, '0')}`),
  ...Array.from({ length: 12 }, (_, i) => `ASS-LEG-${String(i + 1).padStart(2, '0')}`),
  ...Array.from({ length: 18 }, (_, i) => `ASS-ESP-${String(i + 1).padStart(2, '0')}`)
]);

const VALID_TYPES = [
  'HTML interativo',
  'Videoaula',
  'Playlist',
  'PDF',
  'Caderno de questões',
  'Link externo'
];

const VALID_CATEGORIES = [
  'Teórico',
  'Aprofundamento',
  'Infográfico',
  'Revisão',
  'Exercícios interativos'
];

const SENSITIVE_RE = /([A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}|ghp_[A-Za-z0-9]+|AIza[0-9A-Za-z-_]+|BEGIN PRIVATE KEY|AUTH_PEPPER|ADMIN_EMAIL|127\.0\.0\.1|v1\$[a-f0-9]+)/gi;

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (!tok.startsWith('--')) continue;
    const key = tok.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      out[key] = true;
    } else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

function printHelp() {
  console.log(`
Uso:
  node scripts/add-material.js --validate-only
  node scripts/add-material.js --assunto ASS-LP-02 --titulo "Título" --descricao "Resumo" [opções]

Opções principais:
  --assunto <ID>         ID oficial do edital (ex.: ASS-LP-01 .. ASS-ESP-18) [obrigatório]
  --titulo <texto>       Título do material [obrigatório]
  --descricao <texto>    Descrição curta para a estudante
  --source <arquivo>     Caminho de um arquivo HTML pronto para copiar para a pasta do assunto
  --from-template        Cria um novo HTML baseado em templates/modelo-assunto.html
  --slug <nome>          Nome do arquivo sem .html (padrão: "index" se pasta vazia, ou slug do título)
  --id <catalogId>       Identificador permanente único (ex.: MAT-LP-01-APROFUNDAMENTO)
  --tipo <tipo>          Padrão: "HTML interativo"
  --categoria <cat>      Teórico | Aprofundamento | Infográfico | Revisão | Exercícios interativos
  --duracao <min>        Duração estimada em minutos (padrão: 15)
  --ordem <num>          Ordem de estudo no assunto (padrão: próximo número livre)
  --opcional             Marca obrigatorio=false (padrão: true)
  --versao <semver>      Versão semântica (padrão: 1.0.0)
  --update               Permite atualizar um catalogId já existente (incrementando versão)
  --prepare-git          Executa git add e exibe o diff/status pronto para commit
  --publish              Solicita aprovação explícita (S/N) antes de executar commit e push
`);
}

function slugify(str) {
  return String(str || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'material';
}

function loadCatalog() {
  if (!fs.existsSync(CATALOG_PATH)) {
    return { schemaVersion: '1.0', baseUrl: BASE_URL, updatedAt: new Date().toISOString(), materials: [] };
  }
  const parsed = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  if (!parsed || !Array.isArray(parsed.materials)) {
    throw new Error('catalog.json inválido: campo "materials" ausente ou não é um array.');
  }
  return parsed;
}

function validateHtmlContent(html, fileLabel) {
  const errors = [];
  if (!/<!doctype html>/i.test(html)) errors.push(`${fileLabel}: falta declaração <!doctype html>.`);
  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) errors.push(`${fileLabel}: falta meta viewport responsivo.`);
  if (!/<html[\s>]/i.test(html) || !/<\/html>/i.test(html)) errors.push(`${fileLabel}: tags <html> incompletas.`);
  if (!/<body[\s>]/i.test(html) || !/<\/body>/i.test(html)) errors.push(`${fileLabel}: tags <body> incompletas.`);
  if (/(?:top\.location|parent\.location|window\.top\s*!==\s*window\.self)/i.test(html)) {
    errors.push(`${fileLabel}: contém bloqueio de iframe (frame-busting).`);
  }
  if (/http:\/\/(?!www\.w3\.org)/i.test(html)) {
    errors.push(`${fileLabel}: contém recurso inseguro http:// (use somente https:// ou caminhos relativos).`);
  }
  const sens = html.match(SENSITIVE_RE);
  if (sens) {
    errors.push(`${fileLabel}: possíveis dados sensíveis ou e-mails encontrados (${[...new Set(sens)].join(', ')}).`);
  }
  return errors;
}

function validateCatalog(catalog) {
  const errors = [];
  const seenIds = new Set();
  const seenUrls = new Set();

  catalog.materials.forEach((m, idx) => {
    const ctx = `Item #${idx + 1} (${m.catalogId || 'sem-id'})`;
    if (!m.catalogId || !/^[A-Z0-9_-]{4,80}$/.test(m.catalogId)) {
      errors.push(`${ctx}: catalogId inválido (use letras maiúsculas, números, hífen ou _).`);
    } else if (seenIds.has(m.catalogId)) {
      errors.push(`${ctx}: catalogId duplicado.`);
    } else {
      seenIds.add(m.catalogId);
    }

    if (!VALID_ASSUNTOS.has(m.assunto)) errors.push(`${ctx}: assunto inexistente (${m.assunto}).`);
    if (!m.titulo || !String(m.titulo).trim()) errors.push(`${ctx}: título obrigatório.`);
    if (!VALID_TYPES.includes(m.tipo)) errors.push(`${ctx}: tipo inválido (${m.tipo}).`);
    if (m.categoria && !VALID_CATEGORIES.includes(m.categoria)) errors.push(`${ctx}: categoria inválida (${m.categoria}).`);
    if (!/^https:\/\/[^\s]+$/i.test(m.url || '')) errors.push(`${ctx}: URL HTTPS inválida.`);
    const normUrl = String(m.url || '').toLowerCase().replace(/\/index\.html$/i, '/');
    if (seenUrls.has(normUrl)) errors.push(`${ctx}: URL duplicada no catálogo (${m.url}).`);
    seenUrls.add(normUrl);

    // Se a URL aponta para este repositório GitHub Pages, valida o arquivo HTML local correspondente
    if (m.url && m.url.startsWith(BASE_URL)) {
      let rel = m.url.slice(BASE_URL.length);
      if (rel.endsWith('/')) rel += 'index.html';
      const localPath = path.join(REPO_ROOT, rel);
      if (!fs.existsSync(localPath)) {
        errors.push(`${ctx}: arquivo local não encontrado em ${rel}.`);
      } else if (localPath.endsWith('.html')) {
        const htmlErrs = validateHtmlContent(fs.readFileSync(localPath, 'utf8'), rel);
        errors.push(...htmlErrs);
      }
    }
  });
  return errors;
}

function askApproval(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (ans) => {
      rl.close();
      resolve(/^s(im)?$/i.test(String(ans || '').trim()));
    });
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.h) {
    printHelp();
    return;
  }

  const catalog = loadCatalog();

  if (args['validate-only']) {
    const errs = validateCatalog(catalog);
    if (errs.length) {
      console.error('FALHA NA VALIDAÇÃO DO CATÁLOGO:');
      errs.forEach((e) => console.error(' - ' + e));
      process.exit(1);
    }
    console.log(`OK: catalog.json válido (${catalog.materials.length} material(is) verificado(s), 0 duplicidades, HTMLs validados).`);
    return;
  }

  const assunto = String(args.assunto || '').trim().toUpperCase();
  if (!VALID_ASSUNTOS.has(assunto)) {
    console.error('Erro: informe --assunto válido (ex.: ASS-LP-01 até ASS-ESP-18).');
    process.exit(1);
  }
  const disc = assunto.split('-')[1];
  const titulo = String(args.titulo || '').trim();
  if (!titulo) {
    console.error('Erro: informe --titulo.');
    process.exit(1);
  }
  const descricao = String(args.descricao || '').trim();
  const tipo = String(args.tipo || 'HTML interativo').trim();
  const categoria = String(args.categoria || 'Teórico').trim();
  if (!VALID_TYPES.includes(tipo)) {
    console.error('Erro: --tipo inválido. Permitidos: ' + VALID_TYPES.join(', '));
    process.exit(1);
  }
  if (!VALID_CATEGORIES.includes(categoria)) {
    console.error('Erro: --categoria inválida. Permitidas: ' + VALID_CATEGORIES.join(', '));
    process.exit(1);
  }

  const duracaoMin = args.duracao !== undefined ? Number(args.duracao) : 15;
  if (!Number.isInteger(duracaoMin) || duracaoMin < 0 || duracaoMin > 1440) {
    console.error('Erro: --duracao deve ser inteiro entre 0 e 1440.');
    process.exit(1);
  }

  const existingInAssunto = catalog.materials.filter((m) => m.assunto === assunto);
  const ordemEstudo = args.ordem !== undefined ? Number(args.ordem) : (existingInAssunto.length + 1);
  const obrigatorio = !args.opcional;
  const versao = String(args.versao || '1.0.0').trim();
  const today = new Date().toISOString().slice(0, 10);

  const destDir = path.join(REPO_ROOT, 'disciplinas', disc, assunto);
  fs.mkdirSync(destDir, { recursive: true });

  const defaultSlug = (!fs.existsSync(path.join(destDir, 'index.html')) && !args.slug)
    ? 'index'
    : slugify(args.slug || titulo);
  const fileName = defaultSlug === 'index' ? 'index.html' : `${defaultSlug}.html`;
  const destFile = path.join(destDir, fileName);

  const catalogId = String(args.id || `MAT-${disc}-${assunto.split('-')[2]}-${defaultSlug.toUpperCase().replace(/[^A-Z0-9]+/g, '-')}`).slice(0, 80);
  const existingIdx = catalog.materials.findIndex((m) => m.catalogId === catalogId);
  if (existingIdx >= 0 && !args.update) {
    console.error(`Erro: identificador permanente "${catalogId}" já existe no catalog.json. Use --update para atualizar ou escolha outro --id.`);
    process.exit(1);
  }

  let htmlContent = '';
  if (args.source) {
    const srcPath = path.resolve(String(args.source));
    if (!fs.existsSync(srcPath)) {
      console.error('Erro: arquivo --source não encontrado: ' + srcPath);
      process.exit(1);
    }
    htmlContent = fs.readFileSync(srcPath, 'utf8');
  } else {
    const tpl = fs.readFileSync(TEMPLATE_PATH, 'utf8');
    htmlContent = tpl
      .replace(/data-disc="LP"/g, `data-disc="${disc}"`)
      .replace(/ASS-XX-00/g, assunto)
      .replace(/Título do Assunto do Edital/g, titulo)
      .replace(/Título do Assunto/g, titulo)
      .replace(/Resumo objetivo do foco da banca SELECON para este tópico\./g, descricao || 'Material pedagógico preparado para o concurso Barra do Garças (SELECON).')
      .replace(/Leitura estimada: 15 min/g, `Leitura estimada: ${duracaoMin} min`);
  }

  const htmlErrors = validateHtmlContent(htmlContent, fileName);
  if (htmlErrors.length) {
    console.error('FALHA NA VALIDAÇÃO DO HTML:');
    htmlErrors.forEach((e) => console.error(' - ' + e));
    process.exit(1);
  }

  fs.writeFileSync(destFile, htmlContent, 'utf8');

  const urlRel = fileName === 'index.html'
    ? `disciplinas/${disc}/${assunto}/`
    : `disciplinas/${disc}/${assunto}/${fileName}`;
  const definitiveUrl = BASE_URL + urlRel;

  const entry = {
    catalogId,
    assunto,
    titulo,
    descricao,
    tipo,
    categoria,
    url: definitiveUrl,
    duracaoMin,
    ordemEstudo,
    obrigatorio,
    modoAcesso: 'iframe',
    versao,
    atualizadoEm: today
  };

  if (existingIdx >= 0) {
    catalog.materials[existingIdx] = entry;
  } else {
    catalog.materials.push(entry);
  }
  catalog.updatedAt = new Date().toISOString();
  catalog.materials.sort((a, b) => a.assunto.localeCompare(b.assunto) || (a.ordemEstudo - b.ordemEstudo));

  const catErrors = validateCatalog(catalog);
  if (catErrors.length) {
    console.error('ERRO AO VALIDAR catalog.json:');
    catErrors.forEach((e) => console.error(' - ' + e));
    process.exit(1);
  }

  fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + '\n', 'utf8');

  console.log('\nMaterial cadastrado e validado localmente com sucesso!');
  console.log(' - ID permanente: ' + catalogId);
  console.log(' - Arquivo local: ' + path.relative(REPO_ROOT, destFile));
  console.log(' - URL definitiva GitHub Pages: ' + definitiveUrl);
  console.log(' - Catálogo atualizado: catalog.json (' + catalog.materials.length + ' itens)');

  if (args['prepare-git'] || args.publish) {
    execFileSync('git', ['-C', REPO_ROOT, 'add', path.relative(REPO_ROOT, destFile), 'catalog.json'], { stdio: 'inherit' });
    const status = execFileSync('git', ['-C', REPO_ROOT, 'status', '--short'], { encoding: 'utf8' });
    console.log('\nAlterações preparadas para commit:\n' + status);

    if (args.publish) {
      const approved = await askApproval('ATENÇÃO: este repositório é PÚBLICO no GitHub Pages. Confirma commit e push agora? (s/N): ');
      if (!approved) {
        console.log('Publicação cancelada pelo usuário. As alterações permanecem apenas locais.');
        return;
      }
      execFileSync('git', ['-C', REPO_ROOT, 'commit', '-m', `Adicionar material ${catalogId} (${assunto})`], { stdio: 'inherit' });
      execFileSync('git', ['-C', REPO_ROOT, 'push', 'origin', 'main'], { stdio: 'inherit' });
      console.log('Publicado no GitHub Pages: ' + definitiveUrl);
    } else {
      console.log('Revise o conteúdo antes de publicar. Quando aprovar, execute:');
      console.log(`  git -C "${REPO_ROOT}" commit -m "Adicionar material ${catalogId} (${assunto})"`);
      console.log(`  git -C "${REPO_ROOT}" push origin main`);
    }
  }
}

main().catch((err) => {
  console.error('ERRO:', err.message || err);
  process.exit(1);
});
