import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Alert,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  MaterialCommunityIcons,
  FontAwesome5,
  Feather,
} from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/AppNavigator';
import BottomTabBar, { useBottomBarHeight } from '../../components/BottomTabBar';
import HeaderBar from '../../components/HeaderBar';
import KeyboardAwareModal from '../../components/KeyboardAwareModal';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { shoppingListService, StoreShoppingItem } from '../../services/shoppingListService';
import { storeService } from '../../services/storeService';

type Props = NativeStackScreenProps<RootStackParamList, 'StoreShoppingList'>;

export default function StoreShoppingListScreen({ route, navigation }: Props) {
  const { storeId, storeName, listId } = route.params;
  const bottomBarHeight = useBottomBarHeight();

  const [items, setItems] = useState<StoreShoppingItem[]>([]);
  const [currentStoreName, setCurrentStoreName] = useState(storeName);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);

  // Edit Store modal state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editStoreNameInput, setEditStoreNameInput] = useState('');
  const [editStoreError, setEditStoreError] = useState<string | null>(null);
  const [savingStore, setSavingStore] = useState(false);

  const loadStoreItems = async () => {
    try {
      setLoading(true);
      const [groups, latestStore] = await Promise.all([
        shoppingListService.getStoreGroupedShoppingItems(listId),
        storeId ? storeService.getStoreById(storeId) : Promise.resolve(null),
      ]);

      if (latestStore) {
        setCurrentStoreName(latestStore.name);
      }

      const matchedGroup = groups.find((g) => g.storeId === storeId);
      if (matchedGroup) {
        setItems(matchedGroup.items);
        if (!latestStore) {
          setCurrentStoreName(matchedGroup.storeName);
        }
      } else {
        setItems([]);
      }
    } catch (err) {
      console.error('Failed to load store items:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenEditStore = () => {
    if (!storeId) return;
    setEditStoreNameInput(currentStoreName);
    setEditStoreError(null);
    setEditModalVisible(true);
  };

  const handleCloseEditStore = () => {
    if (savingStore) return;
    setEditModalVisible(false);
    setEditStoreError(null);
  };

  const handleSaveStoreName = async () => {
    if (!storeId) return;
    const trimmed = editStoreNameInput.trim();
    if (!trimmed) {
      setEditStoreError('Store name is required.');
      return;
    }

    try {
      setSavingStore(true);
      setEditStoreError(null);
      await storeService.updateStore(storeId, trimmed);
      setCurrentStoreName(trimmed);
      setEditModalVisible(false);
    } catch (err: any) {
      setEditStoreError(err?.message || 'Could not update store name.');
    } finally {
      setSavingStore(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadStoreItems();
    }, [listId, storeId])
  );

  const toggleItem = async (itemId: string) => {
    const item = items.find((i) => i.id === itemId);
    if (!item) return;

    try {
      const newStatus = !item.purchased;
      await shoppingListService.markItemAsPurchased(itemId, newStatus);
      setItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, purchased: newStatus } : i))
      );
    } catch (err) {
      console.error('Failed to toggle item:', err);
    }
  };

  const executeStoreCompletion = async (itemsToComplete: StoreShoppingItem[]) => {
    try {
      setLoading(true);

      // Complete only this store's items; do not finalize the overall shopping session
      await shoppingListService.completeStoreItems(
        listId,
        itemsToComplete.map((item) => item.id)
      );

      setModalVisible(false);

      // Return to the main Shopping List screen without stacking duplicate screens
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('ShoppingList');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not complete shopping at this store.');
    } finally {
      setLoading(false);
    }
  };

  const handleTapFinish = async () => {
    if (items.length === 0) return;

    const hasUnchecked = items.some((i) => !i.purchased);
    if (hasUnchecked) {
      setModalVisible(true);
    } else {
      await executeStoreCompletion(items);
    }
  };

  const handleConfirmAllPurchased = async () => {
    await executeStoreCompletion(items);
  };

  const totalProducts = items.length;
  const lowStockCount = items.filter((i) => i.statusAtCreation === 'low').length;
  const outOfStockCount = items.filter((i) => i.statusAtCreation === 'out').length;
  const purchasedCount = items.filter((i) => i.purchased).length;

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
        {/* 2. Subheader Area */}
        <View style={styles.subheader}>
          <View style={styles.subheaderLeft}>
            <Text style={styles.planLabel}>ITEMS TO BUY AT THIS STORE</Text>
            <View style={styles.storeTitleRow}>
              <Text style={styles.subheaderTitle} numberOfLines={2}>
                {currentStoreName}
              </Text>
              {storeId && (
                <TouchableOpacity
                  style={styles.editStoreBtn}
                  activeOpacity={0.75}
                  onPress={handleOpenEditStore}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Edit Store"
                >
                  <Feather name="edit-2" size={16} color={COLORS.primary} />
                </TouchableOpacity>
              )}
            </View>
            <Text style={styles.subheaderSubtitle}>
              {purchasedCount} of {totalProducts} {totalProducts === 1 ? 'item' : 'items'} purchased at this store.
            </Text>
          </View>
          <View style={styles.storeIconCircle}>
            <FontAwesome5 name="store" size={20} color={COLORS.primary} />
          </View>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* 3. Summary Cards */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryBadge}>
                <Text style={styles.summaryBadgeText}>{totalProducts}</Text>
              </View>
              <View>
                <Text style={styles.summaryTitle}>Items to Buy Here</Text>
                <Text style={styles.summarySubtitle}>
                  {purchasedCount === totalProducts && totalProducts > 0
                    ? 'Shopping at this store is complete!'
                    : 'Check off items as you buy them'}
                </Text>
              </View>
            </View>

            {/* Split Stats row */}
            <View style={styles.statsRow}>
              {/* Card 1: Low Stock */}
              <View style={styles.statCard}>
                <Text style={styles.statNumberLow}>{lowStockCount}</Text>
                <Text style={styles.statLabel}>Low Stock</Text>
              </View>

              {/* Card 2: Out of Stock */}
              <View style={styles.statCard}>
                <Text style={styles.statNumberOut}>{outOfStockCount}</Text>
                <Text style={styles.statLabel}>Out of Stock</Text>
              </View>
            </View>

            {/* 4. Product Checklist */}
            <View style={styles.itemsSection}>
              <Text style={styles.sectionHeaderTitle}>PRODUCT CHECKLIST</Text>

              {items.length === 0 ? (
                <Text style={styles.emptyText}>No items for this store.</Text>
              ) : (
                <View style={styles.itemsList}>
                  {items.map((item) => {
                    const isChecked = item.purchased;
                    const isOut = item.statusAtCreation === 'out';

                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[
                          styles.productCard,
                          isChecked ? styles.productCardChecked : styles.productCardUnchecked,
                        ]}
                        onPress={() => toggleItem(item.id)}
                        activeOpacity={0.8}
                      >
                        <View style={styles.productLeft}>
                          {/* Checkbox circle */}
                          <View
                            style={[
                              styles.checkboxCircle,
                              isChecked
                                ? styles.checkboxCircleChecked
                                : styles.checkboxCircleUnchecked,
                            ]}
                          >
                            {isChecked && (
                              <MaterialCommunityIcons name="check" size={14} color="#FFFFFF" />
                            )}
                          </View>

                          {/* Product Details */}
                          <View style={styles.productTextContainer}>
                            <Text
                              style={[
                                styles.productName,
                                isChecked
                                  ? styles.productNameChecked
                                  : styles.productNameUnchecked,
                              ]}
                            >
                              {item.productName}
                            </Text>
                            <Text style={styles.productCategory}>{item.categoryName}</Text>
                          </View>
                        </View>

                        {/* Right Status Badge */}
                        <View
                          style={[
                            styles.statusBadge,
                            isChecked
                              ? styles.statusBadgeChecked
                              : isOut
                              ? styles.statusBadgeOut
                              : styles.statusBadgeLow,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusBadgeText,
                              isChecked
                                ? styles.statusBadgeTextChecked
                                : isOut
                                ? styles.statusBadgeTextOut
                                : styles.statusBadgeTextLow,
                            ]}
                          >
                            {isChecked ? 'BOUGHT' : isOut ? 'OUT' : 'LOW'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}

        {/* Bottom spacer so sticky button doesn't overlap */}
        <View style={{ height: bottomBarHeight + 70 }} />
      </ScrollView>

      {/* 5. Sticky Bottom Action Button */}
      <View style={[styles.stickyButtonContainer, { bottom: bottomBarHeight + 16 }]}>
        <TouchableOpacity
          style={[
            styles.finishButton,
            (items.length === 0 || loading) && styles.finishButtonDisabled,
          ]}
          disabled={items.length === 0 || loading}
          activeOpacity={items.length === 0 || loading ? 1 : 0.85}
          onPress={handleTapFinish}
        >
          <MaterialCommunityIcons
            name="check-all"
            size={18}
            color={items.length === 0 || loading ? '#8C827A' : '#FFFFFF'}
            style={styles.finishIcon}
          />
          <Text
            style={[
              styles.finishButtonText,
              (items.length === 0 || loading) && styles.finishButtonTextDisabled,
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            Finish Shopping at This Store
          </Text>
        </TouchableOpacity>
      </View>

      {/* 6. Unchecked Items Confirmation Dialog Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Some items are unchecked.</Text>
            <Text style={styles.modalMessage}>
              Are you sure you bought all the items at this store?
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.modalBtnCancelText} numberOfLines={2}>
                  Back to List
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnFinish]}
                onPress={handleConfirmAllPurchased}
              >
                <Text style={styles.modalBtnFinishText} numberOfLines={2}>
                  Yes, Bought All
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 7. Edit Store Modal */}
      <KeyboardAwareModal
        visible={editModalVisible}
        onRequestClose={handleCloseEditStore}
      >
        <View style={styles.editModalContent}>
          <Text style={styles.modalTitle}>Edit Store</Text>

          <View style={styles.editFieldGroup}>
            <Text style={styles.editFieldLabel}>Store Name</Text>
            <TextInput
              style={styles.editTextInput}
              placeholder="Enter store name"
              placeholderTextColor={COLORS.textMuted}
              value={editStoreNameInput}
              onChangeText={(text) => {
                setEditStoreNameInput(text);
                if (editStoreError) setEditStoreError(null);
              }}
              maxLength={50}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleSaveStoreName}
            />
            {editStoreError ? (
              <Text style={styles.editErrorText}>{editStoreError}</Text>
            ) : null}
          </View>

          <View style={styles.editModalActions}>
            <TouchableOpacity
              style={[styles.editModalBtn, styles.editModalBtnPrimary]}
              activeOpacity={0.85}
              onPress={handleSaveStoreName}
              disabled={savingStore}
            >
              {savingStore ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.editModalBtnPrimaryText}>Save Changes</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.editModalBtn, styles.editModalBtnCancel]}
              activeOpacity={0.85}
              onPress={handleCloseEditStore}
              disabled={savingStore}
            >
              <Text style={styles.editModalBtnCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAwareModal>

      <BottomTabBar activeTab="List" navigation={navigation} />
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.lg,
  },
  subheaderLeft: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  planLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  storeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: 6,
  },
  subheaderTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
    flexShrink: 1,
  },
  editStoreBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FCEAE3',
    borderWidth: 1,
    borderColor: '#F0D5C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subheaderSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 18,
  },
  storeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#FCEAE3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginBottom: SPACING.sm,
  },
  summaryBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FCEAE3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBadgeText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 2,
  },
  summarySubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  statsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  statNumberLow: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 2,
  },
  statNumberOut: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#DC2626',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  itemsSection: {
    marginBottom: SPACING.lg,
  },
  sectionHeaderTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
    marginBottom: SPACING.sm,
    paddingHorizontal: 2,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 24,
    color: COLORS.textMuted,
    fontSize: 13,
  },
  itemsList: {
    gap: SPACING.sm,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  productCardChecked: {
    opacity: 0.55,
  },
  productCardUnchecked: {
    opacity: 1,
  },
  productLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flex: 1,
  },
  checkboxCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  checkboxCircleChecked: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  checkboxCircleUnchecked: {
    backgroundColor: 'transparent',
    borderColor: '#D1CAC2',
  },
  productTextContainer: {
    flex: 1,
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
  },
  productNameChecked: {
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  productNameUnchecked: {
    color: COLORS.text,
  },
  productCategory: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  statusBadge: {
    borderRadius: ROUNDS.full,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
  },
  statusBadgeChecked: {
    backgroundColor: '#E2F7E6',
  },
  statusBadgeLow: {
    backgroundColor: '#FDF0DC',
  },
  statusBadgeOut: {
    backgroundColor: '#FCE4E4',
  },
  statusBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  statusBadgeTextChecked: {
    color: '#2D8A4E',
  },
  statusBadgeTextLow: {
    color: '#C87619',
  },
  statusBadgeTextOut: {
    color: '#D32F2F',
  },
  stickyButtonContainer: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
  },
  finishButton: {
    backgroundColor: '#10B981',
    borderRadius: ROUNDS.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  finishButtonDisabled: {
    backgroundColor: '#D1CAC2',
    shadowOpacity: 0,
    elevation: 0,
  },
  finishIcon: {
    marginRight: SPACING.xs,
  },
  finishButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  finishButtonTextDisabled: {
    color: '#8C827A',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalContent: {
    width: '90%',
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: SPACING.lg,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    width: '100%',
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: SPACING.xs,
    borderRadius: ROUNDS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnCancel: {
    backgroundColor: 'transparent',
    borderColor: COLORS.primary,
    borderWidth: 1.5,
  },
  modalBtnCancelText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  modalBtnFinish: {
    backgroundColor: '#10B981',
  },
  modalBtnFinishText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  editModalContent: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  editFieldGroup: {
    marginTop: SPACING.xs,
    marginBottom: SPACING.lg,
  },
  editFieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: SPACING.xs,
  },
  editTextInput: {
    backgroundColor: COLORS.background,
    borderColor: '#D1CAC2',
    borderWidth: 1.5,
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 13 : 10,
    fontSize: 15,
    color: COLORS.text,
  },
  editErrorText: {
    color: '#D32F2F',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  editModalActions: {
    gap: SPACING.sm,
  },
  editModalBtn: {
    minHeight: 46,
    borderRadius: ROUNDS.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  editModalBtnPrimary: {
    backgroundColor: COLORS.primary,
  },
  editModalBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  editModalBtnCancel: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  editModalBtnCancelText: {
    color: COLORS.textMuted,
    fontSize: 15,
    fontWeight: '600',
  },
});
