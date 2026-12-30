export function buildAuditPrompt({ cv, job, targetRole, audit, domFallback }) {
  const isComVaga = audit ? audit.mode === 'com_vaga' : Boolean(job && job.trim().length >= 25);
  const score = audit?.total ?? domFallback?.score ?? '--';
  const role = (targetRole || audit?.targetRole || '').trim() || 'definido no próprio currículo';

  const criteriaText = (audit?.criteria?.map(([n, v, max]) => `${n}: ${v}/${max}`) || domFallback?.criteria || []).join(' | ') || 'não calculados';
  const rawIssues = (audit?.issues?.map((i) => i.msg) || domFallback?.issues || [])
    .filter((msg) => !msg.toLowerCase().includes('modo auditoria geral'));

  const issuesBlock = rawIssues.length
    ? rawIssues.map((m) => `- ${m}`).join('\n')
    : '- Revisar clareza, estrutura ATS e verbos de ação.';

  const modeInstruction = isComVaga
    ? `MODO: Otimização para vaga específica.
VAGA:
${job.trim()}
Termos da vaga ausentes no CV (use apenas se forem verdadeiros para o candidato): ${(audit?.missingKw || domFallback?.missingKw || []).join(', ') || 'nenhum'}.`
    : `MODO: Currículo-mestre (ATS-ready, sem vaga colada).
Direcione o título e o resumo para: ${role}.
Termos recorrentes do próprio CV: ${(audit?.cvTerms || []).join(', ') || 'extrair do texto'}.
NÃO invente requisitos de vaga inexistente.`;

  return `Você é um auditor sênior de ATS e recrutamento. Reescreva o currículo abaixo em português claro, direto e escaneável, SEM comentários extras e SEM perguntas.

Auditoria objetiva do CV atual:
- Score de prontidão: ${score}/100 (${criteriaText})
- Pontos identificados:
${issuesBlock}

${modeInstruction}

Regras anti-alucinação e qualidade:
1. NUNCA invente empresas, cargos, datas, certificações ou métricas.
2. Use [PREENCHER DADO] no máximo 2 a 4 vezes no total (apenas onde uma métrica faria diferença real); não repita em todo bullet.
3. Em "experiencia", organize cada cargo assim: EMPRESA | Cidade/UF — Cargo (Período) seguido de 3 a 4 bullets curtos com "• ".
4. Mantenha "habilidades" conciso (ferramentas e competências separadas por " • ").
5. Responda APENAS com JSON válido neste formato exato:
{"nome":"","cargo":"","contato":"","resumo":"","experiencia":"","formacao":"","habilidades":""}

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
