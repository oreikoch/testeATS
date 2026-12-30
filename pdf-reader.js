const PDFJS_SOURCES = [
  {
    lib: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
  },
  {
    lib: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
    worker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'
  }
];

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = [...document.scripts].find((s) => s.src === src);
    if (existing && window.pdfjsLib) return resolve(window.pdfjsLib);

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => (window.pdfjsLib ? resolve(window.pdfjsLib) : reject(new Error('pdfjsLib ausente')));
    script.onerror = () => reject(new Error(`bloqueado/falhou: ${src}`));
    document.head.appendChild(script);
  });
}

async function getPdfDocument(bytes, onProgress) {
  const errors = [];

  for (const src of PDFJS_SOURCES) {
    try {
      onProgress?.('Carregando leitor de PDF...');
      const pdfjsLib = window.pdfjsLib || (await loadScript(src.lib));
      pdfjsLib.GlobalWorkerOptions.workerSrc = src.worker;
      return await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
    } catch (err) {
      errors.push(err?.message || String(err));
    }
  }

  if (window.pdfjsLib) {
    try {
      onProgress?.('Tentando leitura sem worker...');
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = '';
      return await window.pdfjsLib.getDocument({
        data: bytes.slice(0),
        disableWorker: true,
        isEvalSupported: false
      }).promise;
    } catch (err) {
      errors.push(`sem-worker: ${err?.message || String(err)}`);
    }
  }

  throw new Error(`Não foi possível abrir o PDF (${errors.join(' | ')})`);
}

export async function extractCvFromFile(file, onProgress) {
  if (!file) throw new Error('Nenhum arquivo selecionado.');

  const nameLower = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || nameLower.endsWith('.pdf');
  const isText =
    file.type.startsWith('text/') ||
    nameLower.endsWith('.txt') ||
    nameLower.endsWith('.md');

  if (!isPdf && !isText) {
    throw new Error('Formato não suportado. Envie PDF, TXT ou MD.');
  }

  if (!isPdf) {
    const text = await file.text();
    return { text, pages: 1, type: 'text' };
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Confirma assinatura mínima de PDF (%PDF-)
  const header = String.fromCharCode(...bytes.slice(0, 5));
  if (header !== '%PDF-') {
    throw new Error('O arquivo selecionado não parece ser um PDF válido.');
  }

  const pdf = await getPdfDocument(bytes, onProgress);

  let fullText = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    onProgress?.(`Extraindo página ${p} de ${pdf.numPages}...`);
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => (typeof item.str === 'string' ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (pageText) {
      fullText += `\n--- Página ${p} ---\n${pageText}\n`;
    }
  }

  const cleaned = fullText.trim();
  const plainOnly = cleaned.replace(/---\s*Página\s*\d+\s*---/g, '').trim();

  if (plainOnly.length < 20) {
    throw new Error(
      'PDF sem camada de texto (provavelmente imagem/Canva exportado como imagem). Cole o texto abaixo.'
    );
  }

  return { text: cleaned, pages: pdf.numPages, type: 'pdf' };
}
