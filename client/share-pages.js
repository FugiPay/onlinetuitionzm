// Link previews (WhatsApp, Facebook, X, LinkedIn). Those apps read the page's <meta> tags without
// running JavaScript, so every shared address needs its own small HTML file with the tags already in it.
// The build writes one per page below to dist/share/, and firebase.json points each address at its file.
export const SITE_URL = (process.env.VITE_SITE_URL || 'https://onlinetuitionzm.web.app').replace(/\/$/, '');

export const SHARE_PAGES = {
  home: {
    paths: ['/'],
    title: 'onlinetuitionzm · Live tuition for school children',
    description: 'Small live classes with real teachers for Grades 1 to 12. Join from any phone or computer and pay by mobile money or card.',
  },
  teacher: {
    paths: ['/join/teacher'],
    title: 'Teach on onlinetuitionzm',
    description: 'Run live classes on your own schedule, set your price, and get paid straight to your bank or mobile money.',
  },
  parent: {
    paths: ['/join/parent'],
    title: 'onlinetuitionzm for parents and guardians',
    description: "Stay close to your child's learning: follow classes, tests and attendance, and pay by mobile money or card.",
  },
  student: {
    paths: ['/join/student', '/join'],
    title: 'Join onlinetuitionzm',
    description: 'Live classes with real teachers, study videos and quick quizzes to help you get ready for exams. Grades 1 to 12.',
  },
  learn: {
    paths: ['/learn'],
    title: 'Learning Lab · free learning games | onlinetuitionzm',
    description: 'Quick, free games in Maths, English and Science. Collect stars, then join a live class with a real teacher.',
  },
  tuitions: {
    paths: ['/tuitions', '/tutorials'],
    title: 'Find tuition | onlinetuitionzm',
    description: 'Live classes by subject and grade. See each teacher, the weekly timetable and the price before you join.',
  },
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function metaTags(name) {
  const p = SHARE_PAGES[name];
  const url = SITE_URL + p.paths[0];
  const image = `${SITE_URL}/og/${name}.png`;
  return `<title>${esc(p.title)}</title>
    <meta name="description" content="${esc(p.description)}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="onlinetuitionzm" />
    <meta property="og:title" content="${esc(p.title)}" />
    <meta property="og:description" content="${esc(p.description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:secure_url" content="${image}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="onlinetuitionzm: ${esc(p.title)}" />
    <meta property="og:locale" content="en_GB" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(p.title)}" />
    <meta name="twitter:description" content="${esc(p.description)}" />
    <meta name="twitter:image" content="${image}" />`;
}

const START = '<!-- share:start -->';
const END = '<!-- share:end -->';

/** Vite plugin: home-page tags in index.html, plus dist/share/<page>.html for every other page. */
export function sharePages() {
  let outDir = 'dist';
  return {
    name: 'onlinetuitionzm-share-pages',
    configResolved(c) { outDir = c.build.outDir; },
    transformIndexHtml(html) {
      return html.replace(/<title>.*<\/title>/, `${START}\n    ${metaTags('home')}\n    ${END}`);
    },
    async closeBundle() {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const file = path.resolve(outDir, 'index.html');
      if (!fs.existsSync(file)) return;
      const html = fs.readFileSync(file, 'utf8');
      const a = html.indexOf(START);
      const b = html.indexOf(END);
      if (a < 0 || b < 0) return;
      fs.mkdirSync(path.resolve(outDir, 'share'), { recursive: true });
      for (const name of Object.keys(SHARE_PAGES)) {
        if (name === 'home') continue;
        const out = html.slice(0, a) + `${START}\n    ${metaTags(name)}\n    ${END}` + html.slice(b + END.length);
        fs.writeFileSync(path.resolve(outDir, 'share', `${name}.html`), out);
      }
    },
  };
}
