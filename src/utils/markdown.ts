import { marked } from 'marked';

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const renderer = new marked.Renderer();

renderer.image = ({ href, title, text }) => {
  const src = href ?? '';
  const alt = text ?? '';
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
  const caption = alt ? `<figcaption>${escapeHtml(alt)}</figcaption>` : '';

  return `<figure class="markdown-figure"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${titleAttr} /><br />${caption}</figure>`;
};

marked.setOptions({
  gfm: true,
  breaks: true,
  renderer,
});

export function markdownToHtml(markdown: string): string {
  return marked.parse(markdown, { async: false }) as string;
}
