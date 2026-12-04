class ArcpViewer extends HTMLElement {
  connectedCallback() {
    const dialog = this.querySelector('dialog')!;
    const viewport = this.querySelector<HTMLElement>('.arcp-viewer-viewport')!;
    const plane = this.querySelector<HTMLElement>('.arcp-viewer-plane')!;
    const image = this.querySelector('img')!;
    const title = this.querySelector('h2')!;
    const status = this.querySelector<HTMLElement>('.arcp-viewer-status')!;
    const zoomIn = this.querySelector<HTMLButtonElement>('[data-command=in]')!;
    const zoomOut = this.querySelector<HTMLButtonElement>('[data-command=out]')!;
    const fit = this.querySelector<HTMLButtonElement>('[data-command=fit]')!;
    const close = this.querySelector<HTMLButtonElement>('[data-command=close]')!;
    let trigger: HTMLAnchorElement | undefined;
    let zoom = 1;
    let fitWidth = 0;
    let fitHeight = 0;
    let lastWidth = 0;
    let lastHeight = 0;
    let scrollLock = '';
    let drag: { id: number; x: number; y: number; left: number; top: number } | undefined;

    function position(next: number, x = viewport.clientWidth / 2, y = viewport.clientHeight / 2) {
      if (!fitWidth) return;
      const oldWidth = fitWidth * zoom;
      const oldHeight = fitHeight * zoom;
      const xRatio = (viewport.scrollLeft + x - Math.max(0, (viewport.clientWidth - oldWidth) / 2)) / oldWidth;
      const yRatio = (viewport.scrollTop + y - Math.max(0, (viewport.clientHeight - oldHeight) / 2)) / oldHeight;
      const max = Math.max(1, image.naturalWidth / fitWidth);
      zoom = Math.max(1, Math.min(max, next));
      const width = fitWidth * zoom;
      const height = fitHeight * zoom;
      plane.style.width = `${Math.max(viewport.clientWidth, width)}px`;
      plane.style.height = `${Math.max(viewport.clientHeight, height)}px`;
      image.style.width = `${width}px`;
      image.style.height = `${height}px`;
      viewport.classList.toggle('is-zoomed', zoom > 1);
      viewport.scrollLeft = Math.max(0, width * xRatio - x);
      viewport.scrollTop = Math.max(0, height * yRatio - y);
      zoomOut.setAttribute('aria-disabled', String(zoom === 1));
      zoomIn.setAttribute('aria-disabled', String(zoom === max));
      status.textContent = zoom === 1 ? 'Fit to window' : `${Math.round(zoom * 100)}% of fit`;
    }

    function measure() {
      if (!dialog.open || !image.naturalWidth) return;
      lastWidth = viewport.clientWidth;
      lastHeight = viewport.clientHeight;
      const scale = Math.min(lastWidth / image.naturalWidth, lastHeight / image.naturalHeight, 1);
      fitWidth = image.naturalWidth * scale;
      fitHeight = image.naturalHeight * scale;
      position(1);
    }

    document.addEventListener('click', (event) => {
      if (!(event instanceof MouseEvent) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[data-arcp-view]');
      if (!link || typeof dialog.showModal !== 'function') return;
      event.preventDefault();
      trigger = link;
      title.textContent = link.dataset.arcpView ?? 'Photograph';
      image.alt = link.querySelector('img')?.alt ?? '';
      image.removeAttribute('style');
      image.style.visibility = 'hidden';
      fitWidth = 0;
      zoom = 1;
      status.textContent = 'Loading photograph';
      scrollLock = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      dialog.showModal();
      image.src = link.href;
      if (image.complete && image.naturalWidth) showPhoto();
    });

    function showPhoto() {
      image.style.visibility = '';
      measure();
    }
    image.addEventListener('load', showPhoto);
    image.addEventListener('error', () => {
      status.textContent = 'Could not load the photograph.';
    });
    new ResizeObserver(() => {
      if (viewport.clientWidth !== lastWidth || viewport.clientHeight !== lastHeight) measure();
    }).observe(viewport);
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      document.documentElement.style.overflow = scrollLock;
      viewport.scrollTo(0, 0);
      trigger?.focus({ preventScroll: true });
    });
    fit.addEventListener('click', () => position(1));
    zoomIn.addEventListener('click', () => position(zoom * 1.4));
    zoomOut.addEventListener('click', () => position(zoom / 1.4));
    viewport.addEventListener('wheel', (event) => {
      event.preventDefault();
      const bounds = viewport.getBoundingClientRect();
      position(zoom * (event.deltaY < 0 ? 1.15 : 1 / 1.15), event.clientX - bounds.left, event.clientY - bounds.top);
    }, { passive: false });
    dialog.addEventListener('keydown', (event) => {
      const directions: Record<string, [number, number]> = {
        ArrowLeft: [-72, 0], ArrowRight: [72, 0], ArrowUp: [0, -72], ArrowDown: [0, 72],
      };
      if (event.key === '+' || event.key === '=') position(zoom * 1.4);
      else if (event.key === '-') position(zoom / 1.4);
      else if (event.key === '0') position(1);
      else if (event.key in directions) {
        const [left, top] = directions[event.key];
        viewport.scrollBy(left, top);
      } else return;
      event.preventDefault();
    });
    viewport.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch' || event.button !== 0 || zoom <= 1) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add('is-dragging');
    });
    viewport.addEventListener('pointermove', (event) => {
      if (drag?.id !== event.pointerId) return;
      viewport.scrollLeft = drag.left - event.clientX + drag.x;
      viewport.scrollTop = drag.top - event.clientY + drag.y;
    });
    viewport.addEventListener('lostpointercapture', () => {
      drag = undefined;
      viewport.classList.remove('is-dragging');
    });
  }
}
customElements.define('arcp-viewer', ArcpViewer);
