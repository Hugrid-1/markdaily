import { t } from "../i18n";
export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  return t("errors.unknown");
}

export function isAlreadyExists(error: unknown): boolean {
  const message = errorMessage(error).toLocaleLowerCase();
  return (
    message.includes("already exists") ||
    message.includes("folder already exists") ||
    message.includes("file already exists") ||
    message.includes("already exist")
  );
}

export function withContext(
  context: string,
  error: unknown,
): Error {
  const wrapped = new Error(`${context}: ${errorMessage(error)}`, {
    cause: error,
  });
  return wrapped;
}
