const AREA_PACKS = {
  marketing: {
    label: 'Marketing & Conteúdo',
    verbs: ['lancei', 'escalei', 'otimizei', 'converti', 'posicionei', 'liderei', 'reduzi', 'criei'],
    signals: ['seo', 'funil', 'conversão', 'cac', 'ltv', 'roi', 'roas', 'crm', 'mídia paga', 'branding'],
    tip: 'Cite canais, funil ou impacto em leads/receita sem inventar números.'
  },
  tech: {
    label: 'Tecnologia & Dados',
    verbs: ['arquitetei', 'refatorei', 'automatizei', 'reduzi', 'entreguei', 'escalei', 'integrei', 'otimizei'],
    signals: ['api', 'sql', 'cloud', 'docker', 'ci/cd', 'latência', 'testes', 'git', 'dashboard'],
    tip: 'Destaque stack, integrações e ganhos de performance ou estabilidade.'
  },
  vendas: {
    label: 'Comercial & CS',
    verbs: ['negociei', 'fechei', 'expansão', 'retive', 'prospektei', 'prospectei', 'superi', 'bati', 'reduzi'],
    signals: ['crm', 'churn', 'ticket médio', 'meta', 'pipeline', 'renovação', 'negociação', 'nps'],
    tip: 'Mostre ciclo de venda, retenção ou metas atingidas com contexto real.'
  },
  operacoes: {
    label: 'Operações, RH & Adm',
    verbs: ['estruturei', 'padronizei', 'reduzi', 'coordenei', 'treinei', 'implantei', 'otimizei'],
    signals: ['sla', 'processos', 'indicadores', 'auditoria', 'onboarding', 'compliance', 'orçamento'],
    tip: 'Evidencie SLA, redução de retrabalho ou organização de rotinas.'
  },
  geral: {
    label: 'Geral',
    verbs: ['liderei', 'estruturei', 'melhorei', 'reduzi', 'coordenei', 'implantei', 'entreguei'],
    signals: ['resultados', 'projetos', 'equipe', 'indicadores', 'clientes', 'processos'],
    tip: 'Conecte cada função ao problema resolvido e ao impacto prático.'
  }
};

const STOP_WORDS = new Set([
  'para', 'com', 'que', 'uma', 'por', 'dos', 'das', 'nas', 'nos', 'sobre', 'como',
  'mais', 'menos', 'pelo', 'pela', 'seus', 'suas', 'isso', 'esta', 'este', 'essa',
  'esse', 'ser', 'ter', 'foi', 'são', 'entre', 'até', 'sem', 'muito', 'pode', 'todo', 'toda'
]);

export function detectArea(text) {
  const t = text.toLowerCase();
  const scores = Object.entries(AREA_PACKS).map(([key, pack]) => {
    if (key === 'geral') return [key, 0];
    const hits = pack.signals.reduce((acc, s) => acc + (t.includes(s) ? 1 : 0), 0);
    return [key, hits];
  });
  scores.sort((a, b) => b[1] - a[1]);
  return scores[0][1] >= 2 ? scores[0][0] : 'geral';
}

export function analyzeCvModular({ cv, job = '', areaOverride = 'auto' }) {
  const areaKey = areaOverride === 'auto' ? detectArea(`${cv} ${job}`) : areaOverride;
  const pack = AREA_PACKS[areaKey] || AREA_PACKS.geral;
  const lower = cv.toLowerCase();
  const issues = [];

  // 1. Estrutura (0-20)
  let estrutura = 0;
  const hasEmail = /[\w.-]+@[\w.-]+\.\w+/.test(cv);
  const hasPhone = /\d{4,5}[-\s]?\d{4}/.test(cv);
  const hasExp = /experi[êe]ncia|profissional|hist[óo]rico/.test(lower);
  const hasEdu = /forma[çc][ãa]o|educa[çc][ãa]o|gradua[çc][ãa]o/.test(lower);
  const hasSkills = /habilidades|compet[êe]ncias|ferramentas|skills/.test(lower);

  if (hasEmail) estrutura += 4; else issues.push({ lvl: 'bad', msg: 'Adicione um e-mail profissional no topo.' });
  if (hasPhone) estrutura += 4; else issues.push({ lvl: 'warn', msg: 'Inclua telefone ou WhatsApp para facilitar o contato.' });
  if (hasExp) estrutura += 4; else issues.push({ lvl: 'bad', msg: 'Falta uma seção clara de Experiência.' });
  if (hasEdu) estrutura += 4; else issues.push({ lvl: 'warn', msg: 'Falta uma seção clara de Formação.' });
  if (hasSkills) estrutura += 4; else issues.push({ lvl: 'warn', msg: 'Inclua Habilidades ou Ferramentas para leitura ATS.' });

  // 2. Resultados & Verbos da área (0-20)
  const metricsCount = (cv.match(/\b\d+([.,]\d+)?%|\bR\$\s?\d+|\b\d+\s?(anos|meses|clientes|projetos|leads|x)\b/gi) || []).length;
  const verbHits = pack.verbs.filter((v) => lower.includes(v));
  const resultados = Math.min(20, Math.min(10, metricsCount * 2.5) + Math.min(10, verbHits.length * 2.5));

  if (metricsCount < 2) issues.push({ lvl: 'warn', msg: `Poucas métricas visíveis. ${pack.tip}` });
  if (verbHits.length < 2) {
    issues.push({ lvl: 'warn', msg: `Reforce verbos de ação de ${pack.label} (ex.: ${pack.verbs.slice(0, 4).join(', ')}).` });
  }

  // 3. Palavras-chave da vaga / sinais da área (0-20)
  let palavras = 12;
  let foundKw = [];
  let missingKw = [];
  const areaSignalsFound = pack.signals.filter((s) => lower.includes(s));

  if (job.trim().length > 15) {
    const words = [...new Set((job.toLowerCase().match(/[a-záàâãéèêíïóôõöúçñ]{4,}/g) || [])
      .filter((w) => !STOP_WORDS.has(w)))].slice(0, 18);
    foundKw = words.filter((w) => lower.includes(w));
    missingKw = words.filter((w) => !lower.includes(w));
    palavras = words.length ? Math.round((foundKw.length / words.length) * 20) : 12;
    if (missingKw.length > 0) {
      issues.push({ lvl: 'warn', msg: `Faltam ${missingKw.length} termo(s) da vaga no currículo.` });
    }
  } else {
    palavras = Math.min(20, Math.round((areaSignalsFound.length / 4) * 20));
    issues.push({ lvl: 'ok', msg: 'Dica extra: cole a vaga na etapa 1 para comparar termos exatos.' });
  }

  // 4. Resumo (0-20)
  const resumo = /resumo|objetivo|sobre mim|perfil/.test(lower) ? (cv.length > 350 ? 20 : 14) : 8;
  if (resumo < 18) issues.push({ lvl: 'warn', msg: 'Adicione um resumo curto de 2–3 linhas no topo.' });

  // 5. Formatação / Tamanho (0-20)
  const wordCount = cv.split(/\s+/).filter(Boolean).length;
  const formatacao = wordCount >= 140 && wordCount <= 1050 ? 20 : 12;
  if (formatacao < 20) issues.push({ lvl: 'warn', msg: 'Ajuste o tamanho do texto para manter leitura escaneável.' });

  const total = Math.round(estrutura + resultados + palavras + resumo + formatacao);
  const criteria = [
    ['Estrutura', estrutura],
    ['Resultados', Math.round(resultados)],
    ['Palavras-chave', palavras],
    ['Resumo', resumo],
    ['Formatação', formatacao]
  ];

  return {
    areaKey,
    areaLabel: pack.label,
    total,
    wordCount,
    criteria,
    foundKw,
    missingKw,
    areaSignalsFound,
    issues
  };
}