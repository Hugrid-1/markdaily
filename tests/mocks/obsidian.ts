// Minimal stand-in for the `obsidian` module used only by Vitest, so pure
// data modules that transitively import it (day-schema → markdown) can be
// unit-tested. Only the symbols imported by those modules are provided.
// parseYaml/stringifyYaml back onto the real `yaml` package with the same
// defaults Obsidian uses (yaml v2, core schema), so frontmatter round-trips
// behave like the app: bare dates stay strings, keys are not re-quoted.
import { parse, stringify } from "yaml";

export function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+/g, "/");
}

export function parseYaml(input: string): unknown {
  return parse(input);
}

export function stringifyYaml(value: unknown): string {
  return stringify(value, {
    nullStr: "",
    lineWidth: 0,
    aliasDuplicateObjects: false,
  });
}

/** Notices raised through the mock, for assertions; reset between tests. */
export const notices: string[] = [];

export class Notice {
  constructor(
    public message: string,
    public timeout?: number,
  ) {
    notices.push(message);
  }
}

export class TFile {
  basename: string;
  extension: string;
  constructor(public path: string) {
    const lastSlash = path.lastIndexOf("/");
    const name = lastSlash >= 0 ? path.slice(lastSlash + 1) : path;
    const dot = name.lastIndexOf(".");
    this.basename = dot > 0 ? name.slice(0, dot) : name;
    this.extension = dot > 0 ? name.slice(dot + 1) : "";
  }
}

export class TFolder {
  constructor(public path: string) {}
}

/** Value-only placeholder: source code imports `App` as a value but only
 * uses it as a type, so tests never construct it. */
export class App {}

export class Plugin {}

/** Base-class stub for the settings tab: the tests exercise the debounce
 * queue directly and never render, so no DOM machinery is needed. */
export class PluginSettingTab {
  app: App;
  containerEl: HTMLElement;
  constructor(app: App, _plugin: Plugin) {
    this.app = app;
    this.containerEl = {} as HTMLElement;
  }
}

export class Setting {}

export type VaultEventName = "create" | "modify" | "delete" | "rename";
export type VaultListener = (file: TFile, oldPath?: string) => void;

function parentOf(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash);
}

/**
 * In-memory vault matching the pieces the plugin uses: a tree that can
 * lag/lead the "disk" is NOT simulated — files and folders live in one
 * consistent map, matching a healthy vault. adapter.write still refuses
 * to create parent folders (the real adapter fails with ENOENT), which is
 * the behavior the config migration relies on.
 */
export class FakeVault {
  private files = new Map<string, string>();
  private folders = new Set<string>();
  private listeners = new Map<VaultEventName, VaultListener[]>();

  constructor(initial: Record<string, string> = {}) {
    for (const [path, content] of Object.entries(initial)) {
      this.putFile(path, content, { fire: false });
    }
  }

  on(name: VaultEventName, callback: VaultListener): { unload: () => void } {
    const list = this.listeners.get(name) ?? [];
    list.push(callback);
    this.listeners.set(name, list);
    return {
      unload: () => {
        const current = this.listeners.get(name) ?? [];
        this.listeners.set(
          name,
          current.filter((item) => item !== callback),
        );
      },
    };
  }

  private fire(name: VaultEventName, path: string, oldPath?: string): void {
    if (!this.files.has(normalizePath(path))) {
      return;
    }
    for (const listener of this.listeners.get(name) ?? []) {
      listener(new TFile(normalizePath(path)), oldPath);
    }
  }

  /** Test-side event dispatch, e.g. to simulate an external edit. */
  fireEvent(name: VaultEventName, path: string, oldPath?: string): void {
    this.fire(name, path, oldPath);
  }

  getAbstractFileByPath(path: string): TFile | TFolder | null {
    const normalized = normalizePath(path);
    if (this.files.has(normalized)) {
      return new TFile(normalized);
    }
    if (this.folders.has(normalized)) {
      return new TFolder(normalized);
    }
    return null;
  }

  getMarkdownFiles(): TFile[] {
    return Array.from(this.files.keys())
      .filter((path) => path.toLowerCase().endsWith(".md"))
      .map((path) => new TFile(path));
  }

  read(path: string): Promise<string> {
    const content = this.files.get(normalizePath(path));
    if (content === undefined) {
      return Promise.reject(new Error(`ENOENT: ${path}`));
    }
    return Promise.resolve(content);
  }

  async exists(path: string): Promise<boolean> {
    const normalized = normalizePath(path);
    return this.files.has(normalized) || this.folders.has(normalized);
  }

  /** Adapter-level write: parent folders must already exist. */
  async write(path: string, content: string): Promise<void> {
    const normalized = normalizePath(path);
    const parent = parentOf(normalized);
    if (parent && !this.folders.has(parent)) {
      throw new Error(`ENOENT: no parent folder for ${path}`);
    }
    this.files.set(normalized, content);
  }

  async remove(path: string): Promise<void> {
    this.files.delete(normalizePath(path));
  }

  async rmdir(path: string, _recursive?: boolean): Promise<void> {
    this.folders.delete(normalizePath(path));
  }

  get adapter() {
    return {
      read: (path: string) => this.read(path),
      exists: (path: string) => this.exists(path),
      write: (path: string, content: string) => this.write(path, content),
      remove: (path: string) => this.remove(path),
      rmdir: (path: string, recursive?: boolean) =>
        this.rmdir(path, recursive),
    };
  }

  async createFolder(path: string): Promise<void> {
    const normalized = normalizePath(path).replace(/\/+$/, "");
    if (
      this.folders.has(normalized) ||
      this.files.has(normalized)
    ) {
      throw new Error("Folder already exists.");
    }
    const segments = normalized.split("/").filter(Boolean);
    let current = "";
    for (const segment of segments) {
      current = current ? `${current}/${segment}` : segment;
      this.folders.add(current);
    }
  }

  async create(path: string, content: string): Promise<TFile> {
    const normalized = normalizePath(path);
    if (this.files.has(normalized) || this.folders.has(normalized)) {
      throw new Error("File already exists.");
    }
    const parent = parentOf(normalized);
    if (parent && !this.folders.has(parent)) {
      throw new Error(`Folder does not exist: ${parent}`);
    }
    this.files.set(normalized, content);
    this.fire("create", normalized);
    return new TFile(normalized);
  }

  /** Test seeding without event fan-out (before the app is built). */
  putFile(
    path: string,
    content: string,
    options: { fire?: boolean } = {},
  ): void {
    const normalized = normalizePath(path);
    const parent = parentOf(normalized);
    if (parent) {
      const segments = parent.split("/").filter(Boolean);
      let current = "";
      for (const segment of segments) {
        current = current ? `${current}/${segment}` : segment;
        this.folders.add(current);
      }
    }
    this.files.set(normalized, content);
    if (options.fire) {
      this.fire("create", normalized);
    }
  }

  getFileContent(path: string): string | undefined {
    return this.files.get(normalizePath(path));
  }

  /** Test-side removal without event fan-out. */
  removeFile(path: string): void {
    this.files.delete(normalizePath(path));
  }

  async rename(file: TFile, newPath: string): Promise<void> {
    const from = normalizePath(file.path);
    const to = normalizePath(newPath);
    const content = this.files.get(from);
    if (content === undefined) {
      throw new Error(`ENOENT: ${file.path}`);
    }
    if (this.files.has(to) || this.folders.has(to)) {
      throw new Error("File already exists.");
    }
    this.files.delete(from);
    const parent = parentOf(to);
    if (parent) {
      const segments = parent.split("/").filter(Boolean);
      let current = "";
      for (const segment of segments) {
        current = current ? `${current}/${segment}` : segment;
        this.folders.add(current);
      }
    }
    this.files.set(to, content);
    this.fire("rename", to, from);
  }

  async process(
    file: TFile,
    fn: (content: string) => string | Promise<string>,
  ): Promise<string> {
    const normalized = normalizePath(file.path);
    const content = this.files.get(normalized);
    if (content === undefined) {
      throw new Error(`ENOENT: ${file.path}`);
    }
    const next = await fn(content);
    this.files.set(normalized, next);
    this.fire("modify", normalized);
    return next;
  }

  async cachedRead(file: TFile): Promise<string> {
    const content = this.files.get(normalizePath(file.path));
    if (content === undefined) {
      throw new Error(`ENOENT: ${file.path}`);
    }
    return content;
  }
}

/** A `window` shim so store timers and yields work in the node test
 * environment; the faked global timers are picked up at call time, so
 * `vi.useFakeTimers()` controls the shim too. */
export function installWindowShim(): void {
  const g = globalThis as unknown as Record<string, unknown>;
  if (g.window !== undefined) {
    return;
  }
  g.window = {
    setTimeout: (...args: unknown[]) =>
      (g.setTimeout as (...a: unknown[]) => number)(...args),
    clearTimeout: (id: number) =>
      (g.clearTimeout as (id: number) => void)(id),
    setInterval: (...args: unknown[]) =>
      (g.setInterval as (...a: unknown[]) => number)(...args),
    clearInterval: (id: number) =>
      (g.clearInterval as (id: number) => void)(id),
    requestAnimationFrame: (fn: () => void) =>
      (g.setTimeout as (fn: () => void, ms?: number) => number)(fn, 0),
  };
}

export function createTestApp(vault: FakeVault): import("obsidian").App {
  installWindowShim();
  return {
    vault,
    metadataCache: {
      // Force the read-from-file fallbacks, the honest path for tests.
      getFileCache: () => null,
    },
    fileManager: {},
    workspace: {},
  } as unknown as import("obsidian").App;
}
