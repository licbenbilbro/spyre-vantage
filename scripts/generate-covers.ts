/**
 * One-off: turn the prototype's runtime-drawn covers into static SVG files in src/covers/.
 * Cards: 500×208 (2.4:1). Heroes: 440×400 (~1.1:1). New offers add their own SVGs by hand.
 * Run: npm run covers
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ref = (f: string) => readFileSync(new URL(`../reference/${f}`, import.meta.url), 'utf8');
const out = new URL('../src/covers/', import.meta.url);
mkdirSync(out, { recursive: true });

/** Make gradient ids unique per file so several covers can sit on one page. */
const prefixIds = (svg: string, p: string) =>
  svg.replace(/id="([\w-]+)"/g, `id="${p}-$1"`).replace(/url\(#([\w-]+)\)/g, `url(#${p}-$1)`);

const write = (name: string, viewBox: string, body: string, slug: string) => {
  const fit = name.includes('-hero') ? 'meet' : 'slice';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMid ${fit}" aria-hidden="true" focusable="false">${prefixIds(body, slug)}</svg>\n`;
  writeFileSync(new URL(name, out), svg);
  console.log(name, svg.length);
};

// Card covers from the home page's `cov` object.
const home = ref('home.html');
const covSrc = home.slice(home.indexOf('const cov={'), home.indexOf('/* offers */'));
const consts = "const G='#d7ba87',G2='#be9550',C='#efe6d8',D='#2a251f',D2='#3a332b';";
const cov = runInNewContext(`${consts}${covSrc};cov`) as Record<string, () => string>;
const cards: Record<string, string> = { adv: 'adventris', etch: 'etched', moon: 'moonshot-ai', lights: 'project-lights', vert: 'vertical-semiconductor' };
for (const [k, slug] of Object.entries(cards)) write(`${slug}-card.svg`, '0 0 500 208', cov[k]!(), `${slug}-card`);

// Hero illustrations from each offer page's script (everything that builds `#hero`).
const hero = (file: string, start: string, end: string, varName: string) => {
  const html = ref(file);
  const code = html.slice(html.indexOf(start), html.indexOf(end));
  return runInNewContext(`const $=()=>({});${code};${varName}`) as string;
};
write('adventris-hero.svg', '0 0 440 400', hero('adventris.html', '/* hero cell field */', "$('hero').innerHTML=s;", 's'), 'adventris-hero');
write('moonshot-ai-hero.svg', '0 0 440 400', hero('moonshot-ai.html', '/* hero valuation staircase */', "$('hero').innerHTML=h;", 'h'), 'moonshot-ai-hero');
{
  const html = ref('etched.html');
  const code = html.slice(html.indexOf("/* hero rack */\n{") + '/* hero rack */\n{'.length, html.indexOf("$('hero').innerHTML=h}"));
  write('etched-hero.svg', '0 0 440 400', runInNewContext(`${code};h`) as string, 'etched-hero');
}
