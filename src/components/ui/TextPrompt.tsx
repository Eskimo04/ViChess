import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { create } from 'zustand';

import { radius, spacing, useAppTheme } from '@/theme';
import { Button } from './Button';
import { AppText } from './Text';

export interface PromptRequest {
  title: string;
  message?: string;
  initialValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  /** Lets the user confirm an empty text (e.g. to clear a comment). */
  allowEmpty?: boolean;
  multiline?: boolean;
  maxLength?: number;
}

interface PendingPrompt extends PromptRequest {
  id: number;
  resolve: (value: string | null) => void;
}

const usePromptStore = create<{ prompt: PendingPrompt | null }>(() => ({ prompt: null }));
let nextId = 1;

/** Asks for a line of text. Resolves null when cancelled. */
export function promptText(request: PromptRequest): Promise<string | null> {
  return new Promise((resolve) => {
    usePromptStore.getState().prompt?.resolve(null);
    usePromptStore.setState({ prompt: { ...request, id: nextId++, resolve } });
  });
}

const finish = (value: string | null) => {
  const prompt = usePromptStore.getState().prompt;
  usePromptStore.setState({ prompt: null });
  prompt?.resolve(value);
};

/** Rendered once at the root. */
export function TextPromptHost() {
  const prompt = usePromptStore((s) => s.prompt);
  if (!prompt) return null;
  return <PromptDialog key={prompt.id} prompt={prompt} />;
}

function PromptDialog({ prompt }: { prompt: PendingPrompt }) {
  const { colors, dark } = useAppTheme();
  const [value, setValue] = useState(prompt.initialValue ?? '');
  const canSave = prompt.allowEmpty || value.trim().length > 0;
  const save = () => {
    if (canSave) finish(value.trim());
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={() => finish(null)} statusBarTranslucent>
      <Animated.View entering={FadeIn.duration(140)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => finish(null)} accessibilityLabel="Cancel" />
      </Animated.View>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.center}
        pointerEvents="box-none"
      >
        <Animated.View
          entering={ZoomIn.duration(160)}
          style={[styles.dialog, { backgroundColor: dark ? colors.surfaceRaised : colors.surface }]}
          accessibilityViewIsModal
        >
          <AppText variant="headline">{prompt.title}</AppText>
          {prompt.message ? (
            <AppText variant="footnote" tone="secondary">
              {prompt.message}
            </AppText>
          ) : null}
          <TextInput
            value={value}
            onChangeText={setValue}
            placeholder={prompt.placeholder}
            placeholderTextColor={colors.textTertiary}
            autoFocus
            selectTextOnFocus
            multiline={prompt.multiline}
            maxLength={prompt.maxLength ?? 200}
            returnKeyType="done"
            submitBehavior={prompt.multiline ? 'newline' : 'submit'}
            onSubmitEditing={prompt.multiline ? undefined : save}
            style={[
              styles.input,
              prompt.multiline ? styles.multiline : null,
              { color: colors.text, backgroundColor: colors.surfaceAlt },
            ]}
            accessibilityLabel={prompt.title}
          />
          <View style={styles.buttons}>
            <Button title="Cancel" variant="gray" onPress={() => finish(null)} style={styles.button} />
            <Button title={prompt.confirmLabel ?? 'Save'} onPress={save} disabled={!canSave} style={styles.button} />
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.md,
  },
  input: {
    height: 44,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  multiline: {
    height: 96,
    paddingTop: spacing.sm,
    textAlignVertical: 'top',
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  button: {
    flex: 1,
  },
});
