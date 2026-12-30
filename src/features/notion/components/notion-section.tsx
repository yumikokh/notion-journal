import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isNotionOAuthConfigured } from '@/lib/env';
import { invokeNotionDataSourceGet, invokeNotionDataSourceList } from '@/lib/supabase';

import {
  EMPTY_MAPPING,
  loadNotionMapping,
  saveNotionMapping,
  suggestDailyMapping,
  suggestReflectionMapping,
  type DataSourceSummary,
  type NotionMapping,
} from '../mapping-config';
import {
  authTypeLabel,
  dailyFieldRows,
  propertyOptionsFor,
  reflectionFieldRows,
  withDailyProperty,
  withReflectionProperty,
  type DailyFieldKey,
  type MappedPropertyType,
  type PropertyOption,
  type ReflectionFieldKey,
} from '../mapping-editor-helpers';
import { NotionOAuthCancelledError, useNotionConnection } from '../use-notion-connection';

type MappingSection = 'daily' | 'reflection';

/**
 * Notion settings section: connection card (OAuth / Internal Integration
 * token) + database/property mapping editor. The mapping card only shows
 * once a workspace is connected — there's nothing to map to before that.
 */
export function NotionSection() {
  const { status } = useNotionConnection();
  const connected = status.data?.connected === true;

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
        Notion
      </ThemedText>
      <ConnectionCard />
      {connected && <MappingCard />}
    </View>
  );
}

// --- Connection card ---------------------------------------------------------

function ConnectionCard() {
  const theme = useTheme();
  const { status, connect, connectWithToken, disconnect } = useNotionConnection();
  const [tokenOpen, setTokenOpen] = useState(false);
  const [tokenValue, setTokenValue] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const data = status.data;
  const connected = data?.connected === true;
  const authType = data?.connected === true ? data.authType : undefined;
  const workspaceName = data?.connected === true ? data.workspaceName : undefined;
  const connectedAt = data?.connected === true ? data.connectedAt : undefined;

  const busy = connect.isPending || disconnect.isPending || connectWithToken.isPending;
  const oauthConfigured = isNotionOAuthConfigured();

  const handleConnect = async () => {
    setActionError(null);
    try {
      await connect.mutateAsync();
    } catch (err) {
      if (err instanceof NotionOAuthCancelledError) return;
      setActionError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleTokenSave = async () => {
    const token = tokenValue.trim();
    if (!token) return;
    setActionError(null);
    try {
      await connectWithToken.mutateAsync(token);
      setTokenValue('');
      setTokenOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDisconnect = () => {
    Alert.alert(
      'Notion を切断',
      '保存された認証情報を削除します。再接続するまでジャーナルの読み書きができなくなります。',
      [
        { text: 'キャンセル', style: 'cancel' },
        {
          text: '切断',
          style: 'destructive',
          onPress: async () => {
            setActionError(null);
            try {
              await disconnect.mutateAsync();
            } catch (err) {
              setActionError(err instanceof Error ? err.message : String(err));
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <ThemedText style={styles.cardTitle}>連携状態</ThemedText>
          <StatusLine
            loading={status.isLoading}
            connected={connected}
            authType={authType}
            workspaceName={workspaceName}
            connectedAt={connectedAt ?? null}
            error={status.error}
          />
        </View>
        {busy ? (
          <ActivityIndicator />
        ) : (
          connected &&
          authType !== 'env' && (
            <Pressable
              onPress={handleDisconnect}
              accessibilityRole="button"
              style={[styles.button, { backgroundColor: theme.background }]}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                切断
              </ThemedText>
            </Pressable>
          )
        )}
      </View>

      {connected && authType === 'env' && (
        <ThemedText type="small" themeColor="textSecondary">
          アプリから接続すると自分のNotionに切り替わります。
        </ThemedText>
      )}

      {!connected && !busy && (
        <View style={styles.row}>
          {oauthConfigured && (
            <Pressable
              onPress={handleConnect}
              accessibilityRole="button"
              style={[styles.button, styles.flexButton, { backgroundColor: theme.backgroundSelected }]}>
              <ThemedText type="smallBold">接続</ThemedText>
            </Pressable>
          )}
          <Pressable
            onPress={() => setTokenOpen((v) => !v)}
            accessibilityRole="button"
            style={[styles.button, styles.flexButton, { backgroundColor: theme.background }]}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              {tokenOpen ? 'トークン入力を閉じる' : 'トークンで接続'}
            </ThemedText>
          </Pressable>
        </View>
      )}

      {!connected && tokenOpen && (
        <View style={styles.tokenForm}>
          <TextInput
            value={tokenValue}
            onChangeText={setTokenValue}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Internal Integration Secret"
            placeholderTextColor={theme.textSecondary}
            style={[styles.input, { color: theme.text, backgroundColor: theme.background }]}
          />
          <Pressable
            onPress={handleTokenSave}
            disabled={!tokenValue.trim() || connectWithToken.isPending}
            accessibilityRole="button"
            style={[
              styles.button,
              {
                backgroundColor: theme.backgroundSelected,
                opacity: tokenValue.trim() ? 1 : 0.5,
              },
            ]}>
            <ThemedText type="smallBold">
              {connectWithToken.isPending ? '保存中…' : '保存'}
            </ThemedText>
          </Pressable>
        </View>
      )}

      <ThemedText type="small" themeColor="textSecondary">
        トークンは Supabase 側にのみ保存され、端末には残りません。
      </ThemedText>

      {actionError && (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {actionError}
        </ThemedText>
      )}
    </View>
  );
}

function StatusLine({
  loading,
  connected,
  authType,
  workspaceName,
  connectedAt,
  error,
}: {
  loading: boolean;
  connected: boolean;
  authType?: 'oauth' | 'internal' | 'env';
  workspaceName?: string;
  connectedAt: string | null;
  error: unknown;
}) {
  if (loading) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        確認中…
      </ThemedText>
    );
  }
  if (error) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        状態を取得できませんでした
      </ThemedText>
    );
  }
  if (!connected) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        未接続
      </ThemedText>
    );
  }
  const details = [workspaceName, authType ? authTypeLabel(authType) : undefined].filter(
    (v): v is string => Boolean(v),
  );
  return (
    <ThemedText type="small" themeColor="textSecondary">
      接続済み{details.length ? ` ・ ${details.join(' ・ ')}` : ''}
      {connectedAt ? ` ・ ${formatConnectedAt(connectedAt)}` : ''}
    </ThemedText>
  );
}

function formatConnectedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}/${mm}/${dd}`;
}

// --- Mapping card -------------------------------------------------------------

type FieldModalTarget = { section: MappingSection; key: DailyFieldKey | ReflectionFieldKey };

function MappingCard() {
  const theme = useTheme();
  const queryClient = useQueryClient();

  const [mapping, setMapping] = useState<NotionMapping>(EMPTY_MAPPING);
  const [dbModalSection, setDbModalSection] = useState<MappingSection | null>(null);
  const [fieldModal, setFieldModal] = useState<FieldModalTarget | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [mappingError, setMappingError] = useState<string | null>(null);

  useEffect(() => {
    loadNotionMapping().then(setMapping);
  }, []);

  const handleSelectDataSource = async (
    section: MappingSection,
    ds: { id: string; title: string },
  ) => {
    setSelecting(true);
    setMappingError(null);
    try {
      const summary = await invokeNotionDataSourceGet({ dataSourceId: ds.id });
      const updated: NotionMapping =
        section === 'daily'
          ? { ...mapping, daily: suggestDailyMapping(summary) }
          : { ...mapping, reflection: suggestReflectionMapping(summary) };
      await saveNotionMapping(updated);
      setMapping(updated);
      queryClient.invalidateQueries();
      setDbModalSection(null);
    } catch (err) {
      setMappingError(err instanceof Error ? err.message : String(err));
    } finally {
      setSelecting(false);
    }
  };

  const handleUnsetSection = (section: MappingSection) => {
    const label = section === 'daily' ? '日記DB' : 'ふりかえりDB';
    Alert.alert(`${label}の設定を解除`, '解除すると既定のマッピングに戻ります。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '解除',
        style: 'destructive',
        onPress: async () => {
          const updated: NotionMapping = { ...mapping, [section]: null };
          await saveNotionMapping(updated);
          setMapping(updated);
          queryClient.invalidateQueries();
        },
      },
    ]);
  };

  const activeDataSourceId = fieldModal ? mapping[fieldModal.section]?.dataSourceId : undefined;
  const schemaQuery = useQuery<DataSourceSummary>({
    queryKey: ['notion-datasource', activeDataSourceId],
    queryFn: () => invokeNotionDataSourceGet({ dataSourceId: activeDataSourceId! }),
    enabled: fieldModal !== null && !!activeDataSourceId,
  });

  const fieldRow =
    fieldModal && fieldModal.section === 'daily' && mapping.daily
      ? dailyFieldRows(mapping.daily).find((r) => r.key === fieldModal.key)
      : fieldModal && fieldModal.section === 'reflection' && mapping.reflection
        ? reflectionFieldRows(mapping.reflection).find((r) => r.key === fieldModal.key)
        : undefined;
  const allowUnassign = fieldRow ? 'isHabit' in fieldRow && fieldRow.isHabit : false;
  const fieldOptions: PropertyOption[] =
    schemaQuery.data && fieldRow
      ? propertyOptionsFor(schemaQuery.data.properties, fieldRow.propertyType as MappedPropertyType, allowUnassign)
      : [];

  const handleSelectProperty = async (name: string | null) => {
    if (!fieldModal) return;
    if (fieldModal.section === 'daily' && mapping.daily) {
      const updated: NotionMapping = {
        ...mapping,
        daily: withDailyProperty(mapping.daily, fieldModal.key as DailyFieldKey, name),
      };
      await saveNotionMapping(updated);
      setMapping(updated);
    } else if (fieldModal.section === 'reflection' && mapping.reflection && name != null) {
      const updated: NotionMapping = {
        ...mapping,
        reflection: withReflectionProperty(mapping.reflection, fieldModal.key as ReflectionFieldKey, name),
      };
      await saveNotionMapping(updated);
      setMapping(updated);
    }
    queryClient.invalidateQueries();
    setFieldModal(null);
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText style={styles.cardTitle}>データベース設定</ThemedText>

      <View style={styles.subsection}>
        <DataSourceSectionRow
          label="日記DB"
          current={mapping.daily?.dataSourceName ?? null}
          onChangePress={() => setDbModalSection('daily')}
        />
        {mapping.daily && (
          <>
            <View style={styles.propertyList}>
              {dailyFieldRows(mapping.daily).map((row) => (
                <PropertyRow
                  key={row.key}
                  icon={row.icon}
                  label={row.label}
                  currentName={row.currentName}
                  onPress={() => setFieldModal({ section: 'daily', key: row.key })}
                />
              ))}
            </View>
            <Pressable
              onPress={() => handleUnsetSection('daily')}
              accessibilityRole="button"
              style={styles.unsetButton}>
              <ThemedText type="small" themeColor="textSecondary">
                設定を解除
              </ThemedText>
            </Pressable>
          </>
        )}
      </View>

      <View style={[styles.divider, { backgroundColor: theme.background }]} />

      <View style={styles.subsection}>
        <DataSourceSectionRow
          label="ふりかえりDB"
          current={mapping.reflection?.dataSourceName ?? null}
          onChangePress={() => setDbModalSection('reflection')}
        />
        {mapping.reflection && (
          <>
            <View style={styles.propertyList}>
              {reflectionFieldRows(mapping.reflection).map((row) => (
                <PropertyRow
                  key={row.key}
                  label={row.label}
                  currentName={row.currentName}
                  onPress={() => setFieldModal({ section: 'reflection', key: row.key })}
                />
              ))}
            </View>
            <Pressable
              onPress={() => handleUnsetSection('reflection')}
              accessibilityRole="button"
              style={styles.unsetButton}>
              <ThemedText type="small" themeColor="textSecondary">
                設定を解除
              </ThemedText>
            </Pressable>
          </>
        )}
      </View>

      {mappingError && (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {mappingError}
        </ThemedText>
      )}

      <DataSourceModal
        visible={dbModalSection !== null}
        title={dbModalSection === 'daily' ? '日記DBを選択' : 'ふりかえりDBを選択'}
        onClose={() => setDbModalSection(null)}
        onSelect={(ds) => dbModalSection && handleSelectDataSource(dbModalSection, ds)}
        selecting={selecting}
      />

      <PropertyPickerModal
        visible={fieldModal !== null}
        title={fieldRow?.label ?? ''}
        options={fieldOptions}
        loading={schemaQuery.isLoading}
        error={schemaQuery.error}
        onSelect={handleSelectProperty}
        onClose={() => setFieldModal(null)}
      />
    </View>
  );
}

function DataSourceSectionRow({
  label,
  current,
  onChangePress,
}: {
  label: string;
  current: string | null;
  onChangePress: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <ThemedText style={styles.fieldLabel}>{label}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {current ?? '未設定'}
        </ThemedText>
      </View>
      <Pressable
        onPress={onChangePress}
        accessibilityRole="button"
        style={[styles.smallButton, { backgroundColor: theme.background }]}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          変更
        </ThemedText>
      </Pressable>
    </View>
  );
}

function PropertyRow({
  icon,
  label,
  currentName,
  onPress,
}: {
  icon?: string;
  label: string;
  currentName: string | null;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.propertyRow}>
      <ThemedText type="small">{icon ? `${icon} ${label}` : label}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {currentName ?? '—'}
      </ThemedText>
    </Pressable>
  );
}

// --- Modals -------------------------------------------------------------------

function ModalShell({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.flex} edges={['bottom']}>
        <View style={[styles.modalTopBar, { borderBottomColor: theme.backgroundElement }]}>
          <ThemedText type="subtitle" numberOfLines={1} style={styles.flex}>
            {title}
          </ThemedText>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="閉じる"
            hitSlop={8}>
            <ThemedText type="subtitle" themeColor="textSecondary">
              ✕
            </ThemedText>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function DataSourceModal({
  visible,
  title,
  onClose,
  onSelect,
  selecting,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onSelect: (ds: { id: string; title: string }) => void;
  selecting: boolean;
}) {
  const theme = useTheme();
  const query = useQuery({
    queryKey: ['notion-datasources'],
    queryFn: invokeNotionDataSourceList,
    enabled: visible,
  });

  return (
    <ModalShell visible={visible} title={title} onClose={onClose}>
      {query.isLoading && (
        <View style={styles.centerRow}>
          <ActivityIndicator />
          <ThemedText type="small" themeColor="textSecondary">
            読み込み中…
          </ThemedText>
        </View>
      )}
      {!!query.error && (
        <ThemedText type="small" style={{ color: theme.danger }}>
          一覧を取得できませんでした
        </ThemedText>
      )}
      {query.data && query.data.dataSources.length === 0 && (
        <ThemedText type="small" themeColor="textSecondary">
          Notionでインテグレーションにページを共有してください
        </ThemedText>
      )}
      {query.data?.dataSources.map((ds) => (
        <Pressable
          key={ds.id}
          disabled={selecting}
          onPress={() => onSelect(ds)}
          accessibilityRole="button"
          style={[styles.listItem, { backgroundColor: theme.backgroundElement, opacity: selecting ? 0.5 : 1 }]}>
          <ThemedText type="default">{ds.title}</ThemedText>
        </Pressable>
      ))}
      {selecting && <ActivityIndicator style={styles.selectingIndicator} />}
    </ModalShell>
  );
}

function PropertyPickerModal({
  visible,
  title,
  options,
  loading,
  error,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: PropertyOption[];
  loading: boolean;
  error: unknown;
  onSelect: (name: string | null) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  return (
    <ModalShell visible={visible} title={title} onClose={onClose}>
      {loading && (
        <View style={styles.centerRow}>
          <ActivityIndicator />
          <ThemedText type="small" themeColor="textSecondary">
            読み込み中…
          </ThemedText>
        </View>
      )}
      {!!error && (
        <ThemedText type="small" style={{ color: theme.danger }}>
          プロパティを取得できませんでした
        </ThemedText>
      )}
      {!loading && !error && options.length === 0 && (
        <ThemedText type="small" themeColor="textSecondary">
          対応する型のプロパティが見つかりません
        </ThemedText>
      )}
      {options.map((opt) => (
        <Pressable
          key={opt.name ?? '__unassign__'}
          onPress={() => onSelect(opt.name)}
          accessibilityRole="button"
          style={[styles.listItem, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="default" themeColor={opt.name === null ? 'textSecondary' : 'text'}>
            {opt.label}
          </ThemedText>
        </Pressable>
      ))}
    </ModalShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: {
    gap: Spacing.three,
  },
  sectionLabel: {
    textTransform: 'uppercase',
  },
  card: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cardTitle: {
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 24,
  },
  fieldLabel: {
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 21,
  },
  button: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
  flexButton: {
    flex: 1,
  },
  smallButton: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
  tokenForm: {
    gap: Spacing.two,
  },
  input: {
    padding: Spacing.two,
    borderRadius: Spacing.two,
    fontSize: 14,
    lineHeight: 20,
  },
  subsection: {
    gap: Spacing.two,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  propertyList: {
    gap: Spacing.half,
  },
  propertyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.one,
  },
  unsetButton: {
    alignSelf: 'flex-start',
  },
  modalTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.two,
  },
  modalContent: {
    padding: Spacing.four,
    gap: Spacing.two,
  },
  centerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  listItem: {
    padding: Spacing.three,
    borderRadius: Spacing.two,
  },
  selectingIndicator: {
    marginTop: Spacing.two,
  },
});
