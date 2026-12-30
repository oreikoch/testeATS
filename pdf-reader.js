const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const PDFJS_FALLBACK = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';

function ensurePdfJs() {
  return new Promise((resolve, reject) => {
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      return resolve(window.pdfjsLib);
    }
    const script = document.createElement('script');
    script.src = PDFJS_FALLBACK;
    script.onload = () => {
      if (!window.pdfjsLib) return reject(new Error('PDF.js indisponível.'));
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
      resolve(window.pdfjsLib);
    };
    script.onerror = () => reject(new Error('Falha ao carregar leitor de PDF.'));
    document.head.appendChild(script);
  });
}

export async function extractCvFromFile(file, onProgress) {
  const nameLower = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || nameLower.endsWith('.pdf');
  const isText = file.type.startsWith('text/') || nameLower.endsWith('.txt') || nameLower.endsWith('.md');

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
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;

  let fullText = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items.map((item) => item.str || '').join(' ');
    fullText += `\n--- Página ${p} ---\n${pageText.replace(/\s+/g, ' ').trim()}\n`;
  }

  const cleaned = fullText.trim();
  const plainOnly = cleaned.replace(/---\s*Página\s*\d+\s*---/g, '').trim();
  if (plainOnly.length < 20) {
    throw new Error('Esse PDF parece ser imagem/escaneado (sem texto selecionável). Cole o texto abaixo.');
  }

  return { text: cleaned, pages: pdf.numPages, type: 'pdf' };
}