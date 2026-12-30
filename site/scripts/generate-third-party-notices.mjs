import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Curated browser-distributed roots. Keep this list in sync with the site imports.
// Build-only dependencies of Astro and shadcn are deliberately not traversed.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const store = join(root, 'node_modules', '.pnpm');
const roots = [
  'react', 'react-dom', 'lucide-react', 'recharts', 'react-dropzone',
  'papaparse', 'clsx', 'class-variance-authority', 'tailwind-merge',
  '@chirag127/ai-settings', '@chirag127/oz-ai', '@chirag127/oriz-astro',
  '@chirag127/oriz-theme', '@chirag127/seo',
  'astro', '@astrojs/react', '@astrojs/react-renderer', 'tailwindcss',
  'tw-animate-css', 'shadcn', 'react-is',
];
const shallow = new Set(['astro', '@astrojs/react', '@astrojs/react-renderer', 'shadcn']);
const selections = {
  // These are the radix-ui entrypoints used by the command palette, not its
  // entire umbrella of unrelated components.
  'radix-ui': ['@radix-ui/react-dialog', '@radix-ui/react-slot'],
  '@chirag127/oriz-ui': ['cmdk', 'radix-ui', 'class-variance-authority', 'clsx', 'tailwind-merge'],
};
const localSources = {
  '@chirag127/oz-ai': 'vendor/chirag127-oz-ai-3.0.0-privacy-loopback-gLQzd8-settled.tgz (local patched MIT derivative; upstream source e8aa9f300e3fa2848048e816e43e270dba0ef96b)',
  '@chirag127/oriz-astro': 'vendor/chirag127-oriz-astro-0.1.0-light-default.tgz',
  '@chirag127/oriz-browser': 'vendor/chirag127-oriz-browser-0.1.0-light-default.tgz',
  '@chirag127/oriz-core': 'vendor/chirag127-oriz-core-0.1.0.tgz',
  '@chirag127/oriz-search': 'vendor/chirag127-oriz-search-0.1.0.tgz',
  '@chirag127/oriz-ui': 'vendor/chirag127-oriz-ui-0.1.0.tgz',
};

// These works are copied into installed packages rather than declared runtime
// dependencies. Pin the installed evidence so an upgrade requires a new review.
const embedded = {
  '@radix-ui/utils@0.0.5': [
    {
      name: 'aria-hidden',
      evidence: [['src/aria-hidden.ts', '4a259175287009ce89b008eb9d323f8bca9b78de0c50e043af106bc0d5daac68']],
      marker: 'Fork of `aria-hidden`',
      provenance: [
        'The installed src/aria-hidden.ts identifies a fork of aria-hidden,',
        'MIT, Copyright (c) 2017 Anton Korzunov. The original revision is not stated.',
        'License source: https://github.com/theKashey/aria-hidden/blob/4b6f90b2733611e046bdfcd2bd67647d99edfb3d/LICENSE',
      ],
      license: 'aria-hidden.txt',
    },
    {
      name: 'Ariakit core DOM utilities',
      evidence: [['src/dom.ts', 'a9cb404faa98da56502ebdd885fff5196122276e31a84adbd8dc076ec508ee8c']],
      marker: 'Lifted from https://github.com/ariakit/ariakit',
      provenance: [
        'The installed src/dom.ts attributes getActiveElement to Ariakit under MIT.',
        'The attribution does not identify the original revision. The following',
        'license is from a historical Ariakit core revision with similar code:',
        'https://github.com/ariakit/ariakit/blob/a4e1596017f279f8602594152a99ab087f49b168/packages/ariakit-core/license',
      ],
      license: 'ariakit-core.txt',
    },
  ],
  'cmdk@1.1.1': [
    {
      name: 'command-score',
      evidence: [
        ['dist/index.d.ts', 'bb703864a1bc9ca5ac3589ffd83785f6dc86f7f6c485c97d7ffd53438777cb9e'],
        ['dist/chunk-NZJY6EH4.mjs', '135e1d2440a3a63d1ded98398be3680a8e3547d7959d1b35c3ba6dd7846dea79'],
      ],
      marker: 'uses the `command-score` library',
      provenance: [
        'The installed dist/index.d.ts identifies command-score as the default',
        'filter and the installed dist/chunk-NZJY6EH4.mjs contains its algorithm.',
        'cmdk vendored command-score in https://github.com/pacocoursey/cmdk/commit/45be6deb983e052e04de0abb47764f2a22b77d57',
        'The exact upstream revision is not identified; the former dependency was',
        'command-score 0.1.2. Its package declares MIT but contains no license file.',
        'The following upstream license was added in 2023, before vendoring:',
        'https://github.com/superhuman/command-score/blob/b49f8ea11c550beadd90ae09b9b31ac662d0f4d4/LICENSE.md',
        'The upstream README identifies an earlier original at',
        'https://github.com/rapportive-oss/jquery.fuzzymatch.js; that source is unavailable.',
      ],
      license: 'command-score.txt',
    },
  ],
};
const embeddedPackages = new Set(['@radix-ui/utils', 'cmdk']);

function locate(name, from) {
  let dir = from;
  while (true) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate);
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // CSS-only entrypoints and some peer dependencies are not root-resolvable.
  const prefix = `${name.replace('/', '+')}@`;
  const candidates = readdirSync(store).filter((entry) => entry.startsWith(prefix)).sort();
  for (const entry of candidates) {
    const candidate = join(store, entry, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate);
  }
  throw new Error(`Cannot find installed package ${name} from ${from}`);
}

const pending = roots.map((name) => [name, root]);
const packages = new Map();
while (pending.length) {
  const [name, from] = pending.shift();
  const dir = locate(name, from);
  const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (manifest.name !== name) throw new Error(`Unexpected manifest for ${name}: ${manifest.name}`);
  const key = `${name}@${manifest.version}`;
  if (packages.has(key)) continue;
  const noticeFiles = readdirSync(dir).filter((file) => /^(licen[cs]e|notice)(\..*)?$/i.test(file)).sort();
  if (!noticeFiles.some((file) => /^licen[cs]e/i.test(file))) throw new Error(`No installed license for ${key}`);
  const source = typeof manifest.repository === 'string' ? manifest.repository : manifest.repository?.url;
  const directory = typeof manifest.repository === 'object' ? manifest.repository.directory : undefined;
  const identifier = localSources[name] ?? (source ? `${source}${directory ? ` (${directory})` : ''}` : undefined);
  if (!identifier) throw new Error(`No source identifier for ${key}`);
  packages.set(key, { manifest, dir, noticeFiles, identifier });
  if (!shallow.has(name)) {
    const deps = selections[name] ?? Object.keys(manifest.dependencies ?? {});
    for (const dep of deps) if (!dep.startsWith('@types/')) pending.push([dep, dir]);
  }
}

const sections = [
  'Third-party software notices',
  '',
  'The site includes or may include portions of the following packages. This list',
  'includes a conservative selection of runtime dependencies. Package license and',
  'notice texts are reproduced from the installed versions identified below;',
  'licenses for copied code are reproduced from the cited upstream sources.',
];
for (const [key, { manifest, dir, noticeFiles, identifier }] of [...packages].sort(([a], [b]) => a.localeCompare(b))) {
  sections.push('', '='.repeat(78), key, `License: ${manifest.license}`, `Source: ${identifier}`);
  for (const file of noticeFiles) sections.push('', `--- ${file} ---`, '', readFileSync(join(dir, file), 'utf8'));
  if (embeddedPackages.has(manifest.name) && !embedded[key]) {
    throw new Error(`Review embedded licenses for unexpected installed version ${key}`);
  }
  for (const work of embedded[key] ?? []) {
    for (const [file, expected] of work.evidence) {
      const source = readFileSync(join(dir, file));
      const actual = createHash('sha256').update(source).digest('hex');
      if (actual !== expected) throw new Error(`Review changed embedded evidence: ${key}/${file}`);
    }
    const attributedSource = readFileSync(join(dir, work.evidence[0][0]), 'utf8');
    if (!attributedSource.includes(work.marker)) throw new Error(`Missing embedded attribution in ${key}/${work.evidence[0][0]}`);
    sections.push('', `--- Embedded work: ${work.name} ---`, '', ...work.provenance,
      '', readFileSync(join(root, 'scripts', 'third-party-licenses', work.license), 'utf8'));
  }
}
const output = join(root, 'src', 'public', 'money', 'cards', 'third-party-notices.txt');
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${sections.join('\n')}\n`, 'utf8');
console.log(`Wrote ${packages.size} package notices:`);
console.log([...packages.keys()].sort().join('\n'));
