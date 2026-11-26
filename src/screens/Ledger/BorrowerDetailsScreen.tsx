import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  MaterialCommunityIcons,
  Feather,
} from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import HeaderBar from '../../components/HeaderBar';
import FeatureIcon from '../../components/FeatureIcon';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { RootStackParamList } from '../../navigation/AppNavigator';
import {
  borrowerService,
  BorrowerStatus,
  getBorrowerStatusLabel,
} from '../../services/borrowerService';
import { Borrower, BorrowedItem, Payment } from '../../types/db';
import { formatDisplayDate } from '../../utils/date';

// ─── Types & Configuration ───────────────────────────────────────────────────

type Props = NativeStackScreenProps<RootStackParamList, 'BorrowerDetails'>;

interface BorrowerDetailsState {
  borrower: Borrower;
  borrowedItems: BorrowedItem[];
  payments: Payment[];
  currentBalance: number;
  totalBorrowed: number;
  totalPayments: number;
  status: BorrowerStatus;
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function BorrowerDetailsScreen({ route, navigation }: Props) {
  const { borrowerId, borrowerName } = route.params;

  const [details, setDetails] = useState<BorrowerDetailsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [restoreModalVisible, setRestoreModalVisible] = useState(false);
  const [actionsModalVisible, setActionsModalVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);

  const isArchived = !!details?.borrower.deleted_at;

  const activeBorrowerName = details?.borrower.name || borrowerName;

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await borrowerService.getBorrowerDetails(borrowerId);
      setDetails(data);
    } catch (error) {
      console.error('Failed to load borrower details:', error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [borrowerId])
  );

  const handleAddNewItem = () => {
    navigation.navigate('AddBorrowedItem', { borrowerId, borrowerName: activeBorrowerName });
  };

  const handleRecordPayment = () => {
    navigation.navigate('RecordPayment', { borrowerId, borrowerName: activeBorrowerName });
  };

  const handleViewPaymentHistory = () => {
    navigation.navigate('PaymentHistory', { borrowerId, borrowerName: activeBorrowerName });
  };

  const handleDeletePress = () => {
    setActionsModalVisible(false);
    const balance = details?.currentBalance || 0;
    if (balance > 0) {
      Alert.alert(
        'Cannot delete borrower.',
        `Outstanding balance: ₱${balance.toFixed(2)}.`
      );
      return;
    }
    setDeleteModalVisible(true);
  };

  const handleDeleteConfirm = async () => {
    setDeleteModalVisible(false);
    try {
      await borrowerService.deleteBorrower(borrowerId);
      navigation.goBack();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not delete borrower.');
    }
  };

  const handleRestoreConfirm = async () => {
    setRestoreModalVisible(false);
    try {
      await borrowerService.restoreBorrower(borrowerId);
      Alert.alert(
        'Restored',
        `${details?.borrower.name || borrowerName} has been restored to the active list.`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not restore borrower.');
    }
  };

  const statusDotColor =
    details?.status === 'PAID'
      ? '#4ADE80'
      : details?.status === 'NEW'
      ? '#93C5FD'
      : details?.status === 'UNPAID'
      ? '#FCA5A5'
      : '#F59E0B';
  const hasOutstandingBalance = (details?.currentBalance ?? 0) > 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" backgroundColor={COLORS.background} />

      {/* 1. Header Bar */}
      <HeaderBar onBack={() => navigation.goBack()} />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Subheader */}
        <View style={[styles.subheader, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
          <Text style={styles.subheaderTitle}>Borrower Details</Text>
          <TouchableOpacity
            onPress={() => setActionsModalVisible(true)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Feather name="more-vertical" size={22} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        {/* 2. Borrower Summary Card */}
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 20 }} />
        ) : (
          <>
            <View style={styles.summaryCard}>
              <View style={styles.summaryTopRow}>
                <Text style={styles.borrowerName}>{details?.borrower.name || borrowerName}</Text>
                {/* Status Badge */}
                <View style={styles.statusBadge}>
                  <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
                  <Text style={styles.statusBadgeText}>
                    {details ? getBorrowerStatusLabel(details.status) : 'New Borrower'}
                  </Text>
                </View>
              </View>

              {details?.borrowedItems && details.borrowedItems.length > 0 && (
                <Text style={styles.dateLabel}>
                  LAST BORROWING DATE: {formatDisplayDate(details.borrowedItems[0].borrowed_at)}
                </Text>
              )}

              <View style={styles.balanceContainer}>
                <Text style={styles.balanceLabel}>{isArchived ? 'Balance' : 'Outstanding Balance'}</Text>
                <Text style={styles.balanceValue}>₱{(details?.currentBalance || 0).toFixed(2)}</Text>
              </View>
            </View>

            {/* 3. Current Borrowed Items Card */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <FeatureIcon feature="ledger" size={18} color={COLORS.text} />
                <Text style={styles.cardTitle}>Borrowed Items</Text>
              </View>

              <View style={styles.itemsList}>
                {details?.borrowedItems.map((item: BorrowedItem, index: number) => (
                  <View
                    key={item.id}
                    style={[
                      styles.itemRow,
                      index < details.borrowedItems.length - 1 && styles.itemRowBorder,
                    ]}
                  >
                    <View style={styles.itemRowDetails}>
                      <Text style={styles.itemName}>
                        {item.item_name}{item.item_type === 'product' ? ` × ${item.quantity ?? 1}` : ''}
                      </Text>
                      {item.item_type === 'product' && (
                        <Text style={styles.itemSubtext}>
                          ₱{((item.amount) / (item.quantity ?? 1)).toFixed(2)} each
                        </Text>
                      )}
                      <View style={styles.itemDateRow}>
                        <Feather name="calendar" size={12} color={COLORS.textMuted} />
                        <Text style={styles.itemDateText}>
                          {formatDisplayDate(item.borrowed_at)}
                        </Text>
                      </View>
                      {item.notes && item.notes.trim() !== '' ? (
                        <Text style={styles.itemNotesText}>Notes: {item.notes.trim()}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.itemPrice}>₱{item.amount.toFixed(2)}</Text>
                  </View>
                ))}
                {details?.borrowedItems.length === 0 && (
                  <Text style={{ textAlign: 'center', color: COLORS.textMuted, marginVertical: 10 }}>No borrowed items.</Text>
                )}
              </View>

              <View style={styles.divider} />

              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total Borrowed</Text>
                <Text style={styles.totalValue}>
                  ₱{(details?.totalBorrowed || 0).toFixed(2)}
                </Text>
              </View>

              {!isArchived && (
                <TouchableOpacity
                  style={styles.addNewItemBtn}
                  activeOpacity={0.8}
                  onPress={handleAddNewItem}
                >
                  <MaterialCommunityIcons name="plus-circle-outline" size={16} color={COLORS.primary} />
                  <Text style={styles.addNewItemBtnText}>Add Debt</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* 4. Payment Summary Card */}
            <View style={styles.card}>
              <View style={styles.paymentSummaryRow}>
                <View style={styles.paymentSummaryCol}>
                  <Text style={styles.paymentSummaryLabel}>Total Paid</Text>
                  <Text style={styles.paymentSummaryValuePaid}>
                    ₱{(details?.totalPayments || 0).toFixed(2)}
                  </Text>
                </View>
                <View style={[styles.paymentSummaryCol, styles.alignRight]}>
                  <Text style={styles.paymentSummaryLabel}>Last Payment</Text>
                  <Text style={styles.paymentSummaryValueDate}>
                    {details?.payments && details.payments.length > 0
                      ? formatDisplayDate(details.payments[0].payment_date)
                      : 'None yet'}
                  </Text>
                </View>
              </View>

              {/* Large Remaining Balance Box */}
              <View style={styles.remainingBalanceBox}>
                <Text style={styles.remainingBalanceLabel}>OUTSTANDING BALANCE</Text>
                <Text style={styles.remainingBalanceValue}>₱{(details?.currentBalance || 0).toFixed(2)}</Text>
              </View>
            </View>
          </>
        )}

        {/* 5. Action Buttons */}
        <View style={styles.actionsContainer}>
          {!isArchived && !loading && hasOutstandingBalance && (
            <TouchableOpacity
              style={styles.recordPaymentButton}
              activeOpacity={0.85}
              onPress={handleRecordPayment}
            >
              <MaterialCommunityIcons name="cash-register" size={18} color="#FFFFFF" />
              <Text style={styles.recordPaymentButtonText}>Record Payment</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.paymentHistoryButton}
            activeOpacity={0.85}
            onPress={handleViewPaymentHistory}
          >
            <MaterialCommunityIcons name="history" size={18} color={COLORS.primary} />
            <Text style={styles.paymentHistoryButtonText}>Transaction History</Text>
          </TouchableOpacity>
        </View>

        {/* Spacer for bottom navigation */}
        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Actions Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={actionsModalVisible}
        onRequestClose={() => setActionsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Manage Borrower</Text>
            <Text style={[styles.modalMessage, { textAlign: 'center', marginBottom: SPACING.md }]}>
              {details?.borrower.name || borrowerName}
            </Text>
            
            <View style={styles.modalActionsVertical}>
              {isArchived ? (
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnSecondary, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}
                  onPress={() => {
                    setActionsModalVisible(false);
                    setRestoreModalVisible(true);
                  }}
                >
                  <Feather name="refresh-cw" size={16} color={COLORS.primary} />
                  <Text style={{ fontWeight: 'bold', color: COLORS.primary }}>Restore Borrower</Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TouchableOpacity
                    style={[styles.modalBtn, styles.modalBtnSecondary, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}
                    onPress={() => {
                      setActionsModalVisible(false);
                      navigation.navigate('AddBorrower', { editBorrowerId: borrowerId });
                    }}
                  >
                    <Feather name="edit-2" size={16} color={COLORS.primary} />
                    <Text style={{ fontWeight: 'bold', color: COLORS.primary }}>Edit</Text>
                  </TouchableOpacity>


                  <TouchableOpacity
                    style={[styles.modalBtn, styles.modalBtnSecondary, { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FCE4E4', borderColor: '#D32F2F' }]}
                    onPress={handleDeletePress}
                  >
                    <Feather name="trash-2" size={16} color="#D32F2F" />
                    <Text style={{ fontWeight: 'bold', color: '#D32F2F' }}>Delete</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>

            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnSecondary, { marginTop: SPACING.sm }]}
              onPress={() => setActionsModalVisible(false)}
            >
              <Text style={styles.modalBtnSecondaryText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Restore Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={restoreModalVisible}
        onRequestClose={() => setRestoreModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Restore borrower?</Text>
            <Text style={[styles.modalMessage, { textAlign: 'center', fontWeight: 'bold', marginBottom: SPACING.xs }]}>
              {details?.borrower.name || borrowerName}
            </Text>
            <Text style={[styles.modalMessage, { fontSize: 12, lineHeight: 18, marginBottom: SPACING.lg }]}>
              This borrower will reappear in the active Ledger list.
            </Text>
            
            <View style={styles.modalActionsVertical}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnPrimary]}
                onPress={handleRestoreConfirm}
              >
                <Text style={styles.modalBtnPrimaryText}>Restore</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSecondary]}
                onPress={() => setRestoreModalVisible(false)}
              >
                <Text style={styles.modalBtnSecondaryText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={deleteModalVisible}
        onRequestClose={() => setDeleteModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Delete borrower?</Text>
            <Text style={[styles.modalMessage, { textAlign: 'center', fontWeight: 'bold', marginBottom: SPACING.xs }]}>
              {details?.borrower.name || borrowerName}
            </Text>
            <Text style={[styles.modalMessage, { fontSize: 12, lineHeight: 18, marginBottom: SPACING.lg }]}>
              This borrower will be moved to Archived Borrowers. Past debt and payment records will be preserved.
            </Text>
            
            <View style={styles.modalActionsVertical}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnPrimary, { backgroundColor: '#D32F2F' }]}
                onPress={handleDeleteConfirm}
              >
                <Text style={styles.modalBtnPrimaryText}>Delete</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSecondary]}
                onPress={() => setDeleteModalVisible(false)}
              >
                <Text style={styles.modalBtnSecondaryText}>Cancel</Text>
              </TouchableOpacity>
            </View>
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



  // ── Scroll Content ──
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
  backButton: {
    marginRight: SPACING.md,
  },
  subheaderTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
  },

  // ── Borrower Summary Card ──
  summaryCard: {
    backgroundColor: COLORS.primary,
    borderRadius: ROUNDS.md,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  borrowerName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    flex: 1,
    paddingRight: SPACING.sm,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: ROUNDS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F59E0B', // orange dot
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  dateLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: 'rgba(255, 255, 255, 0.7)',
    letterSpacing: 0.5,
    marginBottom: SPACING.lg,
  },
  balanceContainer: {
    marginTop: SPACING.xs,
  },
  balanceLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '500',
    marginBottom: 2,
  },
  balanceValue: {
    fontSize: 34,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  // ── Card Styles ──
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: SPACING.md,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.textMuted,
  },

  // Borrowed Items card rows
  itemsList: {
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 4,
  },
  itemRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F3EFEA',
    paddingBottom: SPACING.sm,
  },
  itemRowDetails: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  itemSubtext: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  itemDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  itemDateText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  itemNotesText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontStyle: 'italic',
    marginTop: 3,
    lineHeight: 17,
  },
  itemName: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '600',
  },
  itemPrice: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  totalValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  addNewItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.xs,
  },
  addNewItemBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.primary,
  },

  // Payment Summary Card rows
  paymentSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  paymentSummaryCol: {
    flex: 1,
  },
  alignRight: {
    alignItems: 'flex-end',
  },
  paymentSummaryLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
    marginBottom: 4,
  },
  paymentSummaryValuePaid: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2D8A4E', // paid is green
  },
  paymentSummaryValueDate: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },

  // Remaining Balance box
  remainingBalanceBox: {
    backgroundColor: '#FAF5EE',
    borderRadius: ROUNDS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  remainingBalanceLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
    flexShrink: 1,
    marginRight: SPACING.sm,
  },
  remainingBalanceValue: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.primary,
  },

  // ── Action Buttons ──
  actionsContainer: {
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  recordPaymentButton: {
    backgroundColor: COLORS.primary,
    borderRadius: ROUNDS.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: SPACING.xs,
  },
  recordPaymentButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  paymentHistoryButton: {
    backgroundColor: 'transparent',
    borderColor: COLORS.primary,
    borderWidth: 1.5,
    borderRadius: ROUNDS.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: SPACING.xs,
  },
  paymentHistoryButtonText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: 'bold',
  },


  // ── Bottom Nav ──
  bottomTabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 68,
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingBottom: Platform.OS === 'ios' ? 12 : 0,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  activeTabOutline: {
    backgroundColor: COLORS.activeTabBg,
    borderRadius: ROUNDS.lg,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginBottom: 2,
  },
  activeTabText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  inactiveTabText: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textMuted,
    marginTop: 2,
  },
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
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: SPACING.md,
    textAlign: 'center',
  },
  modalActionsVertical: {
    gap: SPACING.sm,
  },
  modalBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: ROUNDS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnPrimary: {
    backgroundColor: COLORS.primary,
  },
  modalBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  modalBtnSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  modalBtnSecondaryText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: 'bold',
  },
  modalMessage: {
    fontSize: 14,
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: SPACING.md,
  },
});
