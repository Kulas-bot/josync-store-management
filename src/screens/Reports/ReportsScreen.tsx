import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import HeaderBar from '../../components/HeaderBar';
import BottomTabBar, { useBottomBarHeight } from '../../components/BottomTabBar';
import FeatureIcon from '../../components/FeatureIcon';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import {
  reportService,
  InventoryReport,
  BorrowerReport,
  ShoppingListReport,
} from '../../services/reportService';
import { getTodayPHDateString, parsePHDateToParts } from '../../utils/date';

function getCurrentPHWeekRange(): { startWeek: string; endWeek: string } {
  const todayStr = getTodayPHDateString();
  const parts = parsePHDateToParts(todayStr);
  if (!parts) {
    return { startWeek: todayStr, endWeek: todayStr };
  }

  const base = new Date(Date.UTC(parts.year, parts.month, parts.day));
  const dayOfWeek = base.getUTCDay(); // 0 = Sun, 1 = Mon ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(base);
  monday.setUTCDate(base.getUTCDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate()
    ).padStart(2, '0')}`;

  return { startWeek: fmt(monday), endWeek: fmt(sunday) };
}

function formatPeso(amount: number): string {
  return `₱${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ReportsScreen({ navigation }: any) {
  const bottomBarHeight = useBottomBarHeight();
  const [inventory, setInventory] = useState<InventoryReport | null>(null);
  const [shopping, setShopping] = useState<ShoppingListReport | null>(null);
  const [borrowers, setBorrowers] = useState<BorrowerReport | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReports = async () => {
    try {
      setLoading(true);
      const { startWeek, endWeek } = getCurrentPHWeekRange();

      const [inv, shop, borr] = await Promise.all([
        reportService.getInventoryReport(),
        reportService.getShoppingListReport(),
        reportService.getBorrowerReport(startWeek, endWeek),
      ]);

      setInventory(inv);
      setShopping(shop);
      setBorrowers(borr);
    } catch (e) {
      console.error('[Reports] Failed to load reports:', e);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadReports();
    }, [])
  );

  const restockCount = (inventory?.lowStockCount || 0) + (inventory?.outOfStockCount || 0);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" backgroundColor={COLORS.background} />

      <HeaderBar onBack={() => navigation.goBack()} />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: bottomBarHeight + SPACING.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.subheader}>
          <Text style={styles.subheaderTitle}>Reports</Text>
          <Text style={styles.subheaderSubtitle}>
            Overview of product availability, shopping progress, and customer debts.
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* 1. Product Availability Summary */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <FeatureIcon feature="inventory" size={18} color={COLORS.primary} />
                <Text style={styles.cardTitle}>Product Availability</Text>
              </View>

              <View style={styles.metricRow}>
                <View style={styles.labelWithDot}>
                  <View style={[styles.dot, { backgroundColor: '#15803D' }]} />
                  <Text style={styles.metricLabel}>In Stock</Text>
                </View>
                <Text style={styles.metricValue}>
                  {inventory?.highStockCount || 0}{' '}
                  {(inventory?.highStockCount || 0) === 1 ? 'item' : 'items'}
                </Text>
              </View>

              <View style={styles.metricRow}>
                <View style={styles.labelWithDot}>
                  <View style={[styles.dot, { backgroundColor: '#F59E0B' }]} />
                  <Text style={styles.metricLabel}>Low Stock</Text>
                </View>
                <Text style={[styles.metricValue, { color: '#B45309' }]}>
                  {inventory?.lowStockCount || 0}{' '}
                  {(inventory?.lowStockCount || 0) === 1 ? 'item' : 'items'}
                </Text>
              </View>

              <View style={styles.metricRow}>
                <View style={styles.labelWithDot}>
                  <View style={[styles.dot, { backgroundColor: '#DC2626' }]} />
                  <Text style={styles.metricLabel}>Out of Stock</Text>
                </View>
                <Text style={[styles.metricValue, { color: '#C62828' }]}>
                  {inventory?.outOfStockCount || 0}{' '}
                  {(inventory?.outOfStockCount || 0) === 1 ? 'item' : 'items'}
                </Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.summaryFooterRow}>
                <Text style={styles.summaryFooterLabel}>Total Active Products</Text>
                <Text style={styles.summaryFooterValue}>
                  {inventory?.totalActiveProducts || 0}
                </Text>
              </View>

              {restockCount > 0 && (
                <View style={styles.quickLinkRow}>
                  <TouchableOpacity
                    style={styles.chipLinkBtn}
                    activeOpacity={0.8}
                    onPress={() => navigation.navigate('Inventory', { stockFilter: 'low' })}
                  >
                    <Text style={styles.chipLinkText}>View Low Stock</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.chipLinkBtn}
                    activeOpacity={0.8}
                    onPress={() => navigation.navigate('Inventory', { stockFilter: 'out' })}
                  >
                    <Text style={styles.chipLinkText}>View Out of Stock</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* 2. Shopping Activity Summary */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <FeatureIcon feature="shoppingList" size={18} color={COLORS.primary} />
                <Text style={styles.cardTitle}>Shopping Activity</Text>
              </View>

              <View style={styles.metricRow}>
                <Text style={styles.metricLabel}>Items Remaining on Active List</Text>
                <Text style={[styles.metricValue, { color: COLORS.primary }]}>
                  {shopping?.activeListUnpurchasedItems || 0}
                </Text>
              </View>

              <View style={styles.metricRow}>
                <Text style={styles.metricLabel}>Items Bought on Active List</Text>
                <Text style={[styles.metricValue, { color: COLORS.success }]}>
                  {shopping?.activeListPurchasedItems || 0}
                </Text>
              </View>

              <View style={styles.metricRow}>
                <Text style={styles.metricLabel}>Completed Shopping Lists</Text>
                <Text style={styles.metricValue}>
                  {shopping?.completedListsCount || 0}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.primaryActionButton}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('ShoppingList')}
              >
                <FeatureIcon feature="shoppingList" size={16} color="#FFFFFF" />
                <Text style={styles.primaryActionButtonText}>Open Shopping List</Text>
              </TouchableOpacity>
            </View>

            {/* 3. Customer Debt & Weekly Ledger Activity */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <FeatureIcon feature="ledger" size={18} color={COLORS.primary} />
                <Text style={styles.cardTitle}>Customer Debts</Text>
              </View>

              <View style={styles.highlightBox}>
                <Text style={styles.highlightLabel}>Total Outstanding Debt</Text>
                <Text style={styles.highlightValue}>
                  {formatPeso(borrowers?.totalOwedAmount || 0)}
                </Text>
              </View>

              <View style={styles.metricRow}>
                <Text style={styles.metricLabel}>Borrowers With Balance</Text>
                <Text style={styles.metricValue}>
                  {borrowers?.borrowersWithBalance || 0}
                </Text>
              </View>

              <View style={styles.metricRow}>
                <Text style={styles.metricLabel}>Fully Paid Borrowers</Text>
                <Text style={[styles.metricValue, { color: COLORS.success }]}>
                  {borrowers?.borrowersPaid || 0}
                </Text>
              </View>

              <View style={styles.divider} />

              <Text style={styles.subsectionTitle}>This Week's Ledger Activity</Text>

              <View style={styles.metricRow}>
                <Text style={styles.metricLabel}>Borrowed This Week</Text>
                <Text style={[styles.metricValue, { color: COLORS.primary }]}>
                  {formatPeso(borrowers?.totalBorrowedInRange || 0)}
                </Text>
              </View>

              <View style={styles.metricRow}>
                <Text style={styles.metricLabel}>Payments Collected This Week</Text>
                <Text style={[styles.metricValue, { color: COLORS.success }]}>
                  {formatPeso(borrowers?.totalPaymentsInRange || 0)}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.secondaryActionButton}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('Ledger')}
              >
                <Text style={styles.secondaryActionButtonText}>Open Ledger</Text>
                <Feather name="chevron-right" size={16} color={COLORS.primary} />
              </TouchableOpacity>
            </View>
          </>
        )}
      </ScrollView>

      <BottomTabBar activeTab="Reports" navigation={navigation} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  subheader: {
    marginBottom: SPACING.lg,
  },
  subheaderTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  subheaderSubtitle: {
    fontSize: 14,
    color: COLORS.textMuted,
    lineHeight: 20,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: SPACING.md,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
  },
  labelWithDot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  metricLabel: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500',
    flexShrink: 1,
    marginRight: SPACING.sm,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  divider: {
    height: 1,
    backgroundColor: '#EFECE9',
    marginVertical: SPACING.sm,
  },
  summaryFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  summaryFooterLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  summaryFooterValue: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primary,
  },
  quickLinkRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  chipLinkBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: ROUNDS.full,
    backgroundColor: '#FAF5EE',
    borderWidth: 1,
    borderColor: '#E5D5C8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  chipLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  highlightBox: {
    backgroundColor: '#FAF5EE',
    borderRadius: ROUNDS.sm,
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  highlightLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  highlightValue: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
  },
  subsectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginBottom: 4,
    marginTop: 2,
  },
  primaryActionButton: {
    backgroundColor: COLORS.primary,
    borderRadius: ROUNDS.full,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: SPACING.md,
  },
  primaryActionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryActionButton: {
    borderColor: COLORS.primary,
    borderWidth: 1.5,
    borderRadius: ROUNDS.full,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: SPACING.md,
  },
  secondaryActionButtonText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '700',
  },
});
