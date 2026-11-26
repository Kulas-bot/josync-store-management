import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  Platform,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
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
import KeyboardAwareScrollView from '../../components/KeyboardAwareScrollView';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { RootStackParamList } from '../../navigation/AppNavigator';
import BottomTabBar from '../../components/BottomTabBar';
import {
  borrowerService,
  BorrowerStatus,
  BorrowerSummary,
  getBorrowerStatusLabel,
} from '../../services/borrowerService';
import { categoryService } from '../../services/categoryService';
import { productService } from '../../services/productService';
import { Category, Product } from '../../types/db';
import {
  formatDisplayDate,
  formatPickerDateToYMD,
  getTodayPHDateString,
  isFuturePHDate,
  phDateStringToPickerDate,
} from '../../utils/date';
import {
  parseWholePesoInput,
  sanitizeMonetaryInput,
} from '../../utils/money';

// ─── Types & Configuration ───────────────────────────────────────────────────

type Props = NativeStackScreenProps<RootStackParamList, 'AddBorrowedItem'>;

type BorrowType = 'PRODUCT' | 'CASH';

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function AddBorrowedItemScreen({ route, navigation }: Props) {
  const { borrowerId, borrowerName } = route.params;

  const [borrowType, setBorrowType] = useState<BorrowType>('PRODUCT');
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [amount, setAmount] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [borrowDate, setBorrowDate] = useState<string>(() => getTodayPHDateString());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [borrowerSummary, setBorrowerSummary] = useState<BorrowerSummary | null>(null);

  // Dropdown dropdown states (simulation)
  const [showCatDropdown, setShowCatDropdown] = useState(false);
  const [showProductDropdown, setShowProductDropdown] = useState(false);

  const loadScreenData = async () => {
    try {
      const [cats, summary] = await Promise.all([
        categoryService.getAllCategories(),
        borrowerService.getBorrowerSummary(borrowerId),
      ]);
      setBorrowerSummary(summary);
      setCategories(cats);
      if (cats.length > 0 && !selectedCategory) {
        handleCategorySelect(cats[0]);
      }
    } catch (err) {
      console.log(err);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadScreenData();
    }, [borrowerId])
  );

  const handleCategorySelect = async (category: Category) => {
    setSelectedCategory(category);
    setShowCatDropdown(false);

    try {
      const prods = await productService.getProductsByCategory(category.id);
      setProducts(prods);
      if (prods.length > 0) {
        setSelectedProduct(prods[0]);
        setUnitPrice('');
        setQuantity('1');
      } else {
        setSelectedProduct(null);
        setUnitPrice('');
        setQuantity('1');
      }
    } catch (err) {
      console.log(err);
    }
  };

  const handleProductSelect = (prod: Product) => {
    setSelectedProduct(prod);
    setShowProductDropdown(false);
    setUnitPrice('');
    setQuantity('1');
  };

  interface BorrowConfirmDetails {
    borrowerId: string;
    itemType: 'product' | 'cash';
    amount: number;
    productId?: string;
    notes?: string;
    borrowedAt?: string;
    quantity?: number;
    itemName: string;
    unitPrice?: number;
  }

  const [confirmModalVisible, setConfirmModalVisible] = useState(false);
  const [confirmDetails, setConfirmDetails] = useState<BorrowConfirmDetails | null>(null);

  const handleSave = async () => {
    if (borrowerSummary?.borrower.deleted_at) {
      Alert.alert(
        'Archived Borrower',
        'This borrower is archived. Restore the borrower before adding debt.'
      );
      return;
    }

    let finalAmount = 0;
    let parsedQuantity = 1;
    let parsedUnitPriceValue: number | undefined;

    if (borrowType === 'PRODUCT') {
      if (!selectedProduct) {
        Alert.alert('Error', 'Please select a product.');
        return;
      }

      parsedQuantity = parseInt(quantity, 10);
      if (isNaN(parsedQuantity) || !Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
        Alert.alert('Error', 'Quantity must be a whole number starting from 1.');
        return;
      }

      const unitPriceCheck = parseWholePesoInput(unitPrice, 'Price per item');
      if (!unitPriceCheck.valid || unitPriceCheck.value === null) {
        Alert.alert('Invalid Amount', unitPriceCheck.error || 'Please enter a valid whole peso price.');
        return;
      }

      parsedUnitPriceValue = unitPriceCheck.value;
      finalAmount = parsedQuantity * parsedUnitPriceValue;
    } else {
      const amountCheck = parseWholePesoInput(amount, 'Amount');
      if (!amountCheck.valid || amountCheck.value === null) {
        Alert.alert('Invalid Amount', amountCheck.error || 'Please enter a valid whole peso amount.');
        return;
      }
      finalAmount = amountCheck.value;
    }

    if (isFuturePHDate(borrowDate)) {
      Alert.alert('Invalid Date', 'Borrowing date cannot be in the future.');
      return;
    }

    setConfirmDetails({
      borrowerId,
      itemType: borrowType === 'PRODUCT' ? 'product' : 'cash',
      amount: finalAmount,
      productId: borrowType === 'PRODUCT' ? selectedProduct?.id : undefined,
      notes: notes.trim() || undefined,
      borrowedAt: borrowDate,
      quantity: borrowType === 'PRODUCT' ? parsedQuantity : undefined,
      itemName: borrowType === 'PRODUCT' ? selectedProduct?.name || '' : 'Cash',
      unitPrice: parsedUnitPriceValue,
    });
    setConfirmModalVisible(true);
  };

  const handleConfirmSave = async () => {
    setConfirmModalVisible(false);
    if (!confirmDetails) return;
    try {
      await borrowerService.createBorrowedItem(
        confirmDetails.borrowerId,
        confirmDetails.itemType,
        confirmDetails.amount,
        confirmDetails.productId,
        confirmDetails.notes,
        confirmDetails.borrowedAt,
        confirmDetails.quantity
      );
      navigation.goBack();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not save debt record.');
    }
  };

  const handleCancel = () => {
    navigation.goBack();
  };

  const currentStatus: BorrowerStatus = borrowerSummary?.status ?? 'NEW';
  const currentStatusLabel = getBorrowerStatusLabel(currentStatus);
  const statusDotColor =
    currentStatus === 'PAID'
      ? '#4ADE80'
      : currentStatus === 'NEW'
      ? '#93C5FD'
      : currentStatus === 'UNPAID'
      ? '#FCA5A5'
      : '#F59E0B';
  const formattedBorrowDate = formatDisplayDate(borrowDate, 'long');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" backgroundColor={COLORS.background} />

      {/* 1. Header Bar */}
      <HeaderBar onBack={() => navigation.goBack()} />

      <KeyboardAwareScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Subheader */}
        <View style={styles.subheader}>
          <View style={styles.subheaderTextContainer}>
            <Text style={styles.subheaderTitle}>Add Debt</Text>
            <Text style={styles.subheaderSubtitle}>Update customer ledger</Text>
          </View>
        </View>

        {/* 2. Borrower Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryLeft}>
            <View style={styles.summaryAvatarCircle}>
              <Ionicons name="person-outline" size={22} color="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.borrowerName}>
                {borrowerSummary?.borrower.name || borrowerName}
              </Text>
              <View style={styles.statusBadge}>
                <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
                <Text style={styles.statusBadgeText}>{currentStatusLabel}</Text>
              </View>
            </View>
          </View>

          <View style={styles.summaryRight}>
            <Text style={styles.balanceLabel}>Outstanding Balance</Text>
            <Text style={styles.balanceValue}>
              ₱{(borrowerSummary?.currentBalance ?? 0).toFixed(2)}
            </Text>
          </View>
        </View>

        {/* 3. Borrow Type Tab Switcher */}
        <View style={styles.typeSwitcher}>
          <TouchableOpacity
            style={[
              styles.typeTab,
              borrowType === 'PRODUCT' ? styles.typeTabActive : styles.typeTabInactive,
            ]}
            onPress={() => {
              setBorrowType('PRODUCT');
              setAmount('');
            }}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons
              name="package-variant-closed"
              size={18}
              color={borrowType === 'PRODUCT' ? COLORS.primary : COLORS.textMuted}
            />
            <Text
              style={[
                styles.typeTabText,
                borrowType === 'PRODUCT' ? styles.typeTabTextActive : styles.typeTabTextInactive,
              ]}
            >
              Product
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.typeTab,
              borrowType === 'CASH' ? styles.typeTabActive : styles.typeTabInactive,
            ]}
            onPress={() => {
              setBorrowType('CASH');
              setAmount('');
            }}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons
              name="cash"
              size={18}
              color={borrowType === 'CASH' ? COLORS.primary : COLORS.textMuted}
            />
            <Text
              style={[
                styles.typeTabText,
                borrowType === 'CASH' ? styles.typeTabTextActive : styles.typeTabTextInactive,
              ]}
            >
              Cash
            </Text>
          </TouchableOpacity>
        </View>

        {/* 4. Form Input Card */}
        <View style={styles.formCard}>
          {borrowType === 'PRODUCT' ? (
            <View>
              {/* Product Category Dropdown */}
              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>Product Category</Text>
                <TouchableOpacity
                  style={styles.dropdownSelector}
                  activeOpacity={0.85}
                  onPress={() => {
                    setShowCatDropdown(!showCatDropdown);
                    setShowProductDropdown(false);
                  }}
                >
                  <Text style={styles.dropdownText}>{selectedCategory ? selectedCategory.name : 'Select Category'}</Text>
                  <Feather
                    name={showCatDropdown ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={COLORS.textMuted}
                  />
                </TouchableOpacity>

                {showCatDropdown && (
                  <View style={styles.dropdownMenu}>
                    {categories.map((cat) => (
                      <TouchableOpacity
                        key={cat.id}
                        style={styles.dropdownOption}
                        onPress={() => handleCategorySelect(cat)}
                      >
                        <Text style={styles.dropdownOptionText}>{cat.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              {/* Product Dropdown */}
              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>Product</Text>
                <TouchableOpacity
                  style={styles.dropdownSelector}
                  activeOpacity={0.85}
                  onPress={() => {
                    setShowProductDropdown(!showProductDropdown);
                    setShowCatDropdown(false);
                  }}
                >
                  <Text style={styles.dropdownText}>{selectedProduct ? selectedProduct.name : 'Select Product'}</Text>
                  <Feather
                    name={showProductDropdown ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={COLORS.textMuted}
                  />
                </TouchableOpacity>

                {showProductDropdown && (
                  <View style={styles.dropdownMenu}>
                    {products.map((prod) => (
                      <TouchableOpacity
                        key={prod.id}
                        style={styles.dropdownOption}
                        onPress={() => handleProductSelect(prod)}
                      >
                        <Text style={styles.dropdownOptionText}>
                          {prod.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            </View>
          ) : null}

          {borrowType === 'PRODUCT' ? (
            <>
              {/* Quantity */}
              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>Quantity</Text>
                <View style={styles.quantityContainer}>
                  <TouchableOpacity
                    style={styles.quantityBtn}
                    onPress={() => {
                      const current = parseInt(quantity, 10) || 1;
                      if (current > 1) {
                        setQuantity((current - 1).toString());
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quantityBtnText}>−</Text>
                  </TouchableOpacity>

                  <View style={styles.quantityValBox}>
                    <Text style={styles.quantityValueText}>{quantity || '1'}</Text>
                  </View>

                  <TouchableOpacity
                    style={styles.quantityBtn}
                    onPress={() => {
                      const current = parseInt(quantity, 10) || 1;
                      setQuantity((current + 1).toString());
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quantityBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Unit Price */}
              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>Price per Item (Whole Pesos)</Text>
                <View style={styles.currencyInputRow}>
                  <Text style={styles.currencySymbol}>₱</Text>
                  <TextInput
                    style={styles.currencyInput}
                    keyboardType="number-pad"
                    placeholder="0"
                    placeholderTextColor="#CCCCCC"
                    value={unitPrice}
                    onChangeText={(text) => {
                      setUnitPrice(sanitizeMonetaryInput(text));
                    }}
                  />
                </View>
                <View style={styles.divider} />
                {unitPrice.includes('.') && (
                  <Text style={{ color: '#D32F2F', fontSize: 12, marginTop: 4, fontWeight: '600' }}>
                    Please enter a whole peso amount without decimals.
                  </Text>
                )}
              </View>

              {/* Calculated Total */}
              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>Total</Text>
                <Text style={styles.totalValueText}>
                  ₱{((parseInt(quantity, 10) || 0) * (parseWholePesoInput(unitPrice).value ?? 0)).toFixed(2)}
                </Text>
              </View>
            </>
          ) : (
            /* Amount to Borrow Field */
            <View style={styles.inputGroup}>
              <Text style={styles.fieldLabel}>Amount Borrowed (Whole Pesos)</Text>
              <View style={styles.currencyInputRow}>
                <Text style={styles.currencySymbol}>₱</Text>
                <TextInput
                  style={styles.currencyInput}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor="#CCCCCC"
                  value={amount}
                  onChangeText={(text) => {
                    setAmount(sanitizeMonetaryInput(text));
                  }}
                />
              </View>
              <View style={styles.divider} />
              {amount.includes('.') && (
                <Text style={{ color: '#D32F2F', fontSize: 12, marginTop: 4, fontWeight: '600' }}>
                  Please enter a whole peso amount without decimals.
                </Text>
              )}
            </View>
          )}

          {/* Borrowing Date Selector (applies to both Product and Cash) */}
          <View style={styles.inputGroup}>
            <Text style={styles.fieldLabel}>Borrowing Date</Text>
            <TouchableOpacity
              style={styles.dateSelector}
              activeOpacity={0.7}
              onPress={() => setShowDatePicker(true)}
            >
              <Feather name="calendar" size={16} color={COLORS.textMuted} style={styles.dateIcon} />
              <Text style={styles.dateInput}>{formattedBorrowDate}</Text>
            </TouchableOpacity>
          </View>

          {showDatePicker && (
            <DateTimePicker
              value={phDateStringToPickerDate(borrowDate)}
              mode="date"
              display="default"
              maximumDate={phDateStringToPickerDate(getTodayPHDateString())}
              onChange={(event, selectedDate) => {
                setShowDatePicker(Platform.OS === 'ios');
                if (event.type === 'dismissed' || !selectedDate) {
                  return;
                }
                const pickedYMD = formatPickerDateToYMD(selectedDate);
                if (isFuturePHDate(pickedYMD)) {
                  Alert.alert('Invalid Date', 'Future dates are not allowed.');
                  return;
                }
                setBorrowDate(pickedYMD);
              }}
            />
          )}

          {/* Notes (Optional) Field */}
          <View style={styles.inputGroup}>
            <Text style={styles.fieldLabel}>Notes (Optional)</Text>
            <TextInput
              style={styles.notesInput}
              multiline
              numberOfLines={3}
              maxLength={150}
              placeholder="e.g. Borrowed in the afternoon"
              placeholderTextColor={COLORS.textMuted}
              value={notes}
              onChangeText={setNotes}
            />
          </View>
        </View>

        {/* 5. Action Buttons */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={styles.saveButton}
            activeOpacity={0.85}
            onPress={handleSave}
          >
            <MaterialCommunityIcons
              name="check-decagram-outline"
              size={18}
              color="#FFFFFF"
              style={styles.saveIcon}
            />
            <Text style={styles.saveButtonText}>Add to Customer Debt</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            activeOpacity={0.85}
            onPress={handleCancel}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>

        {/* Spacer for bottom navigation */}
        <View style={{ height: 100 }} />
      </KeyboardAwareScrollView>

      {/* 6. Bottom Navigation Bar */}
      <BottomTabBar activeTab="Ledger" navigation={navigation} />

      {/* Save Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={confirmModalVisible}
        onRequestClose={() => setConfirmModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Save debt record?</Text>
            <Text style={styles.modalMessage}>
              Please review the borrowing details before saving. Saved transactions cannot be edited or cancelled.
            </Text>

            {confirmDetails?.itemType === 'product' ? (
              <View style={styles.modalInfoContainer}>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Borrower:</Text>
                  <Text style={styles.modalInfoValue}>
                    {borrowerSummary?.borrower.name || borrowerName}
                  </Text>
                </View>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Transaction Type:</Text>
                  <Text style={styles.modalInfoValue}>Product Borrowing</Text>
                </View>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Product:</Text>
                  <Text style={styles.modalInfoValue}>{confirmDetails.itemName}</Text>
                </View>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Quantity:</Text>
                  <Text style={styles.modalInfoValue}>{confirmDetails.quantity}</Text>
                </View>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Price per Item:</Text>
                  <Text style={styles.modalInfoValue}>₱{confirmDetails.unitPrice?.toFixed(2)}</Text>
                </View>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Total Amount:</Text>
                  <Text style={styles.modalInfoValue}>₱{confirmDetails.amount.toFixed(2)}</Text>
                </View>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Borrowing Date:</Text>
                  <Text style={styles.modalInfoValue}>
                    {formatDisplayDate(confirmDetails.borrowedAt, 'long')}
                  </Text>
                </View>
                {confirmDetails.notes ? (
                  <View style={styles.modalInfoRow}>
                    <Text style={styles.modalInfoLabel}>Notes:</Text>
                    <Text style={styles.modalInfoValue}>{confirmDetails.notes}</Text>
                  </View>
                ) : null}
              </View>
            ) : (
              <View style={styles.modalInfoContainer}>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Borrower:</Text>
                  <Text style={styles.modalInfoValue}>
                    {borrowerSummary?.borrower.name || borrowerName}
                  </Text>
                </View>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Transaction Type:</Text>
                  <Text style={styles.modalInfoValue}>Cash Borrowing</Text>
                </View>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Amount:</Text>
                  <Text style={styles.modalInfoValue}>₱{confirmDetails?.amount.toFixed(2)}</Text>
                </View>
                <View style={styles.modalInfoRow}>
                  <Text style={styles.modalInfoLabel}>Borrowing Date:</Text>
                  <Text style={styles.modalInfoValue}>
                    {formatDisplayDate(confirmDetails?.borrowedAt, 'long')}
                  </Text>
                </View>
                {confirmDetails?.notes ? (
                  <View style={styles.modalInfoRow}>
                    <Text style={styles.modalInfoLabel}>Notes:</Text>
                    <Text style={styles.modalInfoValue}>{confirmDetails.notes}</Text>
                  </View>
                ) : null}
              </View>
            )}

            <View style={styles.modalActionsVertical}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnPrimary]}
                onPress={handleConfirmSave}
              >
                <Text style={styles.modalBtnPrimaryText}>Save</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSecondary]}
                onPress={() => setConfirmModalVisible(false)}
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

  // ── Borrower Summary Card ──
  summaryCard: {
    backgroundColor: COLORS.primary,
    borderRadius: ROUNDS.md,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  summaryAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  borrowerName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: ROUNDS.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F59E0B',
  },
  statusBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  summaryRight: {
    alignItems: 'flex-end',
  },
  balanceLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
    fontWeight: '500',
    marginBottom: 2,
  },
  balanceValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  // ── Borrow Type Switcher ──
  typeSwitcher: {
    flexDirection: 'row',
    backgroundColor: '#EFECE9',
    borderRadius: ROUNDS.md,
    padding: 4,
    marginBottom: SPACING.lg,
    gap: 4,
  },
  typeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingVertical: 10,
    borderRadius: ROUNDS.sm,
  },
  typeTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  typeTabInactive: {
    backgroundColor: 'transparent',
  },
  typeTabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  typeTabTextActive: {
    color: COLORS.primary,
  },
  typeTabTextInactive: {
    color: COLORS.textMuted,
  },

  // ── Form Card & Inputs ──
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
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

  // Simulated Select dropdown elements
  dropdownSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.background,
    borderColor: '#D1CAC2',
    borderWidth: 1.5,
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 14 : 10,
  },
  dropdownText: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500',
  },
  dropdownMenu: {
    backgroundColor: COLORS.background,
    borderColor: '#D1CAC2',
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderBottomLeftRadius: ROUNDS.md,
    borderBottomRightRadius: ROUNDS.md,
    marginTop: -4,
    overflow: 'hidden',
    zIndex: 10,
  },
  dropdownOption: {
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: '#EFECE9',
  },
  dropdownOptionText: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '500',
  },

  // Currency Numeric Inputs
  currencyInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  currencySymbol: {
    fontSize: 30,
    fontWeight: '700',
    color: COLORS.primary,
    marginRight: SPACING.sm,
  },
  currencyInput: {
    fontSize: 30,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
    padding: 0,
  },
  divider: {
    height: 1.5,
    backgroundColor: COLORS.border,
    marginTop: SPACING.xs,
  },

  // Date Picker Selector (matches RecordPaymentScreen)
  dateSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderColor: '#D1CAC2',
    borderWidth: 1.5,
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 14 : 12,
  },
  dateIcon: {
    marginRight: SPACING.sm,
  },
  dateInput: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500',
  },

  // Notes Field
  notesInput: {
    backgroundColor: COLORS.background,
    borderColor: '#D1CAC2',
    borderWidth: 1.5,
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 13,
    color: COLORS.text,
    height: 70,
    textAlignVertical: 'top',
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
  textInput: {
    backgroundColor: COLORS.background,
    borderColor: '#D1CAC2',
    borderWidth: 1.5,
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 14 : 10,
    fontSize: 13,
    color: COLORS.text,
  },
  totalValueText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
    marginVertical: 4,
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
    textAlign: 'center',
    lineHeight: 18,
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
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: SPACING.sm,
  },
  quantityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  quantityBtn: {
    width: 48,
    height: 48,
    borderWidth: 1.5,
    borderColor: '#D1CAC2',
    borderRadius: ROUNDS.md,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quantityBtnText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  quantityValBox: {
    minWidth: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: SPACING.md,
  },
  quantityValueText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
  },
});
