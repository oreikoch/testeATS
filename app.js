import { extractCvFromFile } from './pdf-reader.js';
import { analyzeCvFiel } from './ats-engine.js';
import { buildAuditPrompt } from './prompt-builder.js';
import { parseAiResponse, downloadPreviewAsPdf } from './pdf-exporter.js';

const el = {
  fileInput: document.getElementById('fileInput'),
  fileStatus: document.getElementById('fileStatus'),
  targetRoleInput: document.getElementById('targetRoleInput'),
  autoAnalyze: document.getElementById('autoAnalyze'),
  cvText: document.getElementById('cvText'),
  jobText: document.getElementById('jobText'),
  analyzeBtn: document.getElementById('analyzeBtn'),
  analyzeStatus: document.getElementById('analyzeStatus'),
  scoreCircle: document.getElementById('scoreCircle'),
  modeBadge: document.getElementById('modeBadge'),
  scopeBadge: document.getElementById('scopeBadge'),
  scoreTitle: document.getElementById('scoreTitle'),
  scoreSubtitle: document.getElementById('scoreSubtitle'),
  criteriaBars: document.getElementById('criteriaBars'),
  keywordTitle: document.getElementById('keywordTitle'),
  keywordBox: document.getElementById('keywordBox'),
  issuesBox: document.getElementById('issuesBox'),
  copyPromptBtn: document.getElementById('copyPromptBtn'),
  goBuilderBtn: document.getElementById('goBuilderBtn'),
  promptStatus: document.getElementById('promptStatus'),
  aiResponseInput: document.getElementById('aiResponseInput'),
  importAndPdfBtn: document.getElementById('importAndPdfBtn'),
  applyOnlyBtn: document.getElementById('applyOnlyBtn'),
  importStatus: document.getElementById('importStatus'),
  placeholderAlert: document.getElementById('placeholderAlert'),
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

let lastAudit = null;

function setStatus(target, msg, type = '') {
  if (!target) return;
  target.textContent = msg;
  target.className = `status-msg ${type}`.trim();
}

function showTab(name) {
  document.querySelectorAll('.tab-btn').forEach((btn) =>
    btn.classList.toggle('active', btn.dataset.tab === name)
  );
  document.querySelectorAll('main > section').forEach((sec) =>
    sec.classList.toggle('hidden', sec.id !== `tab-${name}`)
  );
}

function checkPlaceholders() {
  if (!el.placeholderAlert) return;
  const combined = Object.values(builderFields)
    .map(([inp]) => inp?.value ?? '')
    .join('\n');
  const matches = combined.match(/\[PREENCHER DADO\]/gi) || [];
  if (matches.length > 0) {
    el.placeholderAlert.textContent = `Atenção: existem ${matches.length} marcação(ões) [PREENCHER DADO] no currículo. Revise antes de enviar para recrutadores.`;
    el.placeholderAlert.classList.remove('hidden');
  } else {
    el.placeholderAlert.classList.add('hidden');
  }
}

function readDomFallback() {
  return {
    score: el.scoreCircle?.textContent?.trim() || '--',
    criteria: [...(el.criteriaBars?.querySelectorAll('.bar-row') ?? [])].map((row) => {
      const n = row.querySelector('strong')?.textContent?.trim() || '';
      const v = row.querySelector('span')?.textContent?.trim() || '';
      return `${n}: ${v}`;
    }),
    issues: [...(el.issuesBox?.querySelectorAll('.issue') ?? [])].map((d) => d.textContent.trim()),
    missingKw: [...(el.keywordBox?.querySelectorAll('.pill.miss') ?? [])].map((p) => p.textContent.trim())
  };
}

function runAnalysis(fromUpload = false) {
  const cv = (el.cvText?.value ?? '').trim();
  const job = (el.jobText?.value ?? '').trim();
  const targetRole = (el.targetRoleInput?.value ?? '').trim();

  if (cv.length < 15) {
    if (!fromUpload) setStatus(el.analyzeStatus, 'Cole ou envie um currículo com pelo menos 15 caracteres.', 'err');
    return;
  }

  const audit = analyzeCvFiel({ cv, job, targetRole });
  lastAudit = audit;

  if (el.scoreCircle) {
    el.scoreCircle.textContent = audit.total;
    el.scoreCircle.style.borderColor =
      audit.total >= 75 ? 'var(--good)' : audit.total >= 50 ? 'var(--warn)' : 'var(--bad)';
  }
  if (el.modeBadge) el.modeBadge.textContent = `Modo: ${audit.modeLabel}`;
  if (el.scopeBadge) el.scopeBadge.textContent = audit.scopeLabel;
  if (el.scoreTitle) {
    el.scoreTitle.textContent =
      audit.total >= 75 ? 'Base sólida para ATS 🎉' : 'Há pontos objetivos para fortalecer 👍';
  }
  if (el.scoreSubtitle) el.scoreSubtitle.textContent = `${audit.wordCount} palavras analisadas.`;

  if (el.criteriaBars) {
    el.criteriaBars.innerHTML = audit.criteria
      .map(([name, val, max]) => {
        const pct = Math.round((val / max) * 100);
        const color = pct >= 75 ? 'var(--good)' : pct >= 50 ? 'var(--warn)' : 'var(--bad)';
        return `
          <div class="bar-row">
            <strong>${name}</strong>
            <div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div>
            <span>${val}/${max}</span>
          </div>
        `;
      })
      .join('');
  }

  if (el.keywordTitle && el.keywordBox) {
    if (audit.mode === 'com_vaga') {
      el.keywordTitle.textContent = 'Aderência à vaga (n-gramas e termos)';
      el.keywordBox.innerHTML = `
        <strong>Presentes no CV (${audit.foundKw.length}):</strong> ${audit.foundKw.map((k) => `<span class="pill hit">${k}</span>`).join('') || '—'}<br><br>
        <strong>Ausentes no CV (${audit.missingKw.length}):</strong> ${audit.missingKw.map((k) => `<span class="pill miss">${k}</span>`).join('') || '—'}
      `;
    } else {
      el.keywordTitle.textContent = 'Termos recorrentes do seu próprio CV (sem vaga)';
      el.keywordBox.innerHTML = `
        <p class="sub" style="margin:0 0 8px;">Sem anúncio colado, não calculamos match falso. Estes são os termos mais repetidos no texto:</p>
        ${audit.cvTerms.map((t) => `<span class="pill hit">${t}</span>`).join('') || '<span class="muted-sm">Pouca repetição detectada.</span>'}
      `;
    }
  }

  if (el.issuesBox) {
    const issuesToShow = audit.issues.length ? audit.issues : [{ lvl: 'ok', msg: 'Estrutura e evidências consistentes.' }];
    el.issuesBox.innerHTML = issuesToShow.map((i) => `<div class="issue ${i.lvl}">${i.msg}</div>`).join('');
  }

  setStatus(el.analyzeStatus, '', '');
  showTab('resultado');
}

function applyToBuilder(data) {
  Object.values(builderFields).forEach(([inp, out, fallback]) => {
    const key = inp?.id;
    const mapKey = {
      bName: 'nome',
      bRole: 'cargo',
      bContact: 'contato',
      bSummary: 'resumo',
      bExp: 'experiencia',
      bEdu: 'formacao',
      bSkills: 'habilidades'
    }[key];
    const val = (mapKey ? data?.[mapKey] : '' || '').trim();
    if (inp) inp.value = val;
    if (out) out.textContent = val || fallback;
  });
  checkPlaceholders();
}

document.querySelectorAll('.tab-btn').forEach((btn) =>
  btn.addEventListener('click', () => showTab(btn.dataset.tab))
);

el.fileInput?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const result = await extractCvFromFile(file, (msg) => setStatus(el.fileStatus, msg));
    if (el.cvText) el.cvText.value = result.text;
    setStatus(el.fileStatus, `Pronto! Extraímos ${result.pages} página(s) de "${file.name}".`, 'ok');
    if (el.autoAnalyze?.checked) runAnalysis(true);
  } catch (err) {
    setStatus(el.fileStatus, err?.message || 'Erro ao ler o arquivo.', 'err');
  }
});

el.analyzeBtn?.addEventListener('click', () => runAnalysis(false));
el.goBuilderBtn?.addEventListener('click', () => showTab('construtor'));

el.copyPromptBtn?.addEventListener('click', async () => {
  const cv = (el.cvText?.value ?? '').trim();
  if (cv.length < 15) {
    setStatus(el.promptStatus, 'Cole ou envie o currículo na etapa 1 primeiro.', 'err');
    return;
  }
  const prompt = buildAuditPrompt({
    cv,
    job: el.jobText?.value ?? '',
    targetRole: el.targetRoleInput?.value ?? '',
    audit: lastAudit,
    domFallback: readDomFallback()
  });
  await navigator.clipboard.writeText(prompt);
  setStatus(el.promptStatus, 'Prompt anti-alucinação copiado! Cole na IA e traga a resposta para o campo 2.', 'ok');
});

el.applyOnlyBtn?.addEventListener('click', () => {
  const raw = (el.aiResponseInput?.value ?? '').trim();
  if (!raw) return setStatus(el.importStatus, 'Cole a resposta da IA primeiro.', 'err');
  applyToBuilder(parseAiResponse(raw));
  setStatus(el.importStatus, 'Aplicado no Construtor! Confira na aba 3.', 'ok');
  showTab('construtor');
});

el.importAndPdfBtn?.addEventListener('click', async () => {
  const raw = (el.aiResponseInput?.value ?? '').trim();
  if (!raw) return setStatus(el.importStatus, 'Cole a resposta da IA primeiro.', 'err');
  applyToBuilder(parseAiResponse(raw));
  showTab('construtor');
  setStatus(el.importStatus, 'Gerando PDF...', 'ok');
  await downloadPreviewAsPdf(el.cvPreview, builderFields.nome[0]?.value ?? '');
});

el.downloadPdfBtn?.addEventListener('click', () => {
  checkPlaceholders();
  downloadPreviewAsPdf(el.cvPreview, builderFields.nome[0]?.value ?? '');
});

el.printPdfBtn?.addEventListener('click', () => {
  checkPlaceholders();
  window.print();
});

Object.values(builderFields).forEach(([inp, out, fallback]) => {
  inp?.addEventListener('input', () => {
    if (out) out.textContent = inp.value || fallback;
    checkPlaceholders();
  });
});

window.addEventListener('error', (ev) => {
  setStatus(el.analyzeStatus, `Erro no navegador: ${ev.message || 'verifique o console.'}`, 'err');
});
