import { App, TFile, normalizePath } from "obsidian";
import type { JournalSettings } from "../types";
import { errorMessage, isAlreadyExists } from "../utils/errors";
import { attachmentFolderForDate, isValidVaultFolder } from "../utils/paths";
import {
  createMediaFileName,
  mediaExtension,
  normalizeWikiLink,
} from "../utils/wiki";
import { createSafeUid } from "../utils/id";

export interface SavedMedia {
  link: string;
  path: string;
}

function fileExtension(path: string): string {
  const match = /\.([a-z0-9]{2,5})$/i.exec(path);
  return match?.[1]?.toLowerCase() ?? "bin";
}

function splitExtension(path: string): { stem: string; extension: string } {
  const match = /^(.*)\.([a-z0-9]{2,5})$/i.exec(path);
  if (!match?.[1] || !match[2]) {
    return { stem: path, extension: "bin" };
  }

  return { stem: match[1], extension: match[2].toLowerCase() };
}

export class MediaService {
  constructor(
    private readonly app: App,
    private readonly getSettings: () => JournalSettings,
  ) {}

  async ensureAttachmentFolder(date: string): Promise<void> {
    const settings = this.getSettings();
    if (!isValidVaultFolder(settings.attachmentsFolder)) {
      throw new Error("Некорректное имя папки для вложений");
    }

    const folder = normalizePath(attachmentFolderForDate(settings, date));
    if (this.app.vault.getAbstractFileByPath(folder)) {
      return;
    }

    try {
      await this.app.vault.createFolder(folder);
    } catch (error) {
      if (!this.app.vault.getAbstractFileByPath(folder) && !isAlreadyExists(error)) {
        throw new Error(
          `Не удалось создать папку вложений: ${errorMessage(error)}`,
        );
      }
    }
  }

  async savePhoto(date: string, file: File): Promise<SavedMedia> {
    return this.saveBinary(date, {
      name: file.name,
      mimeType: file.type || `image/${fileExtension(file.name)}`,
      data: await file.arrayBuffer(),
    });
  }

  async saveAudio(date: string, blob: Blob): Promise<SavedMedia> {
    const data = await blob.arrayBuffer();
    return this.saveBinary(date, {
      name: `voice-${date}-${createSafeUid()}`,
      mimeType: blob.type || "audio/webm",
      data,
    });
  }

  private async saveBinary(
    date: string,
    input: {
      name: string;
      mimeType: string;
      data: ArrayBuffer;
    },
  ): Promise<SavedMedia> {
    if (input.data.byteLength === 0) {
      throw new Error("Файл пуст или не был получен полностью");
    }

    await this.ensureAttachmentFolder(date);
    const settings = this.getSettings();
    const extension = mediaExtension(input.name, input.mimeType);
    const baseName = createMediaFileName(date, input.name, extension);
    const folder = normalizePath(attachmentFolderForDate(settings, date));
    let candidate = normalizePath(`${folder}/${baseName}`);

    let attempt = 0;
    while (this.app.vault.getAbstractFileByPath(candidate) instanceof TFile) {
      attempt += 1;
      const { stem, extension: currentExtension } = splitExtension(candidate);
      candidate = normalizePath(
        `${stem}_${createSafeUid().slice(0, 4)}.${currentExtension || extension}`,
      );

      if (attempt > 50) {
        throw new Error("Не удалось создать уникальное имя файла");
      }
    }

    try {
      await this.app.vault.createBinary(candidate, input.data);
    } catch (error) {
      throw new Error(`Не удалось сохранить файл: ${errorMessage(error)}`);
    }

    const link = normalizeWikiLink(candidate);
    if (!link) {
      throw new Error("Сохранённый файл имеет некорректный путь");
    }

    return { link, path: candidate };
  }
}
