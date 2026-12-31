import { Database, LayoutTemplate, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { MappingEditor } from '@/features/notion/components/mapping-editor';
import { OptionList } from '@/features/notion/components/option-sheet';
import {
  suggestMapping,
  type DataSourceSummary,
  type NotionMapping,
} from '@/features/notion/mapping-config';
import { useNotionConnection, useNotionCredentials } from '@/features/notion/use-notion-connection';
import {
  useCreateTemplate,
  useDataSources,
  useSaveMapping,
  useSharedPages,
} from '@/features/notion/use-notion-setup';
import { useTheme } from '@/hooks/use-theme';

import { StepHeader } from './step-header';
import { describeError } from '@/features/notion/describe-error';

type Step = 'choice' | 'template' | 'existing';

/** Connected, but no journal yet: create one, or point at an existing one. */
export function ChooseDatabase({ doneLabel = 'はじめる' }: { doneLabel?: string }) {
  const [step, setStep] = useState<Step>('choice');
  const back = () => setStep('choice');
  if (step === 'template') return <TemplateStep onBack={back} />;
  if (step === 'existing') return <ExistingStep onBack={back} doneLabel={doneLabel} />;
  return <Choice onChoose={setStep} />;
}

function Choice({ onChoose }: { onChoose: (step: Step) => void }) {
  const workspaceName = useNotionCredentials()?.workspaceName;
  const { disconnect } = useNotionConnection();
  return (
    <View style={styles.step}>
      <StepHeader
        title="日記の置き場所"
        description={
          workspaceName ? `「${workspaceName}」につながりました。` : 'Notionにつながりました。'
        }
      />
      <ChoiceCard
        icon={LayoutTemplate}
        title="テンプレートを使う"
        description="日記・ふりかえり・タスクのデータベースを、Notionに新しく作ります"
        onPress={() => onChoose('template')}
      />
      <ChoiceCard
        icon={Database}
        title="いまあるデータベースを選ぶ"
        description="Notionで続けている日記に、そのまま書き足していきます"
        onPress={() => onChoose('existing')}
      />
      <Pressable
        onPress={() => disconnect.mutate()}
        accessibilityRole="button"
        hitSlop={8}
        style={styles.link}>
        <ThemedText type="small" themeColor="textSecondary">
          別のNotionにつなぐ
        </ThemedText>
      </Pressable>
    </View>
  );
}

type ChoiceCardProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  onPress: () => void;
};

function ChoiceCard({ icon: Icon, title, description, onPress }: ChoiceCardProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.7 : 1 },
      ]}>
      <Icon size={22} color={theme.text} strokeWidth={1.8} />
      <View style={styles.cardText}>
        <ThemedText style={styles.cardTitle}>{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {description}
        </ThemedText>
      </View>
    </Pressable>
  );
}

function TemplateStep({ onBack }: { onBack: () => void }) {
  const theme = useTheme();
  const pages = useSharedPages();
  const create = useCreateTemplate();
  return (
    <View style={styles.step}>
      <StepHeader
        title="どこに作りますか？"
        description="選んだページの中に、3つのデータベースを作ります。"
        onBack={create.isPending ? undefined : onBack}
      />
      {create.error && (
        <ThemedText type="small" style={{ color: theme.danger }} selectable>
          作れませんでした: {describeError(create.error)}
        </ThemedText>
      )}
      {create.isPending ? (
        <View style={styles.creating}>
          <ActivityIndicator color={theme.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary">
            Notionにデータベースを作っています…
          </ThemedText>
        </View>
      ) : (
        <>
          <OptionList
            options={(pages.data ?? []).map((page) => ({ key: page.id, label: page.title }))}
            loading={pages.isLoading}
            error={pages.error}
            emptyText="使えるページがありません。Notionで置き場所にするページを開き、右上の「…」→「接続」から、このアプリの接続を追加してください。"
            onSelect={(pageId) => create.mutate(pageId)}
          />
          {!pages.isLoading && (
            <ReloadLink busy={pages.isFetching} onPress={() => void pages.refetch()} />
          )}
        </>
      )}
    </View>
  );
}

function ExistingStep({ onBack, doneLabel }: { onBack: () => void; doneLabel: string }) {
  const theme = useTheme();
  const sources = useDataSources();
  return (
    <View style={styles.step}>
      <StepHeader
        title="いまある日記を使う"
        description="どの列に何を書くかを確かめてください。使わない項目は、アプリにも出ません。"
        onBack={onBack}
      />
      {sources.isLoading ? (
        <ActivityIndicator color={theme.textSecondary} />
      ) : (
        // Remounted when the first list arrives, so its suggestion is used.
        <ExistingForm
          key={sources.data ? 'loaded' : 'empty'}
          sources={sources.data ?? []}
          doneLabel={doneLabel}
        />
      )}
      {sources.error && !sources.data && (
        <ThemedText type="small" style={{ color: theme.danger }} selectable>
          Notionから読み込めませんでした: {describeError(sources.error)}
        </ThemedText>
      )}
    </View>
  );
}

type ExistingFormProps = { sources: DataSourceSummary[]; doneLabel: string };

function ExistingForm({ sources, doneLabel }: ExistingFormProps) {
  const save = useSaveMapping();
  const [mapping, setMapping] = useState<NotionMapping>(() => suggestMapping(sources));
  const [saving, setSaving] = useState(false);

  const start = async () => {
    setSaving(true);
    try {
      // The app takes over from here: having a journal ends onboarding.
      await save(mapping);
    } catch (error) {
      Alert.alert('設定を保存できませんでした', describeError(error));
      setSaving(false);
    }
  };

  return (
    <>
      <MappingEditor mapping={mapping} onChange={setMapping} />
      <PillButton
        label={doneLabel}
        disabled={!mapping.daily}
        busy={saving}
        onPress={() => void start()}
      />
      <ThemedText style={styles.note} themeColor="textSecondary">
        あとから設定で変えられます
      </ThemedText>
    </>
  );
}

function ReloadLink({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      hitSlop={8}
      style={styles.link}>
      <ThemedText type="small" themeColor="textSecondary">
        {busy ? '読み込み中…' : 'もう一度読み込む'}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  step: {
    gap: 20,
  },
  card: {
    flexDirection: 'row',
    gap: 14,
    padding: 18,
    borderRadius: Radius.md,
  },
  cardText: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontWeight: '700',
  },
  creating: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 32,
  },
  link: {
    alignSelf: 'center',
  },
  note: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
});
