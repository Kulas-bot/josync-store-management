import React, { useState, useCallback } from 'react';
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
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { RootStackParamList } from '../../navigation/AppNavigator';
import BottomTabBar, { useBottomBarHeight } from '../../components/BottomTabBar';
import HeaderBar from '../../components/HeaderBar';
import FeatureIcon from '../../components/FeatureIcon';
import { dashboardService } from '../../services';
import { DashboardOverview } from '../../services/dashboardService';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

const INITIAL_OVERVIEW: DashboardOverview = {
  todaySales: 0,
  totalOwed: 0,
  lowStockCount: 0,
  outOfStockCount: 0,
  pendingShoppingItems: 0,
  pendingShoppingStores: 0,
};

function formatPeso(amount: number): string {
  return `₱ ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function DashboardScreen({ navigation }: Props) {
  const bottomBarHeight = useBottomBarHeight();
  const [overview, setOverview] = useState<DashboardOverview>(INITIAL_OVERVIEW);
  const [initialLoading, setInitialLoading] = useState<boolean>(true);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;

      const loadDashboard = async () => {
        try {
          const data = await dashboardService.getDashboardOverview();
          if (isMounted) {
            setOverview(data);
          }
        } catch (error) {
          console.error('[Dashboard] Failed to load overview:', error);
        } finally {
          if (isMounted) {
            setInitialLoading(false);
          }
        }
      };

      loadDashboard();

      return () => {
        isMounted = false;
      };
    }, [])
  );

  const hasPendingShopping = overview.pendingShoppingItems > 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" backgroundColor={COLORS.background} />

      {/* 1. Header Bar */}
      <HeaderBar showBack={false} />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: bottomBarHeight + SPACING.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 2. Personalized Greeting */}
        <View style={styles.greetingSection}>
          <Text style={styles.greetingTitle}>Hello, Nanay Jo!</Text>
          <Text style={styles.greetingSubtitle}>
            Let's get your store ready for the upcoming week.
          </Text>
        </View>

        {initialLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          <>
            {/* 3. Section A — Shopping Preparation (Primary Terracotta Card) */}
            <View style={styles.shoppingHeroCard}>
              <View style={styles.shoppingHeroHeader}>
                <View style={styles.shoppingHeroTitles}>
                  <Text style={styles.shoppingHeroTitle}>Shopping Preparation</Text>
                  <Text style={styles.shoppingHeroSubtitle}>Saturday shopping</Text>
                </View>
                <View style={styles.shoppingHeroIconCircle}>
                  <FeatureIcon feature="shoppingList" size={24} color="#FFFFFF" />
                </View>
              </View>

              {hasPendingShopping ? (
                <View style={styles.shoppingMetricsRow}>
                  <View style={styles.shoppingMetricBlock}>
                    <Text
                      style={styles.shoppingMetricNumber}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {overview.pendingShoppingItems}
                    </Text>
                    <Text style={styles.shoppingMetricLabel}>
                      {overview.pendingShoppingItems === 1
                        ? 'item left to buy'
                        : 'items left to buy'}
                    </Text>
                  </View>

                  <View style={styles.shoppingMetricDivider} />

                  <View style={styles.shoppingMetricBlock}>
                    <Text
                      style={styles.shoppingMetricNumber}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {overview.pendingShoppingStores}
                    </Text>
                    <Text style={styles.shoppingMetricLabel}>
                      {overview.pendingShoppingStores === 1
                        ? 'store remaining'
                        : 'stores remaining'}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.shoppingEmptyBox}>
                  <MaterialCommunityIcons
                    name="check-circle-outline"
                    size={22}
                    color="#FFFFFF"
                  />
                  <View style={styles.shoppingEmptyTextGroup}>
                    <Text style={styles.shoppingEmptyTitle}>All items ready</Text>
                    <Text style={styles.shoppingEmptySubtitle}>
                      No remaining items to buy right now.
                    </Text>
                  </View>
                </View>
              )}

              <TouchableOpacity
                style={styles.openShoppingBtn}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('ShoppingList')}
                accessibilityRole="button"
                accessibilityLabel="Open Shopping List"
              >
                <FeatureIcon feature="shoppingList" size={18} color={COLORS.primary} />
                <Text style={styles.openShoppingBtnText}>Open Shopping List</Text>
                <Feather name="chevron-right" size={18} color={COLORS.primary} />
              </TouchableOpacity>
            </View>

            {/* 4. Section B — Needs Attention (Low Stock & Out of Stock) */}
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionHeading}>Needs Attention</Text>

              <View style={styles.stockIndicatorsRow}>
                <TouchableOpacity
                  style={[styles.stockIndicatorCard, styles.lowStockCard]}
                  activeOpacity={0.8}
                  onPress={() =>
                    navigation.navigate('Inventory', { stockFilter: 'low' })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Low Stock, ${overview.lowStockCount} ${
                    overview.lowStockCount === 1 ? 'item' : 'items'
                  }. Tap to manage low stock products.`}
                >
                  <View style={styles.stockIndicatorHeader}>
                    <MaterialCommunityIcons
                      name="alert-circle-outline"
                      size={20}
                      color="#B45309"
                    />
                    <Text
                      style={[styles.stockIndicatorLabel, styles.lowStockLabel]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      Low Stock
                    </Text>
                  </View>
                  <View style={styles.stockIndicatorBottom}>
                    <Text
                      style={[
                        styles.stockIndicatorValue,
                        overview.lowStockCount > 0
                          ? styles.lowStockValueActive
                          : styles.stockValueZero,
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {overview.lowStockCount}{' '}
                      {overview.lowStockCount === 1 ? 'item' : 'items'}
                    </Text>
                    <Feather name="chevron-right" size={18} color="#B45309" />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.stockIndicatorCard, styles.outOfStockCard]}
                  activeOpacity={0.8}
                  onPress={() =>
                    navigation.navigate('Inventory', { stockFilter: 'out' })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Out of Stock, ${overview.outOfStockCount} ${
                    overview.outOfStockCount === 1 ? 'item' : 'items'
                  }. Tap to manage out of stock products.`}
                >
                  <View style={styles.stockIndicatorHeader}>
                    <MaterialCommunityIcons
                      name="close-circle-outline"
                      size={20}
                      color="#C62828"
                    />
                    <Text
                      style={[styles.stockIndicatorLabel, styles.outOfStockLabel]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      Out of Stock
                    </Text>
                  </View>
                  <View style={styles.stockIndicatorBottom}>
                    <Text
                      style={[
                        styles.stockIndicatorValue,
                        overview.outOfStockCount > 0
                          ? styles.outOfStockValueActive
                          : styles.stockValueZero,
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {overview.outOfStockCount}{' '}
                      {overview.outOfStockCount === 1 ? 'item' : 'items'}
                    </Text>
                    <Feather name="chevron-right" size={18} color="#C62828" />
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            {/* 5. Section C — Outstanding Debt */}
            <View style={styles.sectionBlock}>
              <TouchableOpacity
                style={styles.debtCard}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('Ledger')}
                accessibilityRole="button"
                accessibilityLabel={`Outstanding Debt, ${formatPeso(
                  overview.totalOwed
                )}. View customer debts.`}
              >
                <View style={styles.debtIconCircle}>
                  <FeatureIcon feature="ledger" size={24} color={COLORS.primary} />
                </View>

                <View style={styles.debtTextGroup}>
                  <Text style={styles.debtLabel}>Outstanding Debt</Text>
                  <Text
                    style={styles.debtAmount}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {formatPeso(overview.totalOwed)}
                  </Text>
                  <Text style={styles.debtDescription}>View customer debts.</Text>
                </View>

                <Feather name="chevron-right" size={22} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
          </>
        )}
      </ScrollView>

      {/* 6. Bottom Navigation Bar */}
      <BottomTabBar activeTab="Home" navigation={navigation} />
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
    paddingTop: SPACING.sm,
  },

  // ── Greeting ──
  greetingSection: {
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
  greetingTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.primary,
    marginBottom: 4,
  },
  greetingSubtitle: {
    fontSize: 15,
    color: COLORS.textMuted,
    lineHeight: 22,
  },
  loadingContainer: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Section A: Shopping Preparation Hero Card ──
  shoppingHeroCard: {
    backgroundColor: COLORS.primary,
    borderRadius: ROUNDS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  shoppingHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  shoppingHeroTitles: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  shoppingHeroTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  shoppingHeroSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.88)',
    marginTop: 2,
  },
  shoppingHeroIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shoppingMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: ROUNDS.md,
    paddingVertical: 14,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.md,
  },
  shoppingMetricBlock: {
    flex: 1,
    alignItems: 'center',
  },
  shoppingMetricNumber: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  shoppingMetricLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.92)',
    textAlign: 'center',
  },
  shoppingMetricDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    marginHorizontal: SPACING.md,
  },
  shoppingEmptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: ROUNDS.md,
    paddingVertical: 14,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.md,
  },
  shoppingEmptyTextGroup: {
    flex: 1,
  },
  shoppingEmptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  shoppingEmptySubtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  openShoppingBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: ROUNDS.full,
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  openShoppingBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primary,
  },

  // ── Section B: Needs Attention ──
  sectionBlock: {
    marginBottom: SPACING.md,
  },
  sectionHeading: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 10,
  },
  stockIndicatorsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  stockIndicatorCard: {
    flex: 1,
    minHeight: 86,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    justifyContent: 'space-between',
  },
  lowStockCard: {
    backgroundColor: '#FEF7EC',
    borderColor: '#F4D5A6',
  },
  outOfStockCard: {
    backgroundColor: '#FEF2F2',
    borderColor: '#F5C2C2',
  },
  stockIndicatorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  stockIndicatorLabel: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  lowStockLabel: {
    color: '#B45309',
  },
  outOfStockLabel: {
    color: '#C62828',
  },
  stockIndicatorBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  stockIndicatorValue: {
    fontSize: 20,
    fontWeight: '700',
    flexShrink: 1,
  },
  lowStockValueActive: {
    color: '#92400E',
  },
  outOfStockValueActive: {
    color: '#B91C1C',
  },
  stockValueZero: {
    color: COLORS.textMuted,
  },

  // ── Section C: Outstanding Debt ──
  debtCard: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 16,
    paddingHorizontal: SPACING.md,
    minHeight: 86,
    flexDirection: 'row',
    alignItems: 'center',
  },
  debtIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.activeTabBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  debtTextGroup: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  debtLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: 2,
  },
  debtAmount: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  debtDescription: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '600',
  },
});
