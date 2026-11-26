import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  Platform,
  Alert,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  MaterialCommunityIcons,
  Ionicons,
  FontAwesome5,
  Feather,
} from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import HeaderBar from '../../components/HeaderBar';
import KeyboardAwareScrollView, {
  KeyboardAwareScrollViewRef,
} from '../../components/KeyboardAwareScrollView';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { RootStackParamList } from '../../navigation/AppNavigator';
import BottomTabBar from '../../components/BottomTabBar';
import {
  borrowerService,
  BorrowerSummary,
  getBorrowerStatusLabel,
} from '../../services/borrowerService';
import { Borrower } from '../../types/db';

// ─── Types & Configuration ───────────────────────────────────────────────────

type Props = NativeStackScreenProps<RootStackParamList, 'AddBorrower'>;

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function AddBorrowerScreen({ route, navigation }: Props) {
  const editBorrowerId = route.params?.editBorrowerId;
  const isEditMode = Boolean(editBorrowerId);

  const [customerName, setCustomerName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [loadingBorrower, setLoadingBorrower] = useState(isEditMode);
  const [existingSummary, setExistingSummary] = useState<BorrowerSummary | null>(null);
  const [createdBorrower, setCreatedBorrower] = useState<Borrower | null>(null);
  const [showChoiceModal, setShowChoiceModal] = useState(false);

  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const scrollRef = useRef<KeyboardAwareScrollViewRef | null>(null);
  const phoneInputRef = useRef<TextInput | null>(null);
  const addressInputRef = useRef<TextInput | null>(null);
  const notesInputRef = useRef<TextInput | null>(null);

  const focusNextField = (nextRef: React.RefObject<TextInput | null>) => {
    nextRef.current?.focus();
    scrollRef.current?.scrollToFocusedInput();
  };

  useEffect(() => {
    if (!editBorrowerId) {
      return;
    }

    let isMounted = true;

    const loadBorrower = async () => {
      try {
        setLoadingBorrower(true);
        const summary = await borrowerService.getBorrowerSummary(editBorrowerId);
        if (isMounted) {
          setExistingSummary(summary);
          setCustomerName(summary.borrower.name);
          setContactNumber(summary.borrower.contact_number || '');
          setAddress(summary.borrower.address || '');
          setNotes(summary.borrower.notes || '');
        }
      } catch (error: any) {
        if (isMounted) {
          Alert.alert('Error', error.message || 'Could not load borrower details.');
          navigation.goBack();
        }
      } finally {
        if (isMounted) {
          setLoadingBorrower(false);
        }
      }
    };

    loadBorrower();

    return () => {
      isMounted = false;
    };
  }, [editBorrowerId, navigation]);

  const handleSave = async () => {
    if (!customerName.trim()) {
      Alert.alert('Error', 'Customer Name is required.');
      return;
    }
    setShowConfirmModal(true);
  };

  const handleConfirmSave = async () => {
    setShowConfirmModal(false);
    try {
      if (editBorrowerId) {
        await borrowerService.updateBorrower(editBorrowerId, {
          name: customerName.trim(),
          contact_number: contactNumber.trim() || null,
          address: address.trim() || null,
          notes: notes.trim() || null,
        });
        navigation.goBack();
        return;
      }

      const borrower = await borrowerService.createBorrower(
        customerName.trim(),
        contactNumber.trim() || undefined,
        address.trim() || undefined,
        notes.trim() || undefined
      );
      setCreatedBorrower(borrower);
      setShowChoiceModal(true);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not save borrower.');
    }
  };

  const handleCancel = () => {
    navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" backgroundColor={COLORS.background} />

      {/* 1. Header Bar */}
      <HeaderBar onBack={() => navigation.goBack()} />

      <KeyboardAwareScrollView
        ref={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Subheader */}
        <View style={styles.subheader}>
          <View style={styles.subheaderTextContainer}>
            <Text style={styles.subheaderTitle}>
              {isEditMode ? 'Edit Borrower' : 'Add Borrower'}
            </Text>
            <Text style={styles.subheaderSubtitle}>
              {isEditMode
                ? 'Update customer information.'
                : 'Create a new customer account.'}
            </Text>
          </View>
        </View>

        {loadingBorrower ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
        ) : (
          <>

        {/* 2. Form Card */}
        <View style={styles.formCard}>
          {/* Customer Name */}
          <View style={styles.inputGroup}>
            <Text style={styles.fieldLabel}>
              Customer Name <Text style={styles.asterisk}>*</Text>
            </Text>
            <TextInput
              style={styles.textInput}
              placeholder="Enter customer's full name"
              placeholderTextColor={COLORS.textMuted}
              value={customerName}
              onChangeText={setCustomerName}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => focusNextField(phoneInputRef)}
            />
          </View>

          {/* Contact Number */}
          <View style={styles.inputGroup}>
            <Text style={styles.fieldLabel}>Phone Number (Optional)</Text>
            <View style={styles.inputRowContainer}>
              <Feather name="phone" size={16} color={COLORS.textMuted} style={styles.inputIcon} />
              <TextInput
                ref={phoneInputRef}
                style={styles.iconTextInput}
                placeholder="09XXXXXXXXX"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="phone-pad"
                value={contactNumber}
                onChangeText={setContactNumber}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => focusNextField(addressInputRef)}
              />
            </View>
          </View>

          {/* Address */}
          <View style={styles.inputGroup}>
            <Text style={styles.fieldLabel}>Address (Optional)</Text>
            <View style={styles.inputRowContainer}>
              <Feather name="map-pin" size={16} color={COLORS.textMuted} style={styles.inputIcon} />
              <TextInput
                ref={addressInputRef}
                style={styles.iconTextInput}
                placeholder="Street / Barangay / Landmark"
                placeholderTextColor={COLORS.textMuted}
                value={address}
                onChangeText={setAddress}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => focusNextField(notesInputRef)}
              />
            </View>
          </View>

          {/* Notes */}
          <View style={styles.inputGroup}>
            <Text style={styles.fieldLabel}>Notes (Optional)</Text>
            <TextInput
              ref={notesInputRef}
              style={styles.notesInput}
              multiline
              numberOfLines={4}
              maxLength={200}
              placeholder="e.g. Neighbor from Purok 2. Usually pays on Saturdays."
              placeholderTextColor={COLORS.textMuted}
              value={notes}
              onChangeText={setNotes}
            />
          </View>
        </View>

        {/* 3. Customer Preview Card */}
        <View style={styles.previewCard}>
          <View style={styles.previewTop}>
            <View style={styles.previewAvatar}>
              <Ionicons name="person-outline" size={20} color={COLORS.primary} />
            </View>
            <View style={styles.previewInfo}>
              <Text style={styles.previewName}>{customerName || 'New Customer'}</Text>
              <Text style={styles.previewBalance}>
                Outstanding Balance: ₱{(existingSummary?.currentBalance ?? 0).toFixed(2)}
              </Text>
            </View>
          </View>

          <View style={styles.previewStatusBadge}>
            <Text style={styles.previewStatusBadgeText}>
              Status:{' '}
              {existingSummary
                ? getBorrowerStatusLabel(existingSummary.status)
                : 'New Borrower'}
            </Text>
          </View>

          <Text style={styles.previewHelperText}>
            {isEditMode
              ? 'All existing debt records, payments, and balances for this customer will remain intact.'
              : 'This customer will appear in your Ledger after saving. You can then record borrowed items or cash.'}
          </Text>
        </View>

        {/* 4. Action Buttons */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={styles.saveButton}
            activeOpacity={0.85}
            onPress={handleSave}
          >
            <MaterialCommunityIcons
              name={isEditMode ? 'content-save-outline' : 'account-plus-outline'}
              size={18}
              color="#FFFFFF"
              style={styles.saveIcon}
            />
            <Text style={styles.saveButtonText}>
              {isEditMode ? 'Save Changes' : 'Save Borrower'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            activeOpacity={0.85}
            onPress={handleCancel}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
          </>
        )}

        {/* Spacer for bottom navigation */}
        <View style={{ height: 100 }} />
      </KeyboardAwareScrollView>

      <BottomTabBar activeTab="Ledger" navigation={navigation} />

      {/* Choice Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showChoiceModal}
        onRequestClose={() => {
          setShowChoiceModal(false);
          navigation.goBack();
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add an initial debt?</Text>
            <Text style={styles.modalMessage}>
              Would you like to record a borrowed item or cash for {createdBorrower?.name} now?
            </Text>

            <View style={styles.modalActionsVertical}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnPrimary]}
                onPress={() => {
                  setShowChoiceModal(false);
                  if (createdBorrower) {
                    navigation.replace('BorrowerDetails', {
                      borrowerId: createdBorrower.id,
                      borrowerName: createdBorrower.name,
                    });
                    navigation.navigate('AddBorrowedItem', {
                      borrowerId: createdBorrower.id,
                      borrowerName: createdBorrower.name,
                    });
                  }
                }}
              >
                <Text style={styles.modalBtnPrimaryText}>+ Add Debt</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSecondary]}
                onPress={() => {
                  setShowChoiceModal(false);
                  navigation.goBack();
                }}
              >
                <Text style={styles.modalBtnSecondaryText}>Later</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Save Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showConfirmModal}
        onRequestClose={() => setShowConfirmModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {isEditMode ? 'Update borrower?' : 'Save borrower?'}
            </Text>
            <View style={styles.modalInfoContainer}>
              <View style={styles.modalInfoRow}>
                <Text style={styles.modalInfoLabel}>Name:</Text>
                <Text style={styles.modalInfoValue}>{customerName}</Text>
              </View>
              {contactNumber ? (
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Phone:</Text>
                  <Text style={styles.modalInfoValue}>{contactNumber}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.modalActionsVertical}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnPrimary]}
                onPress={handleConfirmSave}
              >
                <Text style={styles.modalBtnPrimaryText}>Save</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSecondary]}
                onPress={() => setShowConfirmModal(false)}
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
    marginBottom: SPACING.lg,
  },
  backButton: {
    marginRight: SPACING.md,
  },
  subheaderTextContainer: {
    flex: 1,
  },
  subheaderTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  subheaderSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },

  // ── Form Card & Inputs ──
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  inputGroup: {
    marginBottom: SPACING.md,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    marginBottom: SPACING.xs,
  },
  asterisk: {
    color: '#D32F2F', // red required asterisk
  },
  textInput: {
    backgroundColor: COLORS.background,
    borderColor: '#D1CAC2',
    borderWidth: 1.5,
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 14 : 10,
    fontSize: 14,
    color: COLORS.text,
  },

  // Input fields with leading icons
  inputRowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderColor: '#D1CAC2',
    borderWidth: 1.5,
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
  },
  inputIcon: {
    marginRight: SPACING.sm,
  },
  iconTextInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    paddingVertical: Platform.OS === 'ios' ? 14 : 10,
    paddingHorizontal: 0,
  },

  // Notes Multiline text field (approx 4 lines tall)
  notesInput: {
    backgroundColor: COLORS.background,
    borderColor: '#D1CAC2',
    borderWidth: 1.5,
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 13,
    color: COLORS.text,
    height: 90,
    textAlignVertical: 'top',
  },

  // ── Customer Preview Card ──
  previewCard: {
    backgroundColor: '#FAF5EE', // soft background matching JoSync theme
    borderRadius: ROUNDS.md,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  previewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginBottom: SPACING.sm,
  },
  previewAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.avatarBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewInfo: {
    justifyContent: 'center',
  },
  previewName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 2,
  },
  previewBalance: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  previewStatusBadge: {
    backgroundColor: '#EFECE9',
    borderRadius: ROUNDS.sm,
    paddingVertical: 6,
    paddingHorizontal: 12,
    alignSelf: 'flex-start',
    marginBottom: SPACING.sm,
  },
  previewStatusBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.textMuted,
  },
  previewHelperText: {
    fontSize: 11,
    color: COLORS.textMuted,
    lineHeight: 16,
  },

  // ── Action Buttons ──
  actionsContainer: {
    gap: SPACING.sm,
    marginBottom: 80, // buffer for tab bar
  },
  saveButton: {
    backgroundColor: COLORS.primary,
    borderRadius: ROUNDS.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  saveIcon: {
    marginRight: SPACING.xs,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  cancelButton: {
    backgroundColor: 'transparent',
    borderColor: COLORS.primary,
    borderWidth: 1.5,
    borderRadius: ROUNDS.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  cancelButtonText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: 'bold',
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
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 18,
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
  modalInfoContainer: {
    marginVertical: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: ROUNDS.md,
    padding: SPACING.md,
    backgroundColor: COLORS.background,
  },
  modalInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  modalInfoLabel: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  modalInfoValue: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '700',
  },
});
