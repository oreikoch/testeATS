function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function normalizeRawAiText(raw) {
  return decodeHtmlEntities(String(raw || ''))
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/\\+(?=\r?\n)/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

function cleanFieldValue(val) {
  return decodeHtmlEntities(String(val || ''))
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, ' ')
    .replace(/\\"/g, '"')
    .replace(/\\\//g, '/')
    .replace(/\\([@._+-])/g, '$1')
    .replace(/\\([a-zA-Z0-9_-])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function tryParseJsonLoose(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;

  const slice = text.slice(start, end + 1);
  const candidates = [
    slice,
    slice.replace(/,\s*([}\]])/g, '$1'),
    slice
      .replace(/\\n/g, '\n')
      .replace(/\n/g, '\\n')
      .replace(/,\s*([}\]])/g, '$1')
  ];

  for (const cand of candidates) {
    try {
      const parsed = JSON.parse(cand);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (_) {
      // tenta próximo candidato
    }
  }
  return null;
}

function extractFieldsByKeyRegex(text) {
  const keys = ['nome', 'cargo', 'contato', 'resumo', 'experiencia', 'formacao', 'habilidades'];
  const result = {};

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const nextKeys = keys.slice(i + 1).join('|');
    const endLookahead = nextKeys
      ? `(?=,?\\s*"(?:${nextKeys})"\\s*:|\\s*}\\s*$)`
      : `(?=\\s*}\\s*$)`;

    const re = new RegExp(`"${key}"\\s*:\\s*"([\\s\\S]*?)"\\s*${endLookahead}`, 'i');
    const match = text.match(re);
    result[key] = match ? cleanFieldValue(match[1]) : '';
  }

  return result;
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
  const normalized = normalizeRawAiText(raw);
  const parsed = tryParseJsonLoose(normalized);

  if (parsed) {
    return {
      nome: cleanFieldValue(parsed.nome),
      cargo: cleanFieldValue(parsed.cargo),
      contato: cleanFieldValue(parsed.contato),
      resumo: cleanFieldValue(parsed.resumo),
      experiencia: cleanFieldValue(parsed.experiencia),
      formacao: cleanFieldValue(parsed.formacao),
      habilidades: cleanFieldValue(parsed.habilidades)
    };
  }

  if (/"nome"\s*:|"resumo"\s*:|"experiencia"\s*:/i.test(normalized)) {
    const byKey = extractFieldsByKeyRegex(normalized);
    if (Object.values(byKey).some(Boolean)) return byKey;
  }

  return {
    nome: '',
    cargo: '',
    contato: '',
    resumo: extractSection(normalized, ['resumo', 'objetivo', 'perfil']),
    experiencia: extractSection(normalized, ['experi[eê]ncia(?: profissional)?', 'hist[oó]rico']),
    formacao: extractSection(normalized, ['forma[cç][aã]o(?: acad[eê]mica)?', 'educa[cç][aã]o']),
    habilidades: extractSection(normalized, ['habilidades(?: e ferramentas)?', 'compet[eê]ncias', 'ferramentas']) || normalized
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
    const stage = document.createElement('div');
    stage.style.position = 'fixed';
    stage.style.left = '-10000px';
    stage.style.top = '0';
    stage.style.width = '794px';
    stage.style.background = '#ffffff';

    const clone = previewElement.cloneNode(true);
    clone.style.width = '794px';
    clone.style.maxWidth = '794px';
    clone.style.margin = '0';
    clone.style.padding = '24px 28px';
    clone.style.border = 'none';
    clone.style.borderRadius = '0';
    clone.style.boxShadow = 'none';
    clone.style.background = '#ffffff';

    stage.appendChild(clone);
    document.body.appendChild(stage);

    try {
      await window.html2pdf()
        .set({
          margin: [10, 10, 10, 10],
          filename: `${safeName}.pdf`,
          image: { type: 'jpeg', quality: 0.96 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            logging: false,
            scrollX: 0,
            scrollY: 0,
            windowWidth: 794
          },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak: { mode: ['css', 'legacy'] }
        })
        .from(clone)
        .save();
      return;
    } finally {
      stage.remove();
    }
  }

  window.print();
}
