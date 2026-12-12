import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  buildCatalog, parseOpenMojiJson, validateCatalog,
  type CatalogReview, type CatalogSummary, type ColorAnalysis,
} from '../src/data/openmoji_loader';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = '17.0.0';
const ARCHIVE_URL = `https://github.com/hfg-gmuend/openmoji/archive/refs/tags/${VERSION}.tar.gz`;
const GENERATED = path.join(ROOT, 'src/data/generated');
const DESTINATION = path.join(ROOT, 'public/assets/openmoji');
const METADATA_FILE = 'data/openmoji.json';

async function walk(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const resolved = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(resolved) : [resolved];
  }));
  return nested.flat();
}

async function locateSource(): Promise<{ root: string; cleanup?: () => Promise<void> }> {
  const args = process.argv.slice(2);
  const sourceArgument = args.find((arg) => arg.startsWith('--source='))?.slice('--source='.length);
  const candidates = [sourceArgument, process.env.OPENMOJI_SOURCE_DIR, path.join(ROOT, 'vendor/openmoji'), path.join(ROOT, 'openmoji')]
    .filter((candidate): candidate is string => Boolean(candidate));
  for (const candidate of candidates) {
    try {
      await readFile(path.join(candidate, METADATA_FILE));
      return { root: candidate };
    } catch { /* Try the next local source location. */ }
  }
  if (args.includes('--offline')) {
    throw new Error(`Offline mode needs the official OpenMoji ${VERSION} source tree. Supply --source=<directory> or OPENMOJI_SOURCE_DIR. Required files: ${METADATA_FILE} and color/svg/<hexcode>.svg; preserve LICENSE.txt.`);
  }
  const temp = await mkdtemp(path.join(tmpdir(), 'eyespiraling-openmoji-'));
  const archivePath = path.join(temp, 'openmoji.tar.gz');
  console.info(`Downloading official OpenMoji ${VERSION} source archive…`);
  const response = await fetch(ARCHIVE_URL);
  if (!response.ok) throw new Error(`OpenMoji download failed: HTTP ${response.status} from ${ARCHIVE_URL}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  await writeFile(archivePath, bytes);
  execFileSync('tar', ['-xzf', archivePath, '-C', temp], { stdio: 'ignore' });
  const [root] = (await readdir(temp, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => path.join(temp, entry.name));
  if (!root) throw new Error('Downloaded OpenMoji archive was empty');
  return { root, cleanup: () => rm(temp, { recursive: true, force: true }) };
}

async function writeEmptyOfflineReport(error: unknown): Promise<void> {
  const reason = error instanceof Error ? error.message : String(error);
  await mkdir(GENERATED, { recursive: true });
  const review: CatalogReview = {
    sourceVersion: VERSION,
    missingAssets: [], duplicateIds: [], unmappedSourceGroups: [], ambiguousTaxonomyAssignments: [],
    missingClassifications: [], failedColorAnalysis: [], excludedEntries: [], unsupportedEntries: [],
  };
  const summary: CatalogSummary = {
    sourceVersion: VERSION, sourceRecords: 0, eligible: 0, imported: 0, rejected: 0,
    countsByPrimaryCategory: {}, countsBySubCategory: {}, countsByColorCategory: {},
  };
  try { await readFile(path.join(GENERATED, 'emoji_catalog.json')); }
  catch { await writeFile(path.join(GENERATED, 'emoji_catalog.json'), `${JSON.stringify([], null, 2)}\n`); }
  let report: CatalogReview & { sourceError?: string } = { ...review, sourceError: reason };
  try { report = { ...JSON.parse(await readFile(path.join(GENERATED, 'emoji_review_report.json'), 'utf8')) as CatalogReview, sourceError: reason }; }
  catch { /* Start a new source request report when no prior catalog exists. */ }
  await writeFile(path.join(GENERATED, 'emoji_review_report.json'), `${JSON.stringify(report, null, 2)}\n`);
  try { await readFile(path.join(GENERATED, 'emoji_category_summary.json')); }
  catch { await writeFile(path.join(GENERATED, 'emoji_category_summary.json'), `${JSON.stringify(summary, null, 2)}\n`); }
  try { await readFile(path.join(GENERATED, 'color_cache.json')); }
  catch { await writeFile(path.join(GENERATED, 'color_cache.json'), '{}\n'); }
}

async function main(): Promise<void> {
  let source: Awaited<ReturnType<typeof locateSource>> | undefined;
  try {
    source = await locateSource();
    const sourceFiles = await walk(source.root);
    const metadataPath = path.join(source.root, METADATA_FILE);
    const svgFiles = sourceFiles.filter((file) => file.endsWith('.svg') && /[/\\]color[/\\]svg[/\\]/.test(file));
    const assetPaths = new Map<string, string>();
    for (const file of svgFiles.sort()) {
      const hexcode = path.basename(file, '.svg').toUpperCase();
      if (!assetPaths.has(hexcode)) assetPaths.set(hexcode, file);
    }
    const records = await parseOpenMojiJson(metadataPath);
    let previousCache: Record<string, ColorAnalysis> = {};
    try { previousCache = JSON.parse(await readFile(path.join(GENERATED, 'color_cache.json'), 'utf8')) as Record<string, ColorAnalysis>; } catch { /* First catalog run. */ }
    const result = await buildCatalog(records, assetPaths, (file) => readFile(file, 'utf8'), VERSION, previousCache);
    validateCatalog(result.catalog);

    await mkdir(DESTINATION, { recursive: true });
    for (const entry of result.catalog) {
      const sourceAsset = assetPaths.get(entry.hexcode);
      if (!sourceAsset) continue;
      await copyFile(sourceAsset, path.join(DESTINATION, `${entry.hexcode}.svg`));
    }
    await mkdir(GENERATED, { recursive: true });
    await writeFile(path.join(GENERATED, 'emoji_catalog.json'), `${JSON.stringify(result.catalog, null, 2)}\n`);
    await mkdir(path.join(ROOT, 'public/data'), { recursive: true });
    await writeFile(path.join(ROOT, 'public/data/emoji_catalog.json'), `${JSON.stringify(result.catalog, null, 2)}\n`);
    await writeFile(path.join(GENERATED, 'emoji_review_report.json'), `${JSON.stringify(result.review, null, 2)}\n`);
    await writeFile(path.join(GENERATED, 'emoji_category_summary.json'), `${JSON.stringify(result.summary, null, 2)}\n`);
    await writeFile(path.join(GENERATED, 'color_cache.json'), `${JSON.stringify(result.colorCache, null, 2)}\n`);
    await writeFile(path.join(GENERATED, 'openmoji_source.json'), `${JSON.stringify({ name: 'OpenMoji', version: VERSION, repository: 'https://github.com/hfg-gmuend/openmoji', archiveUrl: ARCHIVE_URL, metadataPath: METADATA_FILE, svgVariant: 'color/svg' }, null, 2)}\n`);
    const licensePath = path.join(source.root, 'LICENSE.txt');
    try {
      await mkdir(path.join(ROOT, 'licenses'), { recursive: true });
      await copyFile(licensePath, path.join(ROOT, 'licenses/OPENMOJI_LICENSE.txt'));
      await writeFile(path.join(ROOT, 'THIRD_PARTY_NOTICES.md'), [
        '# Third-party notices', '',
        `OpenMoji ${VERSION} graphics are included in public/assets/openmoji.`,
        'All emojis designed by OpenMoji – the open-source emoji and icon project. License: CC BY-SA 4.0.',
        'Upstream license text is preserved in `licenses/OPENMOJI_LICENSE.txt`. No endorsement by the OpenMoji Project is implied.',
        '',
      ].join('\n'));
    } catch {
      result.review.unsupportedEntries.push({ reason: 'Upstream LICENSE.txt missing; attribution/license could not be preserved', status: 'unsupported' });
      await writeFile(path.join(GENERATED, 'emoji_review_report.json'), `${JSON.stringify(result.review, null, 2)}\n`);
    }
    console.info(`OpenMoji ${VERSION}: ${result.summary.imported} imported; ${result.review.ambiguousTaxonomyAssignments.length} taxonomy items need review; ${result.review.failedColorAnalysis.length} color analyses failed.`);
  } catch (error) {
    if (process.argv.includes('--offline')) {
      await writeEmptyOfflineReport(error);
      console.warn(error instanceof Error ? error.message : String(error));
      return;
    }
    throw error;
  } finally {
    await source?.cleanup?.();
  }
}

await main();
