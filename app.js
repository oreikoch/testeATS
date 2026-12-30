import { extractCvFromFile } from './pdf-reader.js';
import { analyzeCvModular } from './ats-engine.js';
import { buildDiagnosticPrompt } from './prompt-builder.js';
import { parseAiResponse, downloadPreviewAsPdf } from './pdf-exporter.js';

const el = {
  fileInput: document.getElementById('fileInput'),
  fileStatus: document.getElementById('fileStatus'),
  areaSelect: document.getElementById('areaSelect'),
  autoAnalyze: document.getElementById('autoAnalyze'),
  cvText: document.getElementById('cvText'),
  jobText: document.getElementById('jobText'),
  analyzeBtn: document.getElementById('analyzeBtn'),
  analyzeStatus: document.getElementById('analyzeStatus'),
  scoreCircle: document.getElementById('scoreCircle'),
  areaBadge: document.getElementById('areaBadge'),
  scoreTitle: document.getElementById('scoreTitle'),
  scoreSubtitle: document.getElementById('scoreSubtitle'),
  criteriaBars: document.getElementById('criteriaBars'),
  keywordBox: document.getElementById('keywordBox'),
  issuesBox: document.getElementById('issuesBox'),
  copyPromptBtn: document.getElementById('copyPromptBtn'),
  goBuilderBtn: document.getElementById('goBuilderBtn'),
  promptStatus: document.getElementById('promptStatus'),
  aiResponseInput: document.getElementById('aiResponseInput'),
  importAndPdfBtn: document.getElementById('importAndPdfBtn'),
  applyOnlyBtn: document.getElementById('applyOnlyBtn'),
  importStatus: document.getElementById('importStatus'),
  downloadPdfBtn: document.getElementById('downloadPdfBtn'),
  printPdfBtn: document.getElementById('printPdfBtn'),
  cvPreview: document.getElementById('cvPreview')
};

const builderFields = {
  nome: [document.getElementById('bName'), document.getElementById('pName'), 'Seu nome'],
  cargo: [document.getElementById('bRole'), document.getElementById('pRole'), 'Cargo desejado'],
  contato: [document.getElementById('bContact'), document.getElementById('pContact'), 'email@exemplo.com • (11) 99999-9999'],
  resumo: [document.getElementById('bSummary'), document.getElementById('pSummary'), ''],
  experiencia: [document.getElementById('bExp'), document.getElementById('pExp'), ''],
  formacao: [document.getElementById('bEdu'), document.getElementById('pEdu'), ''],
  habilidades: [document.getElementById('bSkills'), document.getElementById('pSkills'), '']
};

let lastAnalysis = null;

function setStatus(target, msg, type = '') {
  if (!target) return;
  target.textContent = msg;
  target.className = `status-msg ${type}`.trim();
}

function showTab(name) {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === name);
  });
  document.querySelectorAll('main > section').forEach((sec) => {
    sec.classList.toggle('hidden', sec.id !== `tab-${name}`);
  });
}

function readDomFallback() {
  return {
    score: el.scoreCircle.textContent.trim() || '--',
    areaLabel: el.areaBadge.textContent.replace(/^Área:\s*/i, '').trim() || 'Geral',
    criteria: [...el.criteriaBars.querySelectorAll('.bar-row')].map((row) => {
      const n = row.querySelector('strong')?.textContent.trim() || '';
      const v = row.querySelector('span')?.textContent.trim() || '';
      return `${n}: ${v}`;
    }),
    issues: [...el.issuesBox.querySelectorAll('.issue')].map((d) => d.textContent.trim()),
    missingKw: [...el.keywordBox.querySelectorAll('.pill.miss')].map((p) => p.textContent.trim())
  };
}

function runAnalysis(fromUpload = false) {
  const cv = el.cvText.value.trim();
  const job = el.jobText.value.trim();
  if (cv.length < 15) {
    if (!fromUpload) setStatus(el.analyzeStatus, 'Cole ou envie um currículo com pelo menos 15 caracteres.', 'err');
    return;
  }

  const analysis = analyzeCvModular({
    cv,
    job,
    areaOverride: el.areaSelect.value
  });
  lastAnalysis = analysis;

  el.scoreCircle.textContent = analysis.total;
  el.scoreCircle.style.borderColor =
    analysis.total >= 75 ? 'var(--good)' : analysis.total >= 50 ? 'var(--warn)' : 'var(--bad)';
  el.areaBadge.textContent = `Área: ${analysis.areaLabel}`;
  el.scoreTitle.textContent =
    analysis.total >= 75 ? 'Currículo forte para ATS 🎉' : 'Dá para melhorar — veja abaixo 👍';
  el.scoreSubtitle.textContent = `${analysis.wordCount} palavras analisadas.`;

  el.criteriaBars.innerHTML = analysis.criteria
    .map(([name, val]) => `
      <div class="bar-row">
        <strong>${name}</strong>
        <div class="bar-bg">
          <div class="bar-fill" style="width:${(val / 20) * 100}%;background:${val >= 15 ? 'var(--good)' : val >= 10 ? 'var(--warn)' : 'var(--bad)'}"></div>
        </div>
        <span>${val}/20</span>
      </div>
    `)
    .join('');

  if (job.length > 15) {
    el.keywordBox.innerHTML = `
      <strong>Encontradas:</strong> ${analysis.foundKw.map((k) => `<span class="pill hit">${k}</span>`).join('') || '—'}<br><br>
      <strong>Faltando:</strong> ${analysis.missingKw.map((k) => `<span class="pill miss">${k}</span>`).join('') || '—'}
    `;
  } else {
    el.keywordBox.innerHTML = `
      <p class="sub" style="margin:0 0 8px;">Nenhuma vaga foi colada na etapa 1. Sinais detectados para <strong>${analysis.areaLabel}</strong>:</p>
      ${analysis.areaSignalsFound.map((s) => `<span class="pill hit">${s}</span>`).join('') || '<span class="muted-sm">Nenhum termo específico detectado ainda.</span>'}
    `;
  }

  const issuesToShow = analysis.issues.length ? analysis.issues : [{ lvl: 'ok', msg: 'Estrutura bem completa!' }];
  el.issuesBox.innerHTML = issuesToShow.map((i) => `<div class="issue ${i.lvl}">${i.msg}</div>`).join('');

  setStatus(el.analyzeStatus, '', '');
  showTab('resultado');
}

function applyToBuilder(data) {
  Object.entries(builderFields).forEach(([key, [inp, out, fallback]]) => {
    const val = (data[key] || '').trim();
    inp.value = val;
    out.textContent = val || fallback;
  });
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => showTab(btn.dataset.tab));
});

el.fileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const result = await extractCvFromFile(file, (msg) => setStatus(el.fileStatus, msg));
    el.cvText.value = result.text;
    setStatus(el.fileStatus, `Pronto! Extraímos ${result.pages} página(s) de "${file.name}".`, 'ok');
    if (el.autoAnalyze.checked) runAnalysis(true);
  } catch (err) {
    setStatus(el.fileStatus, err.message || 'Erro ao ler o arquivo.', 'err');
  }
});

el.analyzeBtn.addEventListener('click', () => runAnalysis(false));
el.goBuilderBtn.addEventListener('click', () => showTab('construtor'));

el.copyPromptBtn.addEventListener('click', async () => {
  const cv = el.cvText.value.trim();
  if (cv.length < 15) {
    setStatus(el.promptStatus, 'Cole ou envie o currículo na etapa 1 primeiro.', 'err');
    return;
  }
  const prompt = buildDiagnosticPrompt({
    cv,
    job: el.jobText.value,
    analysis: lastAnalysis,
    domFallback: readDomFallback()
  });
  await navigator.clipboard.writeText(prompt);
  setStatus(el.promptStatus, 'Prompt com diagnóstico copiado! Cole na IA e traga a resposta para o campo 2.', 'ok');
});

el.applyOnlyBtn.addEventListener('click', () => {
  const raw = el.aiResponseInput.value.trim();
  if (!raw) return setStatus(el.importStatus, 'Cole a resposta da IA primeiro.', 'err');
  applyToBuilder(parseAiResponse(raw));
  setStatus(el.importStatus, 'Aplicado no Construtor! Confira na aba 3.', 'ok');
  showTab('construtor');
});

el.importAndPdfBtn.addEventListener('click', async () => {
  const raw = el.aiResponseInput.value.trim();
  if (!raw) return setStatus(el.importStatus, 'Cole a resposta da IA primeiro.', 'err');
  const parsed = parseAiResponse(raw);
  applyToBuilder(parsed);
  showTab('construtor');
  setStatus(el.importStatus, 'Gerando PDF...', 'ok');
  await downloadPreviewAsPdf(el.cvPreview, builderFields.nome[0].value);
});

el.downloadPdfBtn.addEventListener('click', () => {
  downloadPreviewAsPdf(el.cvPreview, builderFields.nome[0].value);
});

el.printPdfBtn.addEventListener('click', () => window.print());

Object.values(builderFields).forEach(([inp, out, fallback]) => {
  inp.addEventListener('input', () => {
    out.textContent = inp.value || fallback;
  });
});

window.addEventListener('error', (ev) => {
  setStatus(el.analyzeStatus, `Erro no navegador: ${ev.message || 'verifique o console.'}`, 'err');
});