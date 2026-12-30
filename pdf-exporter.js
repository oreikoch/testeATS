export function parseAiResponse(raw) {
  const cleaned = raw.replace(/```json|```/gi, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const obj = JSON.parse(match[0]);
      return {
        nome: (obj.nome || '').trim(),
        cargo: (obj.cargo || '').trim(),
        contato: (obj.contato || '').trim(),
        resumo: (obj.resumo || '').trim(),
        experiencia: (obj.experiencia || '').trim(),
        formacao: (obj.formacao || '').trim(),
        habilidades: (obj.habilidades || '').trim()
      };
    } catch (_) {
      // Cai para fallback de texto livre
    }
  }
  const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
  return {
    nome: lines[0] || '',
    cargo: lines[1] || '',
    contato: '',
    resumo: '',
    experiencia: cleaned,
    formacao: '',
    habilidades: ''
  };
}

export async function downloadPreviewAsPdf(element, nameInputValue) {
  const slug = (nameInputValue || 'curriculo')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  try {
    if (typeof window.html2pdf === 'function') {
      await window.html2pdf()
        .set({
          margin: 10,
          filename: `${slug || 'curriculo'}-ats.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2 },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        })
        .from(element)
        .save();
      return;
    }
  } catch (_) {
    // Fallback para impressão nativa
  }
  window.print();
}