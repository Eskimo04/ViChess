import { Alert } from 'react-native';

export interface ConfirmOptions {
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

/** Native confirmation dialog. Resolves true when confirmed. */
export function confirmAsync(title: string, message?: string, options: ConfirmOptions = {}): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: options.cancelLabel ?? 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        {
          text: options.confirmLabel ?? 'OK',
          style: options.destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** Simple message with an OK button. */
export function alertMessage(title: string, message?: string) {
  Alert.alert(title, message);
}
