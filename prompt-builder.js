export function buildAuditPrompt({ cv, job, targetRole, audit, domFallback }) {
  const isComVaga = audit ? audit.mode === 'com_vaga' : Boolean(job && job.trim().length >= 25);
  const score = audit?.total ?? domFallback?.score ?? '--';
  const role = (targetRole || audit?.targetRole || '').trim() || 'definido no próprio currículo';

  const criteriaText =
    (audit?.criteria?.map(([n, v, max]) => `${n}: ${v}/${max}`) || domFallback?.criteria || []).join(' | ') ||
    'não calculados';

  const rawIssues = (audit?.issues?.map((i) => i.msg) || domFallback?.issues || []).filter(
    (msg) => !msg.toLowerCase().includes('modo auditoria geral')
  );

  const issuesBlock = rawIssues.length
    ? rawIssues.map((m) => `- ${m}`).join('\n')
    : '- Rever clareza, estrutura ATS e verbos de ação.';

  const modeInstruction = isComVaga
    ? `MODO: Otimização para vaga específica.
VAGA:
${job.trim()}
Termos da vaga que combinam com o histórico real do candidato (use apenas se já existirem ou forem comprováveis no CV): ${(audit?.missingKw || domFallback?.missingKw || []).join(', ') || 'nenhum'}.`
    : `MODO: Currículo-mestre ATS-ready (sem vaga colada).
Direcione o título e o resumo para: ${role}.
Termos recorrentes do próprio CV: ${(audit?.cvTerms || []).join(', ') || 'extrair do texto'}.
NÃO invente requisitos de vaga inexistente.`;

  return `É um auditor sénior de ATS e recrutamento. Reescreva o currículo abaixo em português claro, direto e otimizado para sistemas ATS, usando EXCLUSIVAMENTE os dados reais fornecidos.

Auditoria objetiva do CV atual:
- Score de prontidão: ${score}/100 (${criteriaText})
- Pontos identificados:
${issuesBlock}

${modeInstruction}

Regras obrigatórias:
1. NÃO invente empresas, cargos, datas, cursos, métricas ou resultados que não estejam no currículo.
2. NÃO use "[PREENCHER DADO]" nem espaços reservados a pedir que o utilizador preencha campos em falta. Reorganize e valorize apenas o que já existe no texto.
3. Estrutura ATS: uma coluna, sem tabelas complexas, sem ícones/gráficos, títulos claros (Resumo, Experiência Profissional, Formação Académica, Habilidades e Ferramentas) e verbos de ação.
4. Entregável final: crie um ficheiro em PDF pronto para descarregar seguindo exatamente esta reescrita e este prompt. Se a plataforma não anexar PDF automaticamente, entregue o texto final limpo no mesmo formato para gerar o PDF sem perder nada.

CURRÍCULO ORIGINAL:
${cv}`;
}

export function buildDiagnosticPrompt(params = {}) {
  return buildAuditPrompt({
    cv: params.cv || '',
    job: params.job || '',
    targetRole: params.targetRole || '',
    audit: params.audit || null,
    domFallback: params.domFallback || {
      score: params.score ?? '--',
      criteria: params.criteria || [],
      issues: params.issues || [],
      missingKw: params.missingKw || []
    }
  });
}
