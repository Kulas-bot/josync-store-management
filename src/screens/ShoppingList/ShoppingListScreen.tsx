import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Platform,
  Modal,
  ActivityIndicator,
  Alert,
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
import FeatureIcon from '../../components/FeatureIcon';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { shoppingListService, StoreShoppingGroup, StoreShoppingItem } from '../../services/shoppingListService';

type Props = NativeStackScreenProps<RootStackParamList, 'ShoppingList'>;

export default function ShoppingListScreen({ navigation }: Props) {
  const bottomBarHeight = useBottomBarHeight();
  const [storeGroups, setStoreGroups] = useState<StoreShoppingGroup[]>([]);
  const [listId, setListId] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const list = await shoppingListService.getOrCreateActiveShoppingList();
      setListId(list.id);

      const groups = await shoppingListService.getStoreGroupedShoppingItems(list.id);
      setStoreGroups(groups);
    } catch (err) {
      console.error('Failed to load shopping list data:', err);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  const allItems: StoreShoppingItem[] = storeGroups.flatMap((g) => g.items);
  const totalProducts = allItems.length;
  const lowStockCount = allItems.filter((p) => p.statusAtCreation === 'low').length;
  const outOfStockCount = allItems.filter((p) => p.statusAtCreation === 'out').length;
  const purchasedCount = allItems.filter((p) => p.purchased).length;
  const unpurchasedCount = totalProducts - purchasedCount;

  const executeOverallCompletion = async () => {
    if (!listId) return;

    try {
      setLoading(true);
      await shoppingListService.finalizeShoppingSession(listId);
      setModalVisible(false);
      navigation.navigate('Dashboard');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not complete shopping.');
    } finally {
      setLoading(false);
    }
  };

  const handleTapFinish = async () => {
    if (!listId || allItems.length === 0) return;

    const hasUnchecked = allItems.some((p) => !p.purchased);

    if (hasUnchecked) {
      // Some products are still unchecked -> Show confirmation dialog before finalizing the whole session
      setModalVisible(true);
    } else {
      // All products are checked -> Finalize the shopping session directly
      await executeOverallCompletion();
    }
  };

  const handleConfirmAllPurchased = async () => {
    await executeOverallCompletion();
  };

  const handleStorePress = (group: StoreShoppingGroup) => {
    if (!listId) return;
    navigation.navigate('StoreShoppingList', {
      storeId: group.storeId,
      storeName: group.storeName,
      listId: listId,
    });
  };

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
            <Text style={styles.planLabel}>RESTOCK PLAN</Text>
            <Text style={styles.subheaderTitle}>Shopping List</Text>
            <Text style={styles.subheaderSubtitle}>
              Grouped by store where items are bought. Select a store to view items to buy.
            </Text>
          </View>
          <View style={styles.basketIconCircle}>
            <FeatureIcon feature="shoppingList" size={22} color={COLORS.primary} />
          </View>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* 3. Summary Card */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryBadge}>
                <Text style={styles.summaryBadgeText}>{totalProducts}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryTitle}>Total Items</Text>
                <Text style={styles.summarySubtitle}>
                  {purchasedCount > 0 ? `${purchasedCount} of ${totalProducts} purchased` : 'Ready to shop'}
                </Text>
              </View>
              {storeGroups.length > 0 && (
                <View style={styles.storeCountBadge}>
                  <Text style={styles.storeCountBadgeText}>
                    {storeGroups.length} {storeGroups.length === 1 ? 'store' : 'stores'}
                  </Text>
                </View>
              )}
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

            {/* 4. Store Groups Section */}
            <View style={styles.sectionHeaderContainer}>
              <Text style={styles.sectionHeaderTitle}>STORES ({storeGroups.length})</Text>
            </View>

            {storeGroups.length === 0 ? (
              <View style={styles.emptyContainer}>
                <MaterialCommunityIcons name="clipboard-text-outline" size={48} color={COLORS.textMuted} style={{ marginBottom: 12 }} />
                <Text style={styles.emptyTitle}>Your shopping list is empty</Text>
                <Text style={styles.emptySubtitle}>
                  Items marked as Low Stock or Out of Stock can be added here automatically.
                </Text>
              </View>
            ) : (
              <View style={styles.storeListContainer}>
                {storeGroups.map((group) => {
                  const isUnassigned = group.storeId === null;
                  const isStoreComplete = group.purchasedCount === group.totalCount && group.totalCount > 0;

                  return (
                    <TouchableOpacity
                      key={group.storeId ?? '__unassigned__'}
                      style={[
                        styles.storeCard,
                        isStoreComplete && styles.storeCardComplete,
                      ]}
                      activeOpacity={0.75}
                      onPress={() => handleStorePress(group)}
                    >
                      {/* Store Icon */}
                      <View style={[
                        styles.storeIconWrapper,
                        isStoreComplete && styles.storeIconWrapperComplete,
                        isUnassigned && styles.storeIconWrapperUnassigned,
                      ]}>
                        <MaterialCommunityIcons
                          name={isUnassigned ? 'package-variant-closed' : isStoreComplete ? 'check' : 'storefront-outline'}
                          size={22}
                          color={isStoreComplete ? '#10B981' : COLORS.primary}
                        />
                      </View>

                      {/* Store Details */}
                      <View style={styles.storeInfo}>
                        <Text style={[styles.storeName, isStoreComplete && styles.storeNameComplete]}>
                          {group.storeName}
                        </Text>
                        <Text style={styles.storeItemCount}>
                          {group.totalCount} {group.totalCount === 1 ? 'item' : 'items'} • {group.purchasedCount > 0 ? `${group.purchasedCount} bought` : `${group.unpurchasedCount} to buy`}
                        </Text>

                        {/* Sub tags for Low / Out */}
                        <View style={styles.storeTagsRow}>
                          {group.outOfStockCount > 0 && (
                            <View style={styles.outTag}>
                              <Text style={styles.outTagText}>{group.outOfStockCount} Out</Text>
                            </View>
                          )}
                          {group.lowStockCount > 0 && (
                            <View style={styles.lowTag}>
                              <Text style={styles.lowTagText}>{group.lowStockCount} Low</Text>
                            </View>
                          )}
                          {isStoreComplete && (
                            <View style={styles.completeTag}>
                              <Text style={styles.completeTagText}>Done</Text>
                            </View>
                          )}
                        </View>
                      </View>

                      {/* Right Chevron & Arrow */}
                      <View style={styles.storeRightAction}>
                        <Feather name="chevron-right" size={20} color={COLORS.textMuted} />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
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
            (allItems.length === 0 || loading) && styles.finishButtonDisabled,
          ]}
          disabled={allItems.length === 0 || loading}
          activeOpacity={allItems.length === 0 || loading ? 1 : 0.85}
          onPress={handleTapFinish}
        >
          <MaterialCommunityIcons
            name="check-all"
            size={18}
            color={allItems.length === 0 || loading ? '#8C827A' : '#FFFFFF'}
            style={styles.finishIcon}
          />
          <Text
            style={[
              styles.finishButtonText,
              (allItems.length === 0 || loading) && styles.finishButtonTextDisabled,
            ]}
          >
            Finish Shopping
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
            <Text style={styles.modalTitle}>Unpurchased Items Remaining</Text>
            <Text style={styles.modalMessage}>
              {unpurchasedCount} {unpurchasedCount === 1 ? 'item is' : 'items are'} still unchecked across your stores. Are you sure you want to mark all remaining items as bought and finish this shopping session?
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
  subheaderTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 6,
  },
  subheaderSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 18,
  },
  basketIconCircle: {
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
  storeCountBadge: {
    backgroundColor: '#FAF5EE',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: ROUNDS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  storeCountBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.xl,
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
  sectionHeaderContainer: {
    marginBottom: SPACING.sm,
    paddingHorizontal: 2,
  },
  sectionHeaderTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
  storeListContainer: {
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  storeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  storeCardComplete: {
    backgroundColor: '#F8FAF9',
    borderColor: '#D1E7DD',
  },
  storeIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FCEAE3',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  storeIconWrapperComplete: {
    backgroundColor: '#E2F7E6',
  },
  storeIconWrapperUnassigned: {
    backgroundColor: '#EFECE9',
  },
  storeInfo: {
    flex: 1,
  },
  storeName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  storeNameComplete: {
    color: '#2D8A4E',
  },
  storeItemCount: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  storeTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
  },
  outTag: {
    backgroundColor: '#FCE4E4',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: ROUNDS.full,
  },
  outTagText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#D32F2F',
  },
  lowTag: {
    backgroundColor: '#FDF0DC',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: ROUNDS.full,
  },
  lowTagText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#C87619',
  },
  completeTag: {
    backgroundColor: '#E2F7E6',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: ROUNDS.full,
  },
  completeTagText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#2D8A4E',
  },
  storeRightAction: {
    marginLeft: SPACING.sm,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: SPACING.lg,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 18,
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
});
