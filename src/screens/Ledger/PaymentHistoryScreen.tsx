import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  MaterialCommunityIcons,
  Ionicons,
  Feather,
} from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import HeaderBar from '../../components/HeaderBar';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { RootStackParamList } from '../../navigation/AppNavigator';
import {
  borrowerService,
  BorrowerSummary,
  BorrowerTransaction,
  BorrowerTransactionHistoryResult,
  getBorrowerStatusLabel,
} from '../../services/borrowerService';
import {
  formatDisplayDate,
  getTodayPHDateString,
  parsePHDateToParts,
} from '../../utils/date';

const MONTHS = [
  { value: 0, label: 'January' },
  { value: 1, label: 'February' },
  { value: 2, label: 'March' },
  { value: 3, label: 'April' },
  { value: 4, label: 'May' },
  { value: 5, label: 'June' },
  { value: 6, label: 'July' },
  { value: 7, label: 'August' },
  { value: 8, label: 'September' },
  { value: 9, label: 'October' },
  { value: 10, label: 'November' },
  { value: 11, label: 'December' },
];

type TransactionTypeFilter = 'ALL' | 'BORROW' | 'PAYMENT';

type Props = NativeStackScreenProps<RootStackParamList, 'PaymentHistory'>;

function formatSignedBalance(amount: number): string {
  if (amount < 0) {
    return `-₱${Math.abs(amount).toFixed(2)}`;
  }
  return `₱${amount.toFixed(2)}`;
}

export default function PaymentHistoryScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { borrowerId, borrowerName } = route.params;

  const [history, setHistory] = useState<BorrowerTransactionHistoryResult | null>(null);
  const [summary, setSummary] = useState<BorrowerSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // All transaction types and all dates are visible by default
  const [typeFilter, setTypeFilter] = useState<TransactionTypeFilter>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [showMonthModal, setShowMonthModal] = useState(false);
  const [showYearModal, setShowYearModal] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [sum, txHistory] = await Promise.all([
        borrowerService.getBorrowerSummary(borrowerId),
        borrowerService.getBorrowerTransactionHistory(borrowerId),
      ]);
      setSummary(sum);
      setHistory(txHistory);
    } catch (err) {
      console.error('[TransactionHistory] Failed to load history:', err);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadData();
    }, [borrowerId])
  );

  const handleRecordPayment = () => {
    navigation.navigate('RecordPayment', {
      borrowerId,
      borrowerName: summary?.borrower.name || borrowerName,
    });
  };

  const allTransactions = history?.transactions ?? [];

  const availableYears = useMemo(() => {
    const todayParts = parsePHDateToParts(getTodayPHDateString());
    const yearsSet = new Set<number>();
    yearsSet.add(todayParts ? todayParts.year : new Date().getFullYear());
    allTransactions.forEach((tx) => {
      const parts = parsePHDateToParts(tx.normalizedDate || tx.transactionDate);
      if (parts) {
        yearsSet.add(parts.year);
      }
    });
    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [allTransactions]);

  // Apply display filters ONLY after running balances have already been computed chronologically
  const filteredTransactions = useMemo(() => {
    return allTransactions.filter((tx) => {
      if (typeFilter === 'BORROW' && tx.type !== 'borrow') {
        return false;
      }
      if (typeFilter === 'PAYMENT' && tx.type !== 'payment') {
        return false;
      }

      if (selectedMonth !== null || selectedYear !== null) {
        const parts = parsePHDateToParts(tx.normalizedDate || tx.transactionDate);
        if (!parts) {
          return false;
        }
        if (selectedMonth !== null && parts.month !== selectedMonth) {
          return false;
        }
        if (selectedYear !== null && parts.year !== selectedYear) {
          return false;
        }
      }

      return true;
    });
  }, [allTransactions, typeFilter, selectedMonth, selectedYear]);

  const hasActiveDateFilter = selectedMonth !== null || selectedYear !== null;
  const selectedMonthLabel =
    selectedMonth === null
      ? 'All Months'
      : MONTHS.find((m) => m.value === selectedMonth)?.label || 'Month';
  const selectedYearLabel = selectedYear === null ? 'All Years' : String(selectedYear);

  const isArchived = Boolean(summary?.borrower.deleted_at);
  const canRecordPayment = !loading && Boolean(summary) && !isArchived && (summary?.currentBalance ?? 0) > 0;

  const renderTransactionCard = (tx: BorrowerTransaction) => {
    const isBorrow = tx.type === 'borrow';
    const isCancelled = tx.isCancelled;
    const accentColor = isCancelled
      ? '#8C827A'
      : isBorrow
      ? COLORS.primary
      : COLORS.success;
    const badgeBg = isCancelled
      ? '#EAE4DC'
      : isBorrow
      ? '#FCEAE3'
      : '#E2F7E6';
    const typeLabel = isBorrow ? 'Borrowed' : 'Payment';
    const typeIconName = isCancelled
      ? 'close-circle-outline'
      : isBorrow
      ? 'arrow-up-circle-outline'
      : 'check-circle-outline';

    return (
      <View key={`${tx.type}-${tx.id}`} style={styles.timelineItemRow}>
        {/* Timeline node marker */}
        <View style={styles.timelineLeftColumn}>
          <View
            style={[
              styles.timelineDotCircle,
              { backgroundColor: badgeBg, borderColor: accentColor },
            ]}
          >
            <MaterialCommunityIcons
              name={typeIconName}
              size={18}
              color={accentColor}
            />
          </View>
        </View>

        {/* Transaction Card */}
        <View style={styles.timelineCardContainer}>
          <View
            style={[
              styles.transactionCard,
              { borderLeftColor: accentColor },
              isCancelled && styles.cancelledCard,
            ]}
          >
            {/* Header Row: Date + Type Badge (+ Cancelled Badge when cancelled) */}
            <View style={styles.cardHeader}>
              <View style={styles.dateGroup}>
                <Feather name="calendar" size={14} color={COLORS.textMuted} style={styles.dateIcon} />
                <Text
                  style={[
                    styles.transactionDate,
                    isCancelled && styles.cancelledMutedText,
                  ]}
                >
                  {formatDisplayDate(tx.normalizedDate || tx.transactionDate)}
                </Text>
              </View>

              <View style={styles.headerBadgesRow}>
                <View style={[styles.typeBadge, { backgroundColor: badgeBg }]}>
                  <MaterialCommunityIcons
                    name={isBorrow ? 'arrow-up-circle-outline' : 'check-circle-outline'}
                    size={13}
                    color={accentColor}
                  />
                  <Text style={[styles.typeBadgeText, { color: accentColor }]}>
                    {typeLabel}
                  </Text>
                </View>

                {isCancelled && (
                  <View style={styles.cancelledBadge}>
                    <MaterialCommunityIcons
                      name="close-circle-outline"
                      size={13}
                      color="#6B625B"
                    />
                    <Text style={styles.cancelledBadgeText}>Cancelled</Text>
                  </View>
                )}
              </View>
            </View>

            {/* Borrowing Details (Cash or Product + Quantity) */}
            {isBorrow && (
              <View style={styles.detailRow}>
                <MaterialCommunityIcons
                  name={tx.itemType === 'product' ? 'package-variant-closed' : 'cash'}
                  size={16}
                  color={COLORS.textMuted}
                  style={styles.detailIcon}
                />
                <View style={styles.detailTextGroup}>
                  <Text
                    style={[
                      styles.detailTitle,
                      isCancelled && styles.cancelledMutedText,
                    ]}
                  >
                    {tx.itemType === 'product'
                      ? `${tx.itemName || 'Product'} × ${tx.quantity ?? 1}`
                      : 'Cash'}
                  </Text>
                  {tx.itemType === 'product' && tx.unitPrice !== undefined && (
                    <Text style={styles.detailSubtext}>
                      ₱{tx.unitPrice.toFixed(2)} each
                    </Text>
                  )}
                </View>
              </View>
            )}

            {/* Amount & Historical Running Balance (or Excluded Notice if Cancelled) */}
            <View style={styles.valuesGrid}>
              <View style={styles.valueItem}>
                <Text style={styles.gridLabel}>
                  {isBorrow ? 'Amount Borrowed' : 'Amount Paid'}
                </Text>
                <Text
                  style={[
                    styles.amountValue,
                    { color: accentColor },
                    isCancelled && styles.cancelledAmountText,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {isBorrow ? `+₱${tx.amount.toFixed(2)}` : `-₱${tx.amount.toFixed(2)}`}
                </Text>
              </View>

              <View style={[styles.valueItem, styles.valueItemRight]}>
                {isCancelled ? (
                  <>
                    <Text style={styles.gridLabel}>Status</Text>
                    <Text style={styles.excludedNoticeText}>
                      Excluded from balance calculation.
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.gridLabel}>Balance After</Text>
                    <Text
                      style={[
                        styles.balanceAfterValue,
                        tx.hasNegativeBalanceWarning && styles.negativeBalanceText,
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {formatSignedBalance(tx.runningBalance ?? 0)}
                    </Text>
                  </>
                )}
              </View>
            </View>

            {/* Optional Original Notes */}
            {tx.notes && tx.notes.trim() !== '' ? (
              <View style={styles.notesRow}>
                <Text style={styles.notesText}>Notes: {tx.notes.trim()}</Text>
              </View>
            ) : null}

            {/* Cancellation Metadata */}
            {isCancelled && (
              <View style={styles.cancellationMetaBox}>
                <Text style={styles.cancellationMetaText}>
                  Cancelled on {formatDisplayDate(tx.cancelledAt, 'short')}
                </Text>
                {tx.cancellationReason ? (
                  <Text style={styles.cancellationReasonText}>
                    Reason: {tx.cancellationReason}
                  </Text>
                ) : null}
              </View>
            )}

            {/* Explicit warning if active historical running balance dipped below zero */}
            {!isCancelled && tx.hasNegativeBalanceWarning && (
              <View style={styles.inlineWarningBox}>
                <MaterialCommunityIcons
                  name="alert-circle-outline"
                  size={14}
                  color={COLORS.danger}
                />
                <Text style={styles.inlineWarningText}>
                  This payment date is earlier than the recorded borrowing date.
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" backgroundColor={COLORS.background} />

      {/* 1. Header Bar */}
      <HeaderBar onBack={() => navigation.goBack()} />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: canRecordPayment ? insets.bottom + 96 : insets.bottom + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Subheader */}
        <View style={styles.subheader}>
          <Text style={styles.subheaderTitle}>Transaction History</Text>
        </View>

        {/* 2. Account Summary Accent Card */}
        <View style={styles.summaryCard}>
          {loading ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <View style={styles.cardTopRow}>
                <View style={styles.borrowerTitleBlock}>
                  <Text style={styles.cardTopLabel}>BORROWER</Text>
                  <Text style={styles.borrowerName}>
                    {summary?.borrower.name || borrowerName}
                  </Text>
                </View>

                <View style={styles.statusBadge}>
                  <MaterialCommunityIcons
                    name={
                      summary?.status === 'PAID'
                        ? 'check-circle-outline'
                        : 'alert-circle-outline'
                    }
                    size={14}
                    color="#FFFFFF"
                  />
                  <Text style={styles.statusBadgeText}>
                    {summary ? getBorrowerStatusLabel(summary.status) : 'New Borrower'}
                  </Text>
                </View>
              </View>

              <View style={styles.remainingContainer}>
                <Text style={styles.cardTopLabel}>OUTSTANDING BALANCE</Text>
                <Text
                  style={styles.remainingBalanceValue}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  ₱{(summary?.currentBalance || 0).toFixed(2)}
                </Text>
              </View>

              <View style={styles.statsDivider} />

              <View style={styles.statsRow}>
                <View style={styles.statCol}>
                  <Text style={styles.statLabel}>Total Borrowed</Text>
                  <Text style={styles.statValue}>
                    ₱{(summary?.totalBorrowed || 0).toFixed(2)}
                  </Text>
                </View>

                <View style={styles.statCol}>
                  <Text style={styles.statLabel}>Total Paid</Text>
                  <Text style={styles.statValue}>
                    ₱{(summary?.totalPayments || 0).toFixed(2)}
                  </Text>
                </View>
              </View>
            </>
          )}
        </View>

        {/* Historical Inconsistency Banner (transparent, never silently alters records) */}
        {!loading && history?.hasHistoricalInconsistency && (
          <View style={styles.inconsistencyBanner}>
            <MaterialCommunityIcons
              name="alert-outline"
              size={20}
              color="#B45309"
              style={styles.bannerIcon}
            />
            <Text style={styles.inconsistencyBannerText}>
              Note: A payment has an earlier date than a recorded borrowing. Running balances are shown based on each transaction's date.
            </Text>
          </View>
        )}

        {/* 3. Transaction Type Filters (All / Borrowed / Payments) */}
        <View style={styles.typeFilterRow}>
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'BORROW', label: 'Borrowed' },
              { key: 'PAYMENT', label: 'Payments' },
            ] as const
          ).map((tab) => {
            const isActive = typeFilter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[
                  styles.typeFilterPill,
                  isActive ? styles.typeFilterPillActive : styles.typeFilterPillInactive,
                ]}
                activeOpacity={0.8}
                onPress={() => setTypeFilter(tab.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
              >
                <Text
                  style={[
                    styles.typeFilterText,
                    isActive ? styles.typeFilterTextActive : styles.typeFilterTextInactive,
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 4. Date Filter Row (Month & Year with All Dates option) */}
        <View style={styles.dateFilterRow}>
          <Text style={styles.timelineTitle}>
            Transactions ({filteredTransactions.length})
          </Text>

          <View style={styles.dateFilterPills}>
            <TouchableOpacity
              style={[
                styles.dateFilterPill,
                selectedMonth !== null && styles.dateFilterPillActive,
              ]}
              onPress={() => setShowMonthModal(true)}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.dateFilterPillText,
                  selectedMonth !== null && styles.dateFilterPillTextActive,
                ]}
              >
                {selectedMonthLabel}
              </Text>
              <Feather
                name="chevron-down"
                size={14}
                color={selectedMonth !== null ? COLORS.primary : COLORS.textMuted}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.dateFilterPill,
                selectedYear !== null && styles.dateFilterPillActive,
              ]}
              onPress={() => setShowYearModal(true)}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.dateFilterPillText,
                  selectedYear !== null && styles.dateFilterPillTextActive,
                ]}
              >
                {selectedYearLabel}
              </Text>
              <Feather
                name="chevron-down"
                size={14}
                color={selectedYear !== null ? COLORS.primary : COLORS.textMuted}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Reset Filter link when a date or type filter is active */}
        {(hasActiveDateFilter || typeFilter !== 'ALL') && (
          <TouchableOpacity
            style={styles.resetFilterBtn}
            onPress={() => {
              setTypeFilter('ALL');
              setSelectedMonth(null);
              setSelectedYear(null);
            }}
            activeOpacity={0.75}
          >
            <Feather name="rotate-ccw" size={13} color={COLORS.primary} />
            <Text style={styles.resetFilterText}>Show all transactions</Text>
          </TouchableOpacity>
        )}

        {/* 5. Unified Transaction Timeline */}
        <View style={styles.timelineContainer}>
          {filteredTransactions.length > 0 && <View style={styles.timelineLine} />}

          {loading ? (
            <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
          ) : filteredTransactions.length === 0 ? (
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons
                name="calendar-blank-outline"
                size={48}
                color={COLORS.textMuted}
              />
              <Text style={styles.emptyText}>
                {allTransactions.length === 0
                  ? 'No transactions recorded for this customer yet.'
                  : 'No transactions match the selected filter.'}
              </Text>
            </View>
          ) : (
            <>
              {filteredTransactions.map(renderTransactionCard)}

              {/* Timeline Start Marker */}
              <View style={styles.timelineEndRow}>
                <View style={styles.timelineLeftColumn}>
                  <View style={styles.endCircleDashed}>
                    <Ionicons name="checkbox-outline" size={14} color={COLORS.textMuted} />
                  </View>
                </View>
                <View style={styles.endTextContainer}>
                  <Text style={styles.endTitle}>Start of Ledger</Text>
                  <Text style={styles.endSubtitle}>
                    Ordered from newest to oldest by transaction date.
                  </Text>
                </View>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {/* 6. Primary Action Button (hidden when no outstanding balance or archived) */}
      {canRecordPayment && (
        <View
          style={[
            styles.actionButtonContainer,
            { bottom: insets.bottom + 16 },
          ]}
        >
          <TouchableOpacity
            style={styles.recordAnotherBtn}
            activeOpacity={0.85}
            onPress={handleRecordPayment}
          >
            <MaterialCommunityIcons
              name="cash-register"
              size={20}
              color="#FFFFFF"
              style={styles.btnIcon}
            />
            <Text style={styles.recordAnotherBtnText}>Record Payment</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Month Picker Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showMonthModal}
        onRequestClose={() => setShowMonthModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Month</Text>
            <ScrollView style={styles.modalScroll}>
              <TouchableOpacity
                style={styles.modalOptionRow}
                onPress={() => {
                  setSelectedMonth(null);
                  setShowMonthModal(false);
                }}
              >
                <Text
                  style={
                    selectedMonth === null
                      ? styles.modalOptionTextActive
                      : styles.modalOptionText
                  }
                >
                  All Months
                </Text>
                {selectedMonth === null && (
                  <Feather name="check" size={16} color={COLORS.primary} />
                )}
              </TouchableOpacity>

              {MONTHS.map((month) => (
                <TouchableOpacity
                  key={month.value}
                  style={styles.modalOptionRow}
                  onPress={() => {
                    setSelectedMonth(month.value);
                    setShowMonthModal(false);
                  }}
                >
                  <Text
                    style={
                      selectedMonth === month.value
                        ? styles.modalOptionTextActive
                        : styles.modalOptionText
                    }
                  >
                    {month.label}
                  </Text>
                  {selectedMonth === month.value && (
                    <Feather name="check" size={16} color={COLORS.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setShowMonthModal(false)}
            >
              <Text style={styles.modalCloseBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Year Picker Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showYearModal}
        onRequestClose={() => setShowYearModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Year</Text>
            <ScrollView style={styles.modalScroll}>
              <TouchableOpacity
                style={styles.modalOptionRow}
                onPress={() => {
                  setSelectedYear(null);
                  setShowYearModal(false);
                }}
              >
                <Text
                  style={
                    selectedYear === null
                      ? styles.modalOptionTextActive
                      : styles.modalOptionText
                  }
                >
                  All Years
                </Text>
                {selectedYear === null && (
                  <Feather name="check" size={16} color={COLORS.primary} />
                )}
              </TouchableOpacity>

              {availableYears.map((year) => (
                <TouchableOpacity
                  key={year}
                  style={styles.modalOptionRow}
                  onPress={() => {
                    setSelectedYear(year);
                    setShowYearModal(false);
                  }}
                >
                  <Text
                    style={
                      selectedYear === year
                        ? styles.modalOptionTextActive
                        : styles.modalOptionText
                    }
                  >
                    {year}
                  </Text>
                  {selectedYear === year && (
                    <Feather name="check" size={16} color={COLORS.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setShowYearModal(false)}
            >
              <Text style={styles.modalCloseBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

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

  // ── Subheader ──
  subheader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  subheaderTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
  },

  // ── Account Summary Accent Card ──
  summaryCard: {
    backgroundColor: COLORS.primary,
    borderRadius: ROUNDS.md,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  borrowerTitleBlock: {
    flex: 1,
  },
  cardTopLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: 'bold',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  borrowerName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: ROUNDS.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  remainingContainer: {
    marginBottom: SPACING.md,
  },
  remainingBalanceValue: {
    fontSize: 30,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  statsDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    marginVertical: SPACING.sm,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.xs,
    gap: SPACING.md,
  },
  statCol: {
    flex: 1,
  },
  statLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '500',
    marginBottom: 2,
  },
  statValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  // ── Inconsistency Notice Banner ──
  inconsistencyBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: ROUNDS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  bannerIcon: {
    marginTop: 1,
  },
  inconsistencyBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#92400E',
    lineHeight: 19,
    fontWeight: '500',
  },

  // ── Type Filter Row (Lahat / Hiniram / Bayad) ──
  typeFilterRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  typeFilterPill: {
    flex: 1,
    minHeight: 44,
    borderRadius: ROUNDS.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
    borderWidth: 1.5,
  },
  typeFilterPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  typeFilterPillInactive: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
  },
  typeFilterText: {
    fontSize: 14,
    fontWeight: '700',
  },
  typeFilterTextActive: {
    color: '#FFFFFF',
  },
  typeFilterTextInactive: {
    color: COLORS.text,
  },

  // ── Date Filter Row ──
  dateFilterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  timelineTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  dateFilterPills: {
    flexDirection: 'row',
    gap: SPACING.xs,
    flexWrap: 'wrap',
  },
  dateFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFECE9',
    borderRadius: ROUNDS.full,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  dateFilterPillActive: {
    backgroundColor: '#FCEAE3',
    borderColor: COLORS.primary,
  },
  dateFilterPillText: {
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '600',
  },
  dateFilterPillTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  resetFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 6,
    marginBottom: SPACING.sm,
  },
  resetFilterText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },

  // ── Timeline & Transaction Cards ──
  timelineContainer: {
    position: 'relative',
    paddingLeft: 2,
    marginTop: SPACING.xs,
  },
  timelineLine: {
    position: 'absolute',
    left: 17,
    top: 20,
    bottom: 24,
    width: 2,
    backgroundColor: '#E6E0D9',
  },
  timelineItemRow: {
    flexDirection: 'row',
    marginBottom: SPACING.md,
  },
  timelineLeftColumn: {
    alignItems: 'center',
    width: 34,
    marginRight: SPACING.sm,
    paddingTop: 10,
  },
  timelineDotCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineCardContainer: {
    flex: 1,
  },
  transactionCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderRadius: ROUNDS.md,
    padding: SPACING.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
    gap: SPACING.xs,
  },
  dateGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  dateIcon: {
    marginRight: 6,
  },
  transactionDate: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: ROUNDS.full,
  },
  typeBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FAF7F4',
    borderRadius: ROUNDS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: SPACING.sm,
  },
  detailIcon: {
    marginRight: 8,
    marginTop: 1,
  },
  detailTextGroup: {
    flex: 1,
  },
  detailTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  detailSubtext: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  valuesGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: SPACING.sm,
  },
  valueItem: {
    flex: 1,
  },
  valueItemRight: {
    alignItems: 'flex-end',
  },
  gridLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
    marginBottom: 3,
  },
  amountValue: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  balanceAfterValue: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },
  negativeBalanceText: {
    color: COLORS.danger,
  },
  notesRow: {
    marginTop: SPACING.sm,
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: '#F3EFEA',
  },
  notesText: {
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 18,
  },
  inlineWarningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: SPACING.sm,
    backgroundColor: '#FEF2F2',
    borderRadius: ROUNDS.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  inlineWarningText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '500',
    lineHeight: 16,
  },

  // ── Timeline End Row ──
  timelineEndRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  endCircleDashed: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: COLORS.textMuted,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  endTextContainer: {
    flex: 1,
    paddingLeft: SPACING.xs,
  },
  endTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 2,
  },
  endSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 17,
  },

  // ── Action Button ──
  actionButtonContainer: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
  },
  recordAnotherBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: ROUNDS.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    minHeight: 52,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 4,
  },
  btnIcon: {
    marginRight: SPACING.xs,
  },
  recordAnotherBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },

  // ── Empty State ──
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 44,
    paddingHorizontal: SPACING.md,
    gap: SPACING.md,
  },
  emptyText: {
    fontSize: 15,
    color: COLORS.textMuted,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 22,
  },

  // ── Picker Modals ──
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalContent: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    padding: SPACING.lg,
    width: '100%',
    maxWidth: 320,
    maxHeight: 460,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: SPACING.md,
    textAlign: 'center',
  },
  modalScroll: {
    maxHeight: 300,
  },
  modalOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalOptionText: {
    fontSize: 15,
    color: COLORS.text,
  },
  modalOptionTextActive: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  modalCloseBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: SPACING.sm,
  },
  modalCloseBtnText: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: 'bold',
  },
  headerBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  cancelledCard: {
    backgroundColor: '#F5F2EE',
    borderColor: '#DDD6CE',
  },
  cancelledBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#E8E1D9',
    borderRadius: ROUNDS.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  cancelledBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B625B',
  },
  cancelledMutedText: {
    color: '#7A716A',
  },
  cancelledAmountText: {
    textDecorationLine: 'line-through',
  },
  excludedNoticeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#7A716A',
    textAlign: 'right',
    lineHeight: 16,
  },
  cancellationMetaBox: {
    marginTop: SPACING.xs,
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: '#E6DFD7',
    gap: 2,
  },
  cancellationMetaText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B625B',
  },
  cancellationReasonText: {
    fontSize: 12,
    color: '#7A716A',
    fontStyle: 'italic',
  },
});
