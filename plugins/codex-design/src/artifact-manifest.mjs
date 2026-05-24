import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { deterministicId, isPlainObject, readJsonFile, relativePath, sortById, toArray, writeJsonFile } from './types.mjs';

export const ARTIFACT_MANIFEST_VERSION = '1.0';

export async function createArtifactManifest(input = {}) {
  const rootDir = input.rootDir ? path.resolve(input.rootDir) : process.cwd();
  const artifacts = [];

  for (const artifact of toArray(input.artifacts)) {
    artifacts.push(await normalizeArtifact(artifact, { rootDir }));
  }

  return {
    schemaVersion: ARTIFACT_MANIFEST_VERSION,
    generatedAt: input.generatedAt || new Date().toISOString(),
    ...(input.includeRootDir ? { rootDir } : {}),
    designBrief: input.designBrief ?? input.brief ?? null,
    sources: sortById(toArray(input.sources)),
    artifacts: sortById(artifacts),
    metadata: isPlainObject(input.metadata) ? input.metadata : {},
  };
}

export async function normalizeArtifact(artifact = {}, options = {}) {
  if (!isPlainObject(artifact)) {
    throw new TypeError('artifact must be a plain object');
  }

  const rootDir = options.rootDir ? path.resolve(options.rootDir) : process.cwd();
  const absolutePath = artifact.path ? path.resolve(rootDir, artifact.path) : '';
  const fileInfo = absolutePath ? await inspectFile(absolutePath) : {};
  const normalizedPath = absolutePath ? relativePath(rootDir, absolutePath) : '';

  const normalized = {
    id: artifact.id ? String(artifact.id) : '',
    type: String(artifact.type ?? inferArtifactType(normalizedPath)).toLowerCase(),
    path: normalizedPath,
    role: artifact.role ? String(artifact.role) : '',
    title: artifact.title ? String(artifact.title) : '',
    sizeBytes: artifact.sizeBytes ?? fileInfo.sizeBytes ?? null,
    sha256: artifact.sha256 ?? fileInfo.sha256 ?? '',
    metadata: isPlainObject(artifact.metadata) ? artifact.metadata : {},
  };

  return {
    ...normalized,
    id: normalized.id || deterministicId(
      {
        type: normalized.type,
        path: normalized.path,
        role: normalized.role,
        sha256: normalized.sha256,
      },
      { prefix: 'art', hint: normalized.path || normalized.type },
    ),
  };
}

export async function writeArtifactManifest(filePath, input, options = {}) {
  const manifest = input?.schemaVersion === ARTIFACT_MANIFEST_VERSION ? input : await createArtifactManifest(input);
  return writeJsonFile(filePath, manifest, options);
}

export async function readArtifactManifest(filePath, options = {}) {
  return readJsonFile(filePath, options);
}

export function manifestSummary(manifest = {}) {
  return {
    schemaVersion: manifest.schemaVersion ?? ARTIFACT_MANIFEST_VERSION,
    artifactCount: toArray(manifest.artifacts).length,
    sourceCount: toArray(manifest.sources).length,
    generatedAt: manifest.generatedAt ?? '',
  };
}

async function inspectFile(filePath) {
  try {
    const [stats, bytes] = await Promise.all([stat(filePath), readFile(filePath)]);
    return {
      sizeBytes: stats.size,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

function inferArtifactType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'].includes(ext)) return 'image';
  if (['.svg'].includes(ext)) return 'vector';
  if (['.md', '.mdx'].includes(ext)) return 'document';
  if (['.json'].includes(ext)) return 'data';
  if (['.html', '.css', '.js', '.mjs', '.ts', '.tsx'].includes(ext)) return 'code';
  return 'artifact';
}
