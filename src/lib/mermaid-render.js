import { currentTheme } from './theme.js';

let mermaidLoader = null;
let renderCount = 0;

async function getMermaid() {
  if (!mermaidLoader) {
    mermaidLoader = import('mermaid').then((mod) => mod.default);
  }
  const mermaid = await mermaidLoader;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: currentTheme() === 'dark' ? 'dark' : 'neutral',
    fontFamily: 'Georgia, "Palatino Linotype", Palatino, serif',
  });
  return mermaid;
}

export async function renderMermaid(container, codigo) {
  const mermaid = await getMermaid();
  renderCount += 1;
  const id = `mermaid-${renderCount}`;
  const { svg } = await mermaid.render(id, codigo);
  container.innerHTML = svg;
}

export async function rerenderMermaidBlocks(root = document) {
  const nodes = [...root.querySelectorAll('[data-mermaid-source]')];
  for (const node of nodes) {
    const source = node.getAttribute('data-mermaid-source') || '';
    try {
      await renderMermaid(node, source);
    } catch (error) {
      node.innerHTML = `<p class="error-inline">No se pudo renderizar el diagrama.</p>`;
      console.warn(error);
    }
  }
}
