/**
 * Tiny inline formatter for copy in offer data: escapes HTML, then supports
 * **bold**, *italic*, [link](https://...) and marks [TBD]-style placeholders.
 */
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function inline(text: string | undefined): string {
  if (!text) return '';
  let s = esc(text);
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_m, t: string, u: string) => `<a href="${u}" rel="noopener noreferrer">${t}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/\[([^\]\n]+)\](?!\()/g, '<span class="tbd">[$1]</span>');
  return s;
}
