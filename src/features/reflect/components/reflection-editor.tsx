import { useMutation } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react-native';
import { Alert, StyleSheet, TextInput, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useNotionMapping } from '@/features/notion/use-notion-connection';
import { outbox } from '@/features/outbox/instance';
import { useTheme } from '@/hooks/use-theme';
import { isSupabaseEnvConfigured } from '@/lib/env';
import { invokeAiWeeklyDraft } from '@/lib/supabase';

import { changedFields, useReflectionDraft } from '../use-reflection-draft';
import { useWeekMaterial } from '../use-week-material';
import type { WeekRange } from '../week-range';
import {
  applyAiDraft,
  buildDraftRequest,
  parseWeeklyDraft,
  type WeeklyDraft,
} from '../weekly-draft';
import { hasAnyField, mappedFields, type WeeklyReflection } from '../weekly-reflection';
import { FieldLabel } from './field-label';
import { WeekMaterialCard } from './week-material-card';
import { describeError } from '@/features/notion/describe-error';

type Props = {
  range: WeekRange;
  /** What is saved for the week; blank fields when nothing is. */
  saved: WeeklyReflection;
  /** False while Notion's version isn't known, when saving could overwrite it. */
  canSave: boolean;
  isCurrentWeek: boolean;
  /** Whether this page is on screen (its neighbours are mounted too). */
  active: boolean;
  /** Called after a save, or when the user backs out of editing. */
  onDone: () => void;
  /** Set when there is a saved reflection to go back to. */
  cancellable: boolean;
};

/** Write a week's reflection by hand, with an AI draft as an optional start. */
export function ReflectionEditor({
  range,
  saved,
  canSave,
  isCurrentWeek,
  active,
  onDone,
  cancellable,
}: Props) {
  const theme = useTheme();
  const mapping = useNotionMapping()?.reflection ?? null;
  const fields = mapping ? mappedFields(mapping) : [];
  const { loaded, draft, setField, setSummary, replace, clear } = useReflectionDraft(range.start);
  const material = useWeekMaterial(range, active);

  const current = { ...saved, ...draft.fields };
  const changed = changedFields(draft, saved);
  const hasChanges = Object.keys(changed).length > 0 || draft.summary.trim() !== '';

  const ai = useMutation({
    mutationFn: async (): Promise<WeeklyDraft> => {
      const parsed = parseWeeklyDraft(await invokeAiWeeklyDraft(buildDraftRequest(range, material)));
      if (!parsed) throw new Error('AI returned an invalid draft');
      return parsed;
    },
  });

  const requestDraft = (keepWritten: boolean) => {
    ai.mutate(undefined, {
      onSuccess: (result) => replace(applyAiDraft(result, current, fields, keepWritten)),
    });
  };

  const handleDraft = () => {
    if (!hasAnyField(current)) return requestDraft(true);
    Alert.alert('AIで下書き', 'すでに書いてある欄はどうしますか？', [
      { text: '空いている欄だけ埋める', onPress: () => requestDraft(true) },
      { text: 'すべて書き直す', style: 'destructive', onPress: () => requestDraft(false) },
      { text: 'やめる', style: 'cancel' },
    ]);
  };

  const handleSave = () => {
    void outbox.saveReflection({
      weekStart: range.start,
      weekEnd: range.end,
      fields: changed,
      summary: draft.summary.trim(),
    });
    clear();
    onDone();
  };

  const handleCancel = () => {
    clear();
    onDone();
  };

  const input = [styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }];
  return (
    <View style={styles.root}>
      {!cancellable && material.summary.recordedDays > 0 && (
        <WeekMaterialCard
          title={isCurrentWeek ? '今週の材料' : 'この週の材料'}
          summary={material.summary}
          doneTasks={material.doneTasks}
          eventCount={material.eventCount}
        />
      )}

      {fields.map((key) => (
        <View key={key} style={styles.field}>
          <FieldLabel field={key} />
          <TextInput
            multiline
            scrollEnabled={false}
            textAlignVertical="top"
            editable={loaded}
            value={current[key]}
            onChangeText={(text) => setField(key, text)}
            placeholder="書いてみる…"
            placeholderTextColor={theme.textSecondary}
            style={input}
          />
        </View>
      ))}

      {draft.summary !== '' && (
        <View style={styles.field}>
          <ThemedText type="smallBold">サマリー</ThemedText>
          <TextInput
            multiline
            scrollEnabled={false}
            textAlignVertical="top"
            value={draft.summary}
            onChangeText={setSummary}
            style={input}
          />
        </View>
      )}

      {ai.error && (
        <View style={styles.message}>
          <ThemedText type="small" style={{ color: theme.danger }}>
            下書きをつくれませんでした。自分で書いて保存することはできます。
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" selectable>
            {describeError(ai.error)}
          </ThemedText>
        </View>
      )}

      <View style={styles.actions}>
        {cancellable ? (
          <PillButton
            variant="outlined"
            label="やめる"
            onPress={handleCancel}
            style={styles.action}
          />
        ) : (
          isSupabaseEnvConfigured() && (
            <PillButton
              variant="outlined"
              icon={Sparkles}
              label={ai.isPending ? '下書き中…' : 'AIで下書き'}
              busy={ai.isPending}
              disabled={material.entries.length === 0 || material.isLoading}
              onPress={handleDraft}
              style={styles.action}
            />
          )
        )}
        <PillButton
          label="保存"
          disabled={!canSave || !hasChanges || ai.isPending}
          onPress={handleSave}
          style={styles.action}
        />
      </View>
      {!canSave && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
          Notionとつながったら保存できます。書いた内容はこの端末に残ります。
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 20,
  },
  field: {
    gap: 8,
  },
  input: {
    minHeight: 72,
    padding: 16,
    paddingTop: 16,
    borderRadius: Radius.sm,
    fontSize: 16,
    lineHeight: 24,
  },
  message: {
    gap: Spacing.one,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  action: {
    flex: 1,
  },
  hint: {
    textAlign: 'center',
  },
});
