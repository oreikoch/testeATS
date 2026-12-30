export async function downloadPreviewAsPdf(previewElement, candidateName = '') {
  if (!previewElement) throw new Error('Prévia do currículo não encontrada.');

  const safeName = (candidateName || 'curriculo-ats')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'curriculo-ats';

  if (typeof window.html2pdf === 'function') {
    const wrapper = document.createElement('div');
    wrapper.style.position = 'fixed';
    wrapper.style.top = '0';
    wrapper.style.left = '0';
    wrapper.style.width = '794px';
    wrapper.style.opacity = '0';
    wrapper.style.pointerEvents = 'none';
    wrapper.style.zIndex = '-1';
    wrapper.style.background = '#ffffff';

    const clone = previewElement.cloneNode(true);
    clone.style.width = '794px';
    clone.style.maxWidth = '794px';
    clone.style.minWidth = '794px';
    clone.style.margin = '0';
    clone.style.padding = '36px 44px';
    clone.style.boxSizing = 'border-box';
    clone.style.border = 'none';
    clone.style.borderRadius = '0';
    clone.style.boxShadow = 'none';
    clone.style.background = '#ffffff';
    clone.style.overflow = 'visible';

    clone.querySelectorAll('*').forEach((node) => {
      node.style.maxWidth = '100%';
      node.style.boxSizing = 'border-box';
    });

    wrapper.appendChild(clone);
    document.body.appendChild(wrapper);

    try {
      await window.html2pdf()
        .set({
          margin: [8, 8, 8, 8],
          filename: `${safeName}.pdf`,
          image: { type: 'jpeg', quality: 0.96 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            logging: false,
            scrollX: 0,
            scrollY: 0,
            width: 794,
            windowWidth: 794
          },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak: { mode: ['css', 'legacy'] }
        })
        .from(clone)
        .save();
      return;
    } finally {
      wrapper.remove();
    }
  }

  window.print();
}
