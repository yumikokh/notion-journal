import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import {
  rankDataSources,
  suggestDailyMapping,
  suggestReflectionMapping,
  type DataSourceSummary,
  type NotionMapping,
} from '../mapping-config';
import {
  columnsOfType,
  dailyFields,
  isColumnMissing,
  reflectionFields,
  withDailyField,
  withHabit,
  withReflectionField,
  type DailyFieldKey,
  type FieldRow,
  type ReflectionFieldKey,
} from '../mapping-editor-helpers';
import { useDataSource, useDataSources } from '../use-notion-setup';
import { OptionSheet, type SheetOption } from './option-sheet';

type Section = keyof NotionMapping;

type Picking =
  | { what: 'source'; section: Section }
  | { what: 'daily'; field: FieldRow<DailyFieldKey> }
  | { what: 'reflection'; field: FieldRow<ReflectionFieldKey> };

const NONE = '__none__';

type MappingEditorProps = {
  mapping: NotionMapping;
  onChange: (mapping: NotionMapping) => void;
};

/**
 * Which database is the journal, which holds the reflections, and which
 * column is what. A field left without a column is simply not used, and its
 * feature stays out of the app.
 */
export function MappingEditor({ mapping, onChange }: MappingEditorProps) {
  const [picking, setPicking] = useState<Picking | null>(null);
  const dailySource = useDataSource(mapping.daily?.dataSourceId);
  const reflectionSource = useDataSource(mapping.reflection?.dataSourceId);

  const change = (next: NotionMapping) => {
    setPicking(null);
    onChange(next);
  };

  const { daily, reflection } = mapping;
  // Until the columns have loaded, the ones already chosen are all we know.
  const habitColumns = dailySource.data
    ? columnsOfType(dailySource.data, 'checkbox').map((column) => column.name)
    : (daily?.properties.habits ?? []);

  return (
    <View style={styles.sections}>
      <Card
        title="日記"
        sourceName={daily?.dataSourceName ?? null}
        onPickSource={() => setPicking({ what: 'source', section: 'daily' })}>
        {daily && (
          <>
            {dailyFields(daily).map((field) => (
              <Row
                key={field.key}
                label={field.label}
                value={field.current}
                missing={isColumnMissing(dailySource.data, field.current)}
                onPress={() => setPicking({ what: 'daily', field })}
              />
            ))}
            {habitColumns.length > 0 && (
              <ThemedText type="small" themeColor="textSecondary" style={styles.habitsLabel}>
                習慣として記録するチェックボックス
              </ThemedText>
            )}
            {habitColumns.map((column) => (
              <View key={column} style={styles.row}>
                <ThemedText style={styles.flex}>{column}</ThemedText>
                <Switch
                  style={styles.switch}
                  value={daily.properties.habits.includes(column)}
                  disabled={!dailySource.data}
                  accessibilityLabel={column}
                  onValueChange={(tracked) =>
                    dailySource.data &&
                    change({
                      ...mapping,
                      daily: withHabit(daily, dailySource.data, column, tracked),
                    })
                  }
                />
              </View>
            ))}
          </>
        )}
      </Card>

      <Card
        title="週のふりかえり"
        sourceName={reflection?.dataSourceName ?? null}
        emptyName="使わない"
        onPickSource={() => setPicking({ what: 'source', section: 'reflection' })}>
        {reflection &&
          reflectionFields(reflection).map((field) => (
            <Row
              key={field.key}
              label={field.label}
              value={field.current}
              missing={isColumnMissing(reflectionSource.data, field.current)}
              onPress={() => setPicking({ what: 'reflection', field })}
            />
          ))}
      </Card>

      {picking?.what === 'source' && (
        <SourceSheet
          section={picking.section}
          currentId={mapping[picking.section]?.dataSourceId ?? null}
          onClose={() => setPicking(null)}
          onSelect={(source) =>
            change(
              picking.section === 'daily'
                ? { ...mapping, daily: source ? suggestDailyMapping(source) : null }
                : { ...mapping, reflection: source ? suggestReflectionMapping(source) : null },
            )
          }
        />
      )}
      {picking?.what === 'daily' && daily && (
        <ColumnSheet
          field={picking.field}
          sourceId={daily.dataSourceId}
          onClose={() => setPicking(null)}
          onSelect={(column) =>
            change({ ...mapping, daily: withDailyField(daily, picking.field.key, column) })
          }
        />
      )}
      {picking?.what === 'reflection' && reflection && (
        <ColumnSheet
          field={picking.field}
          sourceId={reflection.dataSourceId}
          onClose={() => setPicking(null)}
          onSelect={(column) =>
            change({
              ...mapping,
              reflection: withReflectionField(reflection, picking.field.key, column),
            })
          }
        />
      )}
    </View>
  );
}

type CardProps = {
  title: string;
  sourceName: string | null;
  emptyName?: string;
  onPickSource: () => void;
  children: React.ReactNode;
};

function Card({ title, sourceName, emptyName = '選んでください', onPickSource, children }: CardProps) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {title}
      </ThemedText>
      <Row label="データベース" value={sourceName ?? emptyName} onPress={onPickSource} />
      {children}
    </View>
  );
}

type RowProps = {
  label: string;
  value: string | null;
  missing?: boolean;
  onPress: () => void;
};

function Row({ label, value, missing = false, onPress }: RowProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value ?? '使わない'}`}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <ThemedText>{label}</ThemedText>
      <View style={styles.value}>
        <ThemedText
          type="small"
          themeColor="textSecondary"
          numberOfLines={1}
          style={[styles.valueText, missing && { color: theme.danger }]}>
          {missing ? `${value}（見つかりません）` : (value ?? '使わない')}
        </ThemedText>
        <ChevronRight size={16} color={theme.textSecondary} strokeWidth={1.8} />
      </View>
    </Pressable>
  );
}

type SourceSheetProps = {
  section: Section;
  currentId: string | null;
  onSelect: (source: DataSourceSummary | null) => void;
  onClose: () => void;
};

function SourceSheet({ section, currentId, onSelect, onClose }: SourceSheetProps) {
  const query = useDataSources();
  const ranked = rankDataSources(query.data ?? [], section);
  const options: SheetOption[] = ranked.map(({ source, recommended }) => ({
    key: source.id,
    label: source.title,
    note: recommended ? '列の構成が合っています' : undefined,
    selected: source.id === currentId,
  }));
  if (section === 'reflection' && options.length > 0) {
    options.push({ key: NONE, label: '使わない', selected: currentId === null });
  }
  return (
    <OptionSheet
      title={section === 'daily' ? '日記のデータベース' : 'ふりかえりのデータベース'}
      options={options}
      loading={query.isLoading}
      error={query.error}
      emptyText={
        '日付の列があるデータベースが見つかりません。\n' +
        'Notionでデータベースを開き、右上の「…」→「接続」から、このアプリの接続を追加してください。追加したら、下に引っぱって更新します。'
      }
      onRefresh={() => void query.refetch()}
      onSelect={(key) => onSelect(ranked.find(({ source }) => source.id === key)?.source ?? null)}
      onClose={onClose}
    />
  );
}

type ColumnSheetProps = {
  field: FieldRow<string>;
  sourceId: string;
  onSelect: (column: DataSourceSummary['properties'][number] | null) => void;
  onClose: () => void;
};

function ColumnSheet({ field, sourceId, onSelect, onClose }: ColumnSheetProps) {
  // Subscribing here reads the columns again each time the sheet opens.
  const source = useDataSource(sourceId);
  const columns = source.data ? columnsOfType(source.data, field.type) : [];
  const options: SheetOption[] = columns.map((column) => ({
    key: column.name,
    label: column.name,
    selected: column.name === field.current,
  }));
  if (!field.required && source.data) {
    options.push({ key: NONE, label: '使わない', selected: field.current === null });
  }
  return (
    <OptionSheet
      title={field.label}
      options={options}
      loading={source.isLoading}
      error={source.error}
      emptyText="使える列がありません。"
      onRefresh={() => void source.refetch()}
      onSelect={(key) => onSelect(columns.find((column) => column.name === key) ?? null)}
      onClose={onClose}
    />
  );
}

const styles = StyleSheet.create({
  // React Native pins switches to the top of their row.
  switch: {
    alignSelf: 'center',
  },
  flex: {
    flex: 1,
  },
  sections: {
    gap: Spacing.three,
  },
  card: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    minHeight: 40,
  },
  value: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  valueText: {
    flexShrink: 1,
  },
  habitsLabel: {
    marginTop: Spacing.two,
  },
});
