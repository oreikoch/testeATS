function stripCodeFences(raw) {
  return String(raw || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function extractSection(text, labels) {
  const pattern = new RegExp(
    `(?:^|\\n)\\s*(?:${labels.join('|')})\\s*:?\\s*\\n([\\s\\S]*?)(?=\\n\\s*(?:resumo|objetivo|perfil|experi[eê]ncia|forma[cç][aã]o|educa[cç][aã]o|habilidades|compet[eê]ncias|ferramentas)\\s*:?\\s*\\n|$)`,
    'i'
  );
  const match = text.match(pattern);
  return match ? match[1].trim() : '';
}

export function parseAiResponse(raw) {
  const cleaned = stripCodeFences(raw);
  const jsonStart = cleaned.indexOf('{');
  const jsonEnd = cleaned.lastIndexOf('}');

  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));
      return {
        nome: String(parsed.nome || '').trim(),
        cargo: String(parsed.cargo || '').trim(),
        contato: String(parsed.contato || '').trim(),
        resumo: String(parsed.resumo || '').trim(),
        experiencia: String(parsed.experiencia || '').trim(),
        formacao: String(parsed.formacao || '').trim(),
        habilidades: String(parsed.habilidades || '').trim()
      };
    } catch (_) {
      // Cai para extração textual abaixo
    }
  }

  return {
    nome: '',
    cargo: '',
    contato: '',
    resumo: extractSection(cleaned, ['resumo', 'objetivo', 'perfil']),
    experiencia: extractSection(cleaned, ['experi[eê]ncia(?: profissional)?', 'hist[oó]rico']),
    formacao: extractSection(cleaned, ['forma[cç][aã]o(?: acad[eê]mica)?', 'educa[cç][aã]o']),
    habilidades: extractSection(cleaned, ['habilidades(?: e ferramentas)?', 'compet[eê]ncias', 'ferramentas']) || cleaned
  };
}

export async function downloadPreviewAsPdf(previewElement, candidateName = '') {
  if (!previewElement) throw new Error('Prévia do currículo não encontrada.');

  const safeName = (candidateName || 'curriculo-ats')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'curriculo-ats';

  if (typeof window.html2pdf === 'function') {
    await window.html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename: `${safeName}.pdf`,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      })
      .from(previewElement)
      .save();
    return;
  }

  window.print();
}