const PDFJS_MAIN_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFJS_WORKERS = [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'
];

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Falha ao carregar ${src}`));
    document.head.appendChild(s);
  });
}

async function ensurePdfJs() {
  if (!window.pdfjsLib) {
    await loadScript(PDFJS_MAIN_CDN);
  }
  if (!window.pdfjsLib) {
    throw new Error('Biblioteca PDF.js não carregou.');
  }
  return window.pdfjsLib;
}

async function openPdfWithWorkerFallback(pdfjsLib, data) {
  for (const workerUrl of PDFJS_WORKERS) {
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
      return await pdfjsLib.getDocument({ data }).promise;
    } catch (_) {
      // Tenta o próximo worker
    }
  }
  // Último recurso: desativa worker se o navegador bloquear scripts externos de worker
  pdfjsLib.GlobalWorkerOptions.workerSrc = '';
  return pdfjsLib.getDocument({ data, disableWorker: true }).promise;
}

export async function extractCvFromFile(file, onProgress) {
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

  onProgress?.(`Lendo PDF "${file.name}"...`);
  const pdfjsLib = await ensurePdfJs();
  const buffer = await file.arrayBuffer();
  const pdf = await openPdfWithWorkerFallback(pdfjsLib, new Uint8Array(buffer));

  let fullText = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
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
      'Esse PDF não tem texto selecionável (provavelmente imagem/escaneado). Cole o texto do currículo abaixo.'
    );
  }

  return { text: cleaned, pages: pdf.numPages, type: 'pdf' };
}