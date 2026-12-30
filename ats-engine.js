const STOP_WORDS = new Set([
  'para', 'com', 'que', 'uma', 'por', 'dos', 'das', 'nas', 'nos', 'sobre', 'como',
  'mais', 'menos', 'pelo', 'pela', 'seus', 'suas', 'isso', 'esta', 'este', 'essa',
  'esse', 'ser', 'ter', 'foi', 'sao', 'entre', 'ate', 'sem', 'muito', 'pode', 'todo',
  'toda', 'vaga', 'requisitos', 'responsabilidades', 'desejavel', 'obrigatorio',
  'empresa', 'atuacao', 'experiencia', 'conhecimento', 'trabalho'
]);

const ACTION_VERBS = [
  'liderei', 'coordenei', 'gerenciei', 'estruturei', 'implantei', 'implementei',
  'lancei', 'criei', 'desenvolvi', 'otimizei', 'escalei', 'aumentei', 'reduzi',
  'automatizei', 'padronizei', 'negociei', 'fechei', 'produzi', 'dirigi', 'executei'
];

function normalizeText(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-‐‑–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasTerm(normText, term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(normText);
}

// Extrai termos compostos (2-3 palavras) e palavras-chave reais da vaga
export function extractJobTerms(jobText) {
  const norm = normalizeText(jobText);
  const rawTokens = (norm.match(/[a-z0-9+#./]{2,}/g) || [])
    .map((t) => t.replace(/^[./]+|[./]+$/g, ''))
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));

  const phraseCounts = new Map();
  for (let i = 0; i < rawTokens.length - 1; i++) {
    const a = rawTokens[i];
    const b = rawTokens[i + 1];
    if (a.length >= 3 && b.length >= 3) {
      const bigram = `${a} ${b}`;
      phraseCounts.set(bigram, (phraseCounts.get(bigram) || 0) + 1);
    }
  }

  const phrases = [...phraseCounts.entries()]
    .filter(([, count]) => count >= 2 || /gestao|analise|midia|produto|dados|vendas|suporte|projeto|design|cliente/.test(_[0]))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([term]) => term);

  const wordCounts = new Map();
  for (const tok of rawTokens) {
    if (tok.length >= 3 || ['sql', 'api', 'ux', 'ui', 'seo', 'crm', 'erp', 'bi', 'qa', 'rh'].includes(tok)) {
      wordCounts.set(tok, (wordCounts.get(tok) || 0) + 1);
    }
  }

  const singles = [...wordCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([term]) => term);

  return [...new Set([...phrases, ...singles])].slice(0, 18);
}

// Quando não há vaga, puxa termos recorrentes do próprio CV (sem chutar área fixa)
export function extractCvTerms(cvText) {
  const norm = normalizeText(cvText);
  const tokens = (norm.match(/[a-z0-9+#./]{3,}/g) || [])
    .map((t) => t.replace(/^[./]+|[./]+$/g, ''))
    .filter((t) => !STOP_WORDS.has(t) && !/^\d+$/.test(t));

  const counts = new Map();
  for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);

  return [...counts.entries()]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([term]) => term);
}

export function analyzeCvFiel({ cv, job = '', targetRole = '' }) {
  const normCv = normalizeText(cv);
  const normJob = normalizeText(job);
  const hasJob = normJob.length >= 25;
  const issues = [];

  // 1. Contato & Legibilidade (0-25)
  const hasEmail = /[\w.-]+@[\w.-]+\.\w+/.test(cv);
  const hasPhone = /\b\d{4,5}[-\s]?\d{4}\b/.test(cv);
  const hasLink = /(linkedin\.com|github\.com|behance\.net|dribbble\.com|portfolio|linktr\.ee)/i.test(cv);
  const contatoPts = (hasEmail ? 11 : 0) + (hasPhone ? 8 : 0) + (hasLink ? 6 : 0);

  if (!hasEmail) issues.push({ lvl: 'bad', msg: 'Adicione um e-mail profissional visível no topo.' });
  if (!hasPhone) issues.push({ lvl: 'warn', msg: 'Inclua telefone ou WhatsApp para contato rápido.' });
  if (!hasLink) issues.push({ lvl: 'ok', msg: 'Opcional: inclua LinkedIn ou portfólio verificável.' });

  // 2. Arquitetura de Seções (0-25)
  const hasSummary = hasTerm(normCv, 'resumo') || hasTerm(normCv, 'objetivo') || hasTerm(normCv, 'perfil') || hasTerm(normCv, 'sobre mim');
  const hasExp = hasTerm(normCv, 'experiencia') || hasTerm(normCv, 'historico profissional') || hasTerm(normCv, 'atuacao');
  const hasEdu = hasTerm(normCv, 'formacao') || hasTerm(normCv, 'educacao') || hasTerm(normCv, 'graduacao');
  const hasSkills = hasTerm(normCv, 'habilidades') || hasTerm(normCv, 'competencias') || hasTerm(normCv, 'ferramentas') || hasTerm(normCv, 'skills');
  const secaoPts = (hasSummary ? 6 : 0) + (hasExp ? 9 : 0) + (hasEdu ? 5 : 0) + (hasSkills ? 5 : 0);

  if (!hasSummary) issues.push({ lvl: 'warn', msg: 'Adicione um resumo curto de 2–3 linhas no topo.' });
  if (!hasExp) issues.push({ lvl: 'bad', msg: 'Destaque uma seção clara de Experiência Profissional.' });
  if (!hasEdu) issues.push({ lvl: 'warn', msg: 'Inclua a seção de Formação Acadêmica.' });
  if (!hasSkills) issues.push({ lvl: 'warn', msg: 'Liste ferramentas e competências em seção própria.' });

  // 3. Evidência & Impacto (0-30)
  const metrics = cv.match(/\b\d+([.,]\d+)?%|\bR\$\s?\d+([.,]\d+)?|\b\d+\s?(anos|meses|clientes|projetos|leads|vendas|x)\b/gi) || [];
  const verbHits = ACTION_VERBS.filter((v) => hasTerm(normCv, v));
  const impactoPts = Math.min(30, Math.min(18, metrics.length * 4.5) + Math.min(12, verbHits.length * 3));

  if (metrics.length < 2) issues.push({ lvl: 'warn', msg: 'Sem métricas verificáveis suficientes (%, prazos, volumes) — não invente, marque para confirmar.' });
  if (verbHits.length < 2) issues.push({ lvl: 'warn', msg: 'Abra os tópicos de experiência com verbos de ação.' });

  // 4. Clareza & Extensão (0-20)
  const wordCount = cv.split(/\s+/).filter(Boolean).length;
  const clarezaPts = wordCount >= 140 && wordCount <= 1150 ? 20 : 12;
  if (clarezaPts < 20) issues.push({ lvl: 'warn', msg: 'Ajuste a extensão do texto para manter leitura escaneável.' });

  // 5. Aderência à vaga (apenas quando há vaga)
  let jobTerms = [];
  let foundKw = [];
  let missingKw = [];
  let matchPercent = null;
  let total = Math.round(contatoPts + secaoPts + impactoPts + clarezaPts);

  if (hasJob) {
    jobTerms = extractJobTerms(job);
    foundKw = jobTerms.filter((t) => hasTerm(normCv, t));
    missingKw = jobTerms.filter((t) => !hasTerm(normCv, t));
    matchPercent = jobTerms.length ? Math.round((foundKw.length / jobTerms.length) * 100) : 0;

    if (missingKw.length > 0) {
      issues.push({ lvl: 'warn', msg: `Faltam ${missingKw.length} termo(s) da vaga no currículo.` });
    }
    // Combina prontidão estrutural (65%) + match real da vaga (35%)
    total = Math.round(total * 0.65 + matchPercent * 0.35);
  } else {
    issues.push({ lvl: 'ok', msg: 'Modo Auditoria Geral (sem vaga): nota mede prontidão ATS, sem chute de match.' });
  }

  const cvTerms = extractCvTerms(cv);
  const roleLabel = targetRole.trim() || 'Cargo não especificado';

  return {
    mode: hasJob ? 'com_vaga' : 'sem_vaga',
    modeLabel: hasJob ? 'Auditoria com Vaga' : 'Auditoria Geral (sem vaga)',
    scopeLabel: hasJob ? `Match vs. anúncio (${matchPercent}%)` : `Prontidão ATS • ${roleLabel}`,
    targetRole: roleLabel,
    total,
    wordCount,
    matchPercent,
    criteria: [
      ['Contato & Links', contatoPts, 25],
      ['Arquitetura', secaoPts, 25],
      ['Evidência & Impacto', Math.round(impactoPts), 30],
      ['Clareza & Extensão', clarezaPts, 20]
    ],
    foundKw,
    missingKw,
    cvTerms,
    issues
  };
}