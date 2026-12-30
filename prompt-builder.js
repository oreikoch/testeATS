export function buildDiagnosticPrompt({ cv, job, analysis, domFallback }) {
  const score = analysis?.total ?? domFallback.score;
  const areaLabel = analysis?.areaLabel ?? domFallback.areaLabel;
  const criteriaList = (analysis?.criteria?.map(([n, v]) => `${n}: ${v}/20`) || domFallback.criteria).join(' | ') || 'não calculados';
  const missingKw = analysis?.missingKw?.length ? analysis.missingKw : domFallback.missingKw;
  const signals = analysis?.areaSignalsFound?.length ? analysis.areaSignalsFound.join(', ') : 'termos principais da área';

  const rawIssues = (analysis?.issues?.map((i) => i.msg) || domFallback.issues)
    .filter((msg) => !msg.toLowerCase().includes('dica extra: cole a vaga'));

  const jobBlock = job?.trim()
    ? job.trim()
    : `Não informada — otimize para o cargo principal e aderência ATS em ${areaLabel}.`;

  const diagBlock = rawIssues.length
    ? rawIssues.map((m) => `- ${m}`).join('\n')
    : '- Corrigir verbos de ação, clareza e aderência ATS.';

  const kwLine = missingKw.length
    ? missingKw.join(', ')
    : `nenhuma listada (priorize sinais de ${areaLabel}: ${signals})`;

  return `Você é um especialista em ATS e recrutamento. Reescreva o currículo abaixo em português natural, corrigindo TODOS os pontos do diagnóstico, SEM fazer perguntas, SEM pedir confirmação e SEM comentários extras.

Diagnóstico atual do CV:
- Área detectada/selecionada: ${areaLabel}
- Nota ATS: ${score}/100 (${criteriaList})
- Pontos a corrigir:
${diagBlock}
- Palavras-chave faltantes para encaixar com naturalidade: ${kwLine}

Regras obrigatórias:
1. Não invente métricas, cargos, empresas ou datas que não estejam no currículo.
2. Abra os tópicos de experiência com verbos de ação fortes e preserve números reais.
3. Estrutura simples, sem colunas, tabelas complexas ou gráficos.
4. Responda APENAS com um JSON válido neste formato exato:
{"nome":"","cargo":"","contato":"","resumo":"","experiencia":"","formacao":"","habilidades":""}

VAGA:
${jobBlock}

CURRÍCULO:
${cv}`;
}