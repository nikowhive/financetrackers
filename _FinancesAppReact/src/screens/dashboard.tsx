import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useLocalDb } from '@/hooks/use-local-db';
import { useTheme } from '@/hooks/use-theme';
import {
  computeAccountBalance,
  computeMonthCashflow,
  currentMonthKey,
  formatMoney,
  formatMonthLabel,
  formatShortDate,
  getAvailableMonths,
  getUnclosedPreviousMonths,
} from '@/shared/format';
import type { AccountType } from '@/shared/types';

const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  bank: 'Bank',
  cash: 'Cash',
  card: 'Card',
  wallet: 'Wallet',
};

export function DashboardScreen() {
  const theme = useTheme();
  const { data, activeEntityId } = useLocalDb();
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey());

  const entities = useMemo(() => data.entities.filter((e) => !e.is_deleted), [data.entities]);

  const months = useMemo(() => getAvailableMonths(data), [data]);

  const scopedEntities = useMemo(
    () => (activeEntityId === 'all' ? entities : entities.filter((e) => e.id === activeEntityId)),
    [entities, activeEntityId]
  );

  const accounts = useMemo(() => {
    const scopedIds = new Set(scopedEntities.map((e) => e.id));
    return data.accounts.filter((a) => !a.is_deleted && scopedIds.has(a.entity_id));
  }, [data.accounts, scopedEntities]);

  const totalCashBalance = useMemo(
    () => Math.round(accounts.reduce((sum, a) => sum + computeAccountBalance(a, data), 0) * 100) / 100,
    [accounts, data]
  );

  const monthFlow = useMemo(
    () => computeMonthCashflow(data, activeEntityId, selectedMonth),
    [data, activeEntityId, selectedMonth]
  );

  const unclosedEntities = useMemo(
    () => getUnclosedPreviousMonths(scopedEntities, data.month_closes),
    [scopedEntities, data.month_closes]
  );

  const entityMap = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);

  const categoryMap = useMemo(
    () => new Map(data.categories.filter((c) => !c.is_deleted).map((c) => [c.id, c])),
    [data.categories]
  );

  const entityRows = useMemo(() => {
    return scopedEntities.map((entity) => {
      const entityAccounts = accounts.filter((a) => a.entity_id === entity.id);
      const balance = Math.round(entityAccounts.reduce((sum, a) => sum + computeAccountBalance(a, data), 0) * 100) / 100;
      const flow = computeMonthCashflow(data, entity.id, selectedMonth);
      return { entity, balance, flow };
    });
  }, [scopedEntities, accounts, data, selectedMonth]);

  const categoryBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    const scopedIds = new Set(scopedEntities.map((e) => e.id));
    for (const tx of data.transactions) {
      if (tx.is_deleted || tx.direction !== 'out') continue;
      if (!scopedIds.has(tx.entity_id)) continue;
      if (!tx.occurred_on.startsWith(selectedMonth)) continue;
      const key = tx.category_id ?? 'uncategorized';
      totals.set(key, (totals.get(key) ?? 0) + tx.amount);
    }
    const rows = Array.from(totals.entries())
      .map(([categoryId, amount]) => ({
        categoryId,
        name: categoryMap.get(categoryId)?.name ?? 'Uncategorized',
        amount: Math.round(amount * 100) / 100,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
    const max = rows.reduce((m, r) => Math.max(m, r.amount), 0);
    return { rows, max };
  }, [data.transactions, scopedEntities, selectedMonth, categoryMap]);

  const recentTx = useMemo(() => {
    const scopedIds = new Set(scopedEntities.map((e) => e.id));
    return data.transactions
      .filter((tx) => !tx.is_deleted && scopedIds.has(tx.entity_id))
      .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))
      .slice(0, 6);
  }, [data.transactions, scopedEntities]);

  const currency = scopedEntities[0]?.currency ?? 'USD';

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: Spacing.six + BottomTabInset }]}
    >
      <View style={styles.pageInner}>
        <View style={styles.header}>
          <ThemedText type="title">Dashboard</ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.monthPicker}>
            {months.map((monthKey) => {
              const selected = monthKey === selectedMonth;
              return (
                <Pressable
                  key={monthKey}
                  onPress={() => setSelectedMonth(monthKey)}
                  style={[
                    styles.monthChip,
                    { backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement },
                  ]}
                >
                  <ThemedText type="smallBold" themeColor={selected ? 'text' : 'textSecondary'}>
                    {formatMonthLabel(monthKey)}
                  </ThemedText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {unclosedEntities.length > 0 && (
          <ThemedView type="backgroundElement" style={styles.warningBanner}>
            <ThemedText type="smallBold">
              {unclosedEntities.length === 1
                ? `${unclosedEntities[0].name} has an unclosed previous month.`
                : `${unclosedEntities.length} entities have an unclosed previous month.`}
            </ThemedText>
          </ThemedView>
        )}

        <View style={styles.kpiRow}>
          <KpiCard label="Cash Balance" value={formatMoney(totalCashBalance, currency)} />
          <KpiCard label="Income" value={formatMoney(monthFlow.income, currency)} />
          <KpiCard label="Expense" value={formatMoney(monthFlow.expense, currency)} />
          <KpiCard
            label="Net"
            value={formatMoney(monthFlow.net, currency, true)}
            valueColor={monthFlow.net >= 0 ? '#2e7d32' : '#c62828'}
          />
        </View>

        <ThemedText type="subtitle" style={styles.sectionTitle}>
          By Entity
        </ThemedText>
        <ThemedView type="backgroundElement" style={styles.card}>
          {entityRows.map(({ entity, balance, flow }, index) => (
            <View
              key={entity.id}
              style={[styles.entityRow, index < entityRows.length - 1 && styles.rowDivider]}
            >
              <View style={[styles.colorDot, { backgroundColor: entity.color_accent || theme.textSecondary }]} />
              <View style={styles.entityRowText}>
                <ThemedText type="smallBold">{entity.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {entity.type === 'business' ? 'Business' : 'Personal'}
                </ThemedText>
              </View>
              <View style={styles.entityRowNumbers}>
                <ThemedText type="smallBold">{formatMoney(balance, entity.currency)}</ThemedText>
                <ThemedText type="small" themeColor={flow.net >= 0 ? 'text' : 'textSecondary'}>
                  {formatMoney(flow.net, entity.currency, true)} this month
                </ThemedText>
              </View>
            </View>
          ))}
          {entityRows.length === 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              No entities yet.
            </ThemedText>
          )}
        </ThemedView>

        <ThemedText type="subtitle" style={styles.sectionTitle}>
          Account Balances
        </ThemedText>
        <View style={styles.accountsGrid}>
          {accounts.map((account) => {
            const entity = entityMap.get(account.entity_id);
            return (
              <ThemedView key={account.id} type="backgroundElement" style={styles.accountCard}>
                <ThemedText type="small" themeColor="textSecondary">
                  {ACCOUNT_TYPE_LABEL[account.type]}
                  {account.last_four ? ` •${account.last_four}` : ''}
                </ThemedText>
                <ThemedText type="smallBold">{account.name}</ThemedText>
                <ThemedText type="default">{formatMoney(computeAccountBalance(account, data), account.currency)}</ThemedText>
                {entity && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {entity.name}
                  </ThemedText>
                )}
              </ThemedView>
            );
          })}
          {accounts.length === 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              No accounts yet.
            </ThemedText>
          )}
        </View>

        <ThemedText type="subtitle" style={styles.sectionTitle}>
          Top Categories ({formatMonthLabel(selectedMonth)})
        </ThemedText>
        <ThemedView type="backgroundElement" style={styles.card}>
          {categoryBreakdown.rows.map((row) => (
            <View key={row.categoryId} style={styles.categoryRow}>
              <View style={styles.categoryRowHeader}>
                <ThemedText type="small">{row.name}</ThemedText>
                <ThemedText type="smallBold">{formatMoney(row.amount, currency)}</ThemedText>
              </View>
              <View style={[styles.barTrack, { backgroundColor: theme.background }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${categoryBreakdown.max > 0 ? (row.amount / categoryBreakdown.max) * 100 : 0}%`,
                      backgroundColor: theme.textSecondary,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
          {categoryBreakdown.rows.length === 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              No expenses recorded this month.
            </ThemedText>
          )}
        </ThemedView>

        <ThemedText type="subtitle" style={styles.sectionTitle}>
          Recent Activity
        </ThemedText>
        <ThemedView type="backgroundElement" style={styles.card}>
          {recentTx.map((tx, index) => {
            const category = tx.category_id ? categoryMap.get(tx.category_id) : undefined;
            const entity = entityMap.get(tx.entity_id);
            return (
              <View
                key={tx.id}
                style={[styles.txRow, index < recentTx.length - 1 && styles.rowDivider]}
              >
                <View style={styles.entityRowText}>
                  <ThemedText type="small">{category?.name ?? 'Uncategorized'}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {entity?.name ?? ''} · {formatShortDate(tx.occurred_on)}
                  </ThemedText>
                </View>
                <ThemedText type="smallBold" themeColor={tx.direction === 'in' ? 'text' : 'textSecondary'}>
                  {formatMoney(tx.direction === 'in' ? tx.amount : -tx.amount, currency, true)}
                </ThemedText>
              </View>
            );
          })}
          {recentTx.length === 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              No recent activity.
            </ThemedText>
          )}
        </ThemedView>
      </View>
    </ScrollView>
  );
}

function KpiCard({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <ThemedView type="backgroundElement" style={styles.kpiCard}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="subtitle" style={valueColor ? { color: valueColor } : undefined}>
        {value}
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    alignItems: 'center',
  },
  pageInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
    gap: Spacing.four,
  },
  header: {
    gap: Spacing.two,
    paddingTop: Spacing.four,
  },
  monthPicker: {
    flexGrow: 0,
  },
  monthChip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.three,
    marginRight: Spacing.two,
  },
  warningBanner: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
  },
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  kpiCard: {
    flexGrow: 1,
    flexBasis: '45%',
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.half,
  },
  sectionTitle: {
    marginBottom: -Spacing.two,
  },
  card: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  entityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.3)',
  },
  colorDot: {
    width: Spacing.three,
    height: Spacing.three,
    borderRadius: Spacing.three,
  },
  entityRowText: {
    flex: 1,
    gap: Spacing.half,
  },
  entityRowNumbers: {
    alignItems: 'flex-end',
    gap: Spacing.half,
  },
  accountsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  accountCard: {
    flexGrow: 1,
    flexBasis: '45%',
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.half,
  },
  categoryRow: {
    gap: Spacing.two,
  },
  categoryRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  barTrack: {
    height: Spacing.two,
    borderRadius: Spacing.two,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: Spacing.two,
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
});
