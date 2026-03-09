import archiver from "archiver";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { PassThrough } from "node:stream";

export type BoilerplateRequest = {
  appName: string;
  bundleId: string;
};

type CacheEntry = {
  expiresAt: number;
  result: {
    buffer: Buffer;
    fileName: string;
    projectName: string;
    folderName: string;
  };
};

const DEFAULT_TEMPLATE_PATH = path.join(process.cwd(), "documents", "AwesomeProject");
const FALLBACK_TEMPLATE_PATH = path.join(process.cwd(), "..", "AwesomeProject", "AwesomeProject");
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ITEMS = 20;
const generationCache = new Map<string, CacheEntry>();
const SKIP_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  "ios/build",
  "ios/DerivedData",
  "ios/Pods",
  "android/build",
  "android/app/build",
  "android/.cxx",
  "android/.gradle",
  ".gradle",
]);
const TEXT_FILE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".json",
  ".gradle",
  ".kt",
  ".java",
  ".swift",
  ".pbxproj",
  ".plist",
  ".xml",
  ".xcconfig",
  ".xcscheme",
  ".xcworkspacedata",
  ".md",
  ".txt",
  ".properties",
  ".rb",
  ".m",
  ".mm",
  ".h",
  ".podspec",
  ".yml",
  ".yaml",
  ".storyboard",
]);

function sanitizeFolderName(raw: string) {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 40);
}

function toProjectName(raw: string) {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((segment) => segment[0].toUpperCase() + segment.slice(1).toLowerCase())
    .join("");

  if (!cleaned) {
    return "MyApp";
  }

  return /^[0-9]/.test(cleaned) ? `App${cleaned}` : cleaned;
}

function validateBundleId(bundleId: string) {
  const value = bundleId.trim();
  const parts = value.split(".");

  if (parts.length < 2) {
    throw new Error("Bundle identifier must include at least two segments like com.myapp.");
  }

  const invalid = parts.some((part) => !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(part));
  if (invalid) {
    throw new Error(
      "Bundle identifier is invalid. Use dot-separated alphanumeric segments like com.myapp.",
    );
  }
}

async function getTemplatePath() {
  if (process.env.RN_TEMPLATE_PATH) {
    return process.env.RN_TEMPLATE_PATH;
  }

  if (await hasTemplateMarkers(DEFAULT_TEMPLATE_PATH)) {
    return DEFAULT_TEMPLATE_PATH;
  }

  if (await hasTemplateMarkers(FALLBACK_TEMPLATE_PATH)) {
    return FALLBACK_TEMPLATE_PATH;
  }

  return DEFAULT_TEMPLATE_PATH;
}

async function assertTemplateExists(templatePath: string) {
  try {
    const details = await stat(templatePath);
    if (!details.isDirectory()) {
      throw new Error("Template path is not a directory.");
    }

    const hasMarkers = await hasTemplateMarkers(templatePath);
    if (!hasMarkers) {
      throw new Error("Template directory does not contain Android/iOS project files.");
    }
  } catch {
    throw new Error(
      `Template not found. Add your React Native CLI template at ${templatePath} or set RN_TEMPLATE_PATH.`,
    );
  }
}

async function hasTemplateMarkers(templatePath: string) {
  try {
    const [android, ios, packageJson] = await Promise.all([
      stat(path.join(templatePath, "android")),
      stat(path.join(templatePath, "ios")),
      stat(path.join(templatePath, "package.json")),
    ]);
    return android.isDirectory() && ios.isDirectory() && packageJson.isFile();
  } catch {
    return false;
  }
}

function shouldSkipDirectory(relativePath: string) {
  const normalized = relativePath.replaceAll("\\", "/");
  if (SKIP_DIRECTORIES.has(normalized)) {
    return true;
  }
  for (const skipPath of SKIP_DIRECTORIES) {
    if (normalized.startsWith(`${skipPath}/`)) {
      return true;
    }
  }
  return false;
}

async function copyDirFiltered(sourceDir: string, targetDir: string, relative = ""): Promise<void> {
  const currentSource = path.join(sourceDir, relative);
  await mkdirSafe(path.join(targetDir, relative));

  const entries = await readdir(currentSource, { withFileTypes: true });
  await Promise.all(
    entries.map(async (entry) => {
      const relPath = path.join(relative, entry.name);
      if (entry.isDirectory() && shouldSkipDirectory(relPath)) {
        return;
      }

      const fromPath = path.join(sourceDir, relPath);
      const toPath = path.join(targetDir, relPath);

      if (entry.isDirectory()) {
        await copyDirFiltered(sourceDir, targetDir, relPath);
        return;
      }

      await mkdirSafe(path.dirname(toPath));
      await copyFile(fromPath, toPath);
    }),
  );
}

async function mkdirSafe(targetPath: string) {
  await mkdir(targetPath, { recursive: true });
}

async function walkFiles(directory: string, relative = "", collected: string[] = []) {
  const entries = await readdir(path.join(directory, relative), { withFileTypes: true });
  for (const entry of entries) {
    const relPath = path.join(relative, entry.name);
    if (entry.isDirectory()) {
      if (shouldSkipDirectory(relPath)) {
        continue;
      }
      await walkFiles(directory, relPath, collected);
      continue;
    }
    collected.push(relPath);
  }
  return collected;
}

function shouldEditFile(filePath: string) {
  const ext = path.extname(filePath);
  if (!ext) {
    return filePath.endsWith("Podfile");
  }
  return TEXT_FILE_EXTENSIONS.has(ext);
}

async function renamePathIfExists(fromPath: string, toPath: string) {
  try {
    await stat(fromPath);
    await mkdirSafe(path.dirname(toPath));
    await rename(fromPath, toPath);
  } catch {
    // Safe no-op when this path does not exist in template.
  }
}

async function transformTemplate(
  projectRoot: string,
  internalProjectName: string,
  folderName: string,
  appName: string,
  bundleId: string,
) {
  const bundleParts = bundleId.split(".");
  const sourcePackageDir = path.join(projectRoot, "android", "app", "src", "main", "java", "com", "awesomeproject");
  const targetPackageDir = path.join(projectRoot, "android", "app", "src", "main", "java", ...bundleParts);

  await renamePathIfExists(sourcePackageDir, targetPackageDir);
  await renamePathIfExists(
    path.join(projectRoot, "ios", "AwesomeProject"),
    path.join(projectRoot, "ios", internalProjectName),
  );
  await renamePathIfExists(
    path.join(projectRoot, "ios", "AwesomeProject.xcodeproj"),
    path.join(projectRoot, "ios", `${internalProjectName}.xcodeproj`),
  );
  await renamePathIfExists(
    path.join(projectRoot, "ios", "AwesomeProject.xcworkspace"),
    path.join(projectRoot, "ios", `${internalProjectName}.xcworkspace`),
  );
  await renamePathIfExists(
    path.join(
      projectRoot,
      "ios",
      `${internalProjectName}.xcodeproj`,
      "xcshareddata",
      "xcschemes",
      "AwesomeProject.xcscheme",
    ),
    path.join(
      projectRoot,
      "ios",
      `${internalProjectName}.xcodeproj`,
      "xcshareddata",
      "xcschemes",
      `${internalProjectName}.xcscheme`,
    ),
  );

  const replacements: Array<[RegExp, string]> = [
    [/AwesomeProject/g, internalProjectName],
    [/awesomeproject/g, folderName],
    [/com\.awesomeproject/g, bundleId],
    [/org\.reactjs\.native\.example\.\$\(PRODUCT_NAME:rfc1034identifier\)/g, bundleId],
    [/"displayName"\s*:\s*"[^"]+"/g, `"displayName": "${appName}"`],
    [/"name"\s*:\s*"AwesomeProject"/g, `"name": "${folderName}"`],
    [
      /getMainComponentName\(\): String = "[^"]+"/g,
      `getMainComponentName(): String = "${internalProjectName}"`,
    ],
    [/rootProject\.name\s*=\s*'[^']+'/g, `rootProject.name = '${internalProjectName}'`],
  ];

  const files = await walkFiles(projectRoot);
  for (const relPath of files) {
    if (!shouldEditFile(relPath)) {
      continue;
    }

    const filePath = path.join(projectRoot, relPath);
    const original = await readFile(filePath, "utf8");
    let updated = original;

    for (const [pattern, replacement] of replacements) {
      updated = updated.replace(pattern, replacement);
    }

    if (updated !== original) {
      await writeFile(filePath, updated, "utf8");
    }
  }

  const allPaths = (await walkFiles(projectRoot)).sort((a, b) => b.length - a.length);
  for (const relPath of allPaths) {
    if (!relPath.includes("AwesomeProject") && !relPath.includes("awesomeproject")) {
      continue;
    }

    const fromPath = path.join(projectRoot, relPath);
    const renamed = relPath
      .replaceAll("AwesomeProject", internalProjectName)
      .replaceAll("awesomeproject", folderName);
    const toPath = path.join(projectRoot, renamed);
    await mkdirSafe(path.dirname(toPath));
    await rename(fromPath, toPath);
  }
}

async function zipDirectory(sourcePath: string, rootFolderName: string): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const passthrough = new PassThrough();
  const archive = archiver("zip", { zlib: { level: 9 } });

  const completion = new Promise<Buffer>((resolve, reject) => {
    passthrough.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    passthrough.on("end", () => resolve(Buffer.concat(chunks)));
    passthrough.on("error", reject);
    archive.on("error", reject);
  });

  archive.pipe(passthrough);
  archive.directory(sourcePath, rootFolderName);
  await archive.finalize();

  return completion;
}

export async function generateReactNativeBoilerplate(payload: BoilerplateRequest) {
  const appName = payload.appName.trim();
  const bundleId = payload.bundleId.trim();

  if (appName.length < 2) {
    throw new Error("App name should be at least 2 characters.");
  }

  validateBundleId(bundleId);

  const bundleTail = bundleId.split(".").at(-1) || appName;
  const folderName = sanitizeFolderName(bundleTail);
  if (!folderName) {
    throw new Error("Unable to derive project folder name from app details.");
  }

  const internalProjectName = toProjectName(bundleTail.replace(/[_-]+/g, " "));
  const templatePath = await getTemplatePath();
  await assertTemplateExists(templatePath);
  const templatePackageStat = await stat(path.join(templatePath, "package.json"));
  const cacheKey = `${templatePath}:${templatePackageStat.mtimeMs}:${appName}:${bundleId}`;
  const cached = generationCache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    return {
      ...cached.result,
      buffer: Buffer.from(cached.result.buffer),
    };
  }

  const tempRoot = await mkdtemp(path.join(tmpdir(), "nativekit-"));
  const generatedProject = path.join(tempRoot, folderName);

  try {
    await mkdirSafe(generatedProject);
    await copyDirFiltered(templatePath, generatedProject);
    await transformTemplate(generatedProject, internalProjectName, folderName, appName, bundleId);
    const zipBuffer = await zipDirectory(generatedProject, folderName);

    const result = {
      buffer: zipBuffer,
      fileName: `${folderName}.zip`,
      projectName: internalProjectName,
      folderName,
    };
    generationCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      result: {
        ...result,
        buffer: Buffer.from(result.buffer),
      },
    });

    if (generationCache.size > MAX_CACHE_ITEMS) {
      const oldestKey = generationCache.keys().next().value;
      if (oldestKey) {
        generationCache.delete(oldestKey);
      }
    }

    return result;
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}
