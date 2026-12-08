import type { ConfirmOptions } from './dialogs';

export type { ConfirmOptions } from './dialogs';

export function confirmAsync(title: string, message?: string, _options: ConfirmOptions = {}): Promise<boolean> {
  return Promise.resolve(window.confirm(message ? `${title}\n\n${message}` : title));
}

export function alertMessage(title: string, message?: string) {
  window.alert(message ? `${title}\n\n${message}` : title);
}
