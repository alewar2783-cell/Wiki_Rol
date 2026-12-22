import { es } from "@/i18n/es";
import type { Track } from "./tracks";

// La carpeta de música de la PC. La wiki solo la LEE, en el navegador: ningún archivo se sube ni se copia.
// Chrome y Edge pueden recordar la carpeta (hay que volver a permitirla con un toque); en los demás se elige cada vez.

const AUDIO = /\.(mp3|ogg|oga|opus|wav|m4a|aac|flac|webm)$/i;
const MAX_FILES = 5000;

export type FolderFile = { path: string; load: () => Promise<Blob> };
export type MusicFolder = { name: string; tracks: Track[]; files: Map<string, FolderFile> };

// TypeScript todavía no trae estas partes de File System Access
type Permission = { mode: "read" };
export type FolderHandle = FileSystemDirectoryHandle & {
  queryPermission: (options: Permission) => Promise<PermissionState>;
  requestPermission: (options: Permission) => Promise<PermissionState>;
};
type Listable = FileSystemDirectoryHandle & { values: () => AsyncIterable<FileSystemHandle> };
type PickerWindow = Window & {
  showDirectoryPicker?: (options: { id: string; mode: "read" }) => Promise<FolderHandle>;
};

export const isAudioFile = (name: string) => AUDIO.test(name);

export function buildFolder(name: string, files: FolderFile[]): MusicFolder {
  const sorted = files
    .filter((one) => isAudioFile(one.path))
    .sort((a, b) => a.path.localeCompare(b.path, "es", { numeric: true }));
  return {
    name,
    files: new Map(sorted.map((one) => [`pc:${one.path}`, one])),
    tracks: sorted.map(({ path }) => {
      const parts = path.split("/");
      return {
        id: `pc:${path}`,
        name: (parts.at(-1) ?? path).replace(/\.[^.]+$/, ""),
        group: parts.at(-2) ?? es.music.groups.loose,
      };
    }),
  };
}

export const canPickFolder = () => "showDirectoryPicker" in window;

/** La carpeta que elige la persona, o null si cerró la ventana sin elegir. */
export async function pickFolder(): Promise<FolderHandle | null> {
  try {
    // canPickFolder ya comprobó que existe
    return (
      (await (window as PickerWindow).showDirectoryPicker?.({ id: "musica", mode: "read" })) ?? null
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return null;
    throw error;
  }
}

export async function readFolder(handle: FileSystemDirectoryHandle): Promise<MusicFolder> {
  const files: FolderFile[] = [];
  const walk = async (folder: FileSystemDirectoryHandle, before: string) => {
    for await (const entry of (folder as Listable).values()) {
      if (files.length >= MAX_FILES) return;
      // `kind` distingue las dos clases, pero el tipo de TypeScript no lo sabe
      if (entry.kind === "directory") {
        await walk(entry as FileSystemDirectoryHandle, `${before}${entry.name}/`);
      } else if (isAudioFile(entry.name)) {
        const file = entry as FileSystemFileHandle;
        files.push({ path: before + entry.name, load: () => file.getFile() });
      }
    }
  };
  await walk(handle, "");
  return buildFolder(handle.name, files);
}

/** Los archivos elegidos con un <input>: una carpeta entera en la PC, o canciones sueltas en el celular. */
export function folderFromInput(files: File[]): MusicFolder {
  const root = files[0]?.webkitRelativePath.split("/")[0];
  return buildFolder(
    root || es.music.library.picked,
    files.map((file) => ({
      path: file.webkitRelativePath.split("/").slice(1).join("/") || file.name,
      load: () => Promise.resolve(file),
    })),
  );
}

// El recuerdo de la carpeta (no su contenido) queda en IndexedDB, el único lugar que puede guardarla
const STORE = "folders";
const request = <T>(from: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    from.onsuccess = () => resolve(from.result);
    from.onerror = () => reject(from.error);
  });
async function store(mode: IDBTransactionMode) {
  const open = indexedDB.open("wiki-music", 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  const db = await request(open);
  return { db, folders: db.transaction(STORE, mode).objectStore(STORE) };
}

export async function rememberFolder(scope: string, handle: FolderHandle): Promise<void> {
  try {
    const { db, folders } = await store("readwrite");
    await request(folders.put(handle, scope));
    db.close();
  } catch {
    // sin IndexedDB (modo privado): se elige de nuevo la próxima vez
  }
}
export async function rememberedFolder(scope: string): Promise<FolderHandle | null> {
  try {
    const { db, folders } = await store("readonly");
    const found = await request<FolderHandle | undefined>(folders.get(scope));
    db.close();
    return found ?? null;
  } catch {
    return null;
  }
}
