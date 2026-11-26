import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  FlatList,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import HeaderBar from '../../components/HeaderBar';
import BottomTabBar, { useBottomBarHeight } from '../../components/BottomTabBar';
import { useKeyboardMetrics } from '../../hooks/useKeyboardMetrics';
import ProductCard, { ManagedProductItem } from '../../components/ProductCard';
import ProductManagementModals, {
  AddToListPromptState,
} from '../../components/ProductManagementModals';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { RootStackParamList } from '../../navigation/AppNavigator';
import {
  productService,
  PRODUCT_IN_SHOPPING_LIST_DELETE_ERROR,
  categoryService,
  shoppingListService,
} from '../../services';
import { resolveCategoryIcon } from '../../constants/categoryIcons';

type Props = NativeStackScreenProps<RootStackParamList, 'CategoryProducts'>;

export default function CategoryProductsScreen({ route, navigation }: Props) {
  const barHeight = useBottomBarHeight();
  const { isKeyboardVisible } = useKeyboardMetrics();
  const { categoryId, categoryName, initialFilter } = route.params;

  const [activeFilter, setActiveFilter] = useState<'ALL' | 'LOW' | 'OUT'>(
    initialFilter ?? 'ALL'
  );

  React.useEffect(() => {
    setActiveFilter(initialFilter ?? 'ALL');
  }, [initialFilter]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<ManagedProductItem | null>(null);
  const [statusModalVisible, setStatusModalVisible] = useState(false);
  const [actionModalVisible, setActionModalVisible] = useState(false);
  const [addToListPrompt, setAddToListPrompt] = useState<AddToListPromptState>({
    visible: false,
    productId: '',
    productName: '',
  });

  const [products, setProducts] = useState<ManagedProductItem[]>([]);
  const [resolvedCategoryName, setResolvedCategoryName] = useState(categoryName || 'Category');
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const [category, categoryProducts, activeItemProductIds] = await Promise.all([
        categoryService.getCategoryById(categoryId),
        productService.getProductsByCategory(categoryId),
        shoppingListService.getActiveShoppingListProductIds(),
      ]);

      const displayCatName = category?.name || categoryName || 'Category';
      const categoryIconId = resolveCategoryIcon(category?.icon, displayCatName).id;
      setResolvedCategoryName(displayCatName);

      const uiProducts: ManagedProductItem[] = categoryProducts.map((p) => ({
        ...p,
        categoryName: displayCatName,
        categoryIconId,
        isInActiveShoppingList: activeItemProductIds.has(p.id),
      }));
      setProducts(uiProducts);
    } catch (error) {
      console.error('Failed to load products:', error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [categoryId])
  );

  const filteredProducts = products.filter((product) => {
    if (searchQuery && !product.name.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    if (activeFilter === 'LOW') return product.stock_status === 'low';
    if (activeFilter === 'OUT') return product.stock_status === 'out';
    return true;
  });

  const lowStockCount = products.filter((p) => p.stock_status === 'low').length;
  const outStockCount = products.filter((p) => p.stock_status === 'out').length;

  const handleProductPress = (product: ManagedProductItem) => {
    setSelectedProduct(product);
    setStatusModalVisible(true);
  };

  const handleStatusChange = async (newStatus: 'high' | 'low' | 'out') => {
    if (!selectedProduct) return;

    if (selectedProduct.isInActiveShoppingList) {
      return;
    }

    setStatusModalVisible(false);

    const productName = selectedProduct.name;
    const productId = selectedProduct.id;

    try {
      if (selectedProduct.stock_status !== newStatus) {
        await productService.updateStockStatus(productId, newStatus);

        if (newStatus === 'low' || newStatus === 'out') {
          await loadData();
          setAddToListPrompt({ visible: true, productId, productName });
          return;
        }
      }
      await loadData();
    } catch (err: any) {
      Alert.alert('Cannot Update Status', err.message || 'Could not update stock status.');
      await loadData();
    }
  };

  const handleAddToListConfirm = async () => {
    const { productId } = addToListPrompt;
    setAddToListPrompt({ visible: false, productId: '', productName: '' });
    try {
      await shoppingListService.addProductToShoppingList(productId);
      await loadData();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not add item to the shopping list.');
    }
  };

  const handleAddToListDismiss = () => {
    setAddToListPrompt({ visible: false, productId: '', productName: '' });
  };

  const handleAddProduct = () => {
    navigation.navigate('AddProduct', { categoryId, categoryName: resolvedCategoryName });
  };

  const handleActionPress = (product: ManagedProductItem) => {
    setSelectedProduct(product);
    setActionModalVisible(true);
  };

  const handleEditProduct = (product: ManagedProductItem) => {
    navigation.navigate('AddProduct', {
      categoryId,
      categoryName: resolvedCategoryName,
      editProductId: product.id,
    });
  };

  const handleDeleteProduct = (product: ManagedProductItem) => {
    if (product.isInActiveShoppingList) {
      Alert.alert('Cannot Delete Product', PRODUCT_IN_SHOPPING_LIST_DELETE_ERROR);
      return;
    }

    Alert.alert(
      'Confirm Delete',
      `Are you sure you want to delete "${product.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              await productService.deleteProduct(product.id);
              await loadData();
            } catch (err: any) {
              Alert.alert('Cannot Delete Product', err.message || 'Could not delete product.');
              await loadData();
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" backgroundColor={COLORS.background} />

      {/* 1. Header Bar */}
      <HeaderBar onBack={() => navigation.goBack()} showProfile={false} />

      {/* 2. Category Header */}
      <View style={styles.categoryHeader}>
        <View style={styles.categoryHeaderLeft}>
          <View style={styles.categoryTitleContainer}>
            <Text style={styles.categoryTitle}>{resolvedCategoryName}</Text>
            <Text style={styles.categorySubtitle}>Manage items in this category</Text>
          </View>
        </View>
        <View style={styles.categoryHeaderRight} />
      </View>

      {/* 3. Search Bar */}
      <View style={styles.searchSection}>
        <View style={styles.searchContainer}>
          <Feather name="search" size={16} color={COLORS.textMuted} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      {/* 4. Non-clipping Filter Pills Bar */}
      <View style={styles.filterSection}>
        <View style={styles.filterWrapRow}>
          <TouchableOpacity
            style={[
              styles.filterPill,
              activeFilter === 'ALL' ? styles.filterPillActive : styles.filterPillInactive,
            ]}
            onPress={() => setActiveFilter('ALL')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.filterPillText,
                activeFilter === 'ALL' ? styles.filterPillTextActive : styles.filterPillTextInactive,
              ]}
              numberOfLines={1}
            >
              All
            </Text>
            <View
              style={[
                styles.pillBadge,
                activeFilter === 'ALL' ? styles.pillBadgeActive : styles.pillBadgeInactive,
              ]}
            >
              <Text
                style={[
                  styles.pillBadgeText,
                  activeFilter === 'ALL' ? styles.pillBadgeTextActive : styles.pillBadgeTextInactive,
                ]}
              >
                {products.length}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterPill,
              activeFilter === 'LOW' ? styles.filterPillLowActive : styles.filterPillInactive,
            ]}
            onPress={() => setActiveFilter('LOW')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.filterPillText,
                activeFilter === 'LOW' ? styles.filterPillTextActive : styles.filterPillTextInactive,
              ]}
              numberOfLines={1}
            >
              Low Stock
            </Text>
            <View
              style={[
                styles.pillBadge,
                activeFilter === 'LOW' ? styles.pillBadgeActive : styles.pillBadgeInactive,
              ]}
            >
              <Text
                style={[
                  styles.pillBadgeText,
                  activeFilter === 'LOW' ? styles.pillBadgeTextActive : styles.pillBadgeTextInactive,
                ]}
              >
                {lowStockCount}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterPill,
              activeFilter === 'OUT' ? styles.filterPillOutActive : styles.filterPillInactive,
            ]}
            onPress={() => setActiveFilter('OUT')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.filterPillText,
                activeFilter === 'OUT' ? styles.filterPillTextActive : styles.filterPillTextInactive,
              ]}
              numberOfLines={1}
            >
              Out of Stock
            </Text>
            <View
              style={[
                styles.pillBadge,
                activeFilter === 'OUT' ? styles.pillBadgeActive : styles.pillBadgeInactive,
              ]}
            >
              <Text
                style={[
                  styles.pillBadgeText,
                  activeFilter === 'OUT' ? styles.pillBadgeTextActive : styles.pillBadgeTextInactive,
                ]}
              >
                {outStockCount}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* 5. Product List */}
      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={handleProductPress}
              onActionPress={handleActionPress}
            />
          )}
          contentContainerStyle={[styles.listContent, { paddingBottom: barHeight + 36 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              {searchQuery.trim() ? (
                <>
                  <View style={styles.emptyIconCircleNeutral}>
                    <MaterialCommunityIcons name="magnify" size={26} color={COLORS.textMuted} />
                  </View>
                  <Text style={styles.emptyTitle}>No matching products</Text>
                  <Text style={styles.emptyText}>Try a different product name.</Text>
                </>
              ) : activeFilter === 'LOW' ? (
                <>
                  <View style={styles.emptyIconCircleSuccess}>
                    <MaterialCommunityIcons
                      name="check-circle-outline"
                      size={28}
                      color={COLORS.success}
                    />
                  </View>
                  <Text style={styles.emptyTitle}>No low stock products</Text>
                  <Text style={styles.emptyText}>
                    None of the items in this category are running low right now.
                  </Text>
                </>
              ) : activeFilter === 'OUT' ? (
                <>
                  <View style={styles.emptyIconCircleSuccess}>
                    <MaterialCommunityIcons
                      name="check-circle-outline"
                      size={28}
                      color={COLORS.success}
                    />
                  </View>
                  <Text style={styles.emptyTitle}>No out of stock products</Text>
                  <Text style={styles.emptyText}>
                    None of the items in this category are currently out of stock.
                  </Text>
                </>
              ) : (
                <>
                  <View style={styles.emptyIconCircleNeutral}>
                    <MaterialCommunityIcons
                      name="package-variant-closed"
                      size={26}
                      color={COLORS.textMuted}
                    />
                  </View>
                  <Text style={styles.emptyTitle}>No products yet</Text>
                  <Text style={styles.emptyText}>
                    Tap Add Product to add items to this category.
                  </Text>
                </>
              )}
            </View>
          }
        />
      )}

      {/* 6. Floating Action Button */}
      {!isKeyboardVisible && (
        <TouchableOpacity
          style={[styles.fab, { bottom: barHeight + 16 }]}
          activeOpacity={0.85}
          onPress={handleAddProduct}
        >
          <Ionicons name="add" size={22} color="#FFFFFF" />
          <Text style={styles.fabText}>Add Product</Text>
        </TouchableOpacity>
      )}

      {/* 7. Bottom Navigation Bar */}
      <BottomTabBar activeTab="Inventory" navigation={navigation} />

      {/* 8. Shared Product Management Modals */}
      <ProductManagementModals
        selectedProduct={selectedProduct}
        statusModalVisible={statusModalVisible}
        actionModalVisible={actionModalVisible}
        addToListPrompt={addToListPrompt}
        onCloseStatusModal={() => setStatusModalVisible(false)}
        onCloseActionModal={() => setActionModalVisible(false)}
        onSelectStatus={handleStatusChange}
        onEditProduct={handleEditProduct}
        onDeleteProduct={handleDeleteProduct}
        onConfirmAddToList={handleAddToListConfirm}
        onDismissAddToList={handleAddToListDismiss}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  categoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  categoryHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  categoryTitleContainer: {
    flex: 1,
  },
  categoryTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  categorySubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  categoryHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchSection: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xs,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3EDE4',
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
  },
  searchIcon: {
    marginRight: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    padding: 0,
  },
  filterSection: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  filterWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: ROUNDS.full,
    paddingHorizontal: 13,
    paddingVertical: 8,
    minHeight: 38,
  },
  filterPillActive: {
    backgroundColor: COLORS.primary,
  },
  filterPillLowActive: {
    backgroundColor: '#B45309',
  },
  filterPillOutActive: {
    backgroundColor: '#C62828',
  },
  filterPillInactive: {
    backgroundColor: '#EFECE9',
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  filterPillTextInactive: {
    color: COLORS.text,
  },
  pillBadge: {
    borderRadius: ROUNDS.full,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginLeft: SPACING.xs,
  },
  pillBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  pillBadgeInactive: {
    backgroundColor: '#D1CAC2',
  },
  pillBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  pillBadgeTextActive: {
    color: '#FFFFFF',
  },
  pillBadgeTextInactive: {
    color: COLORS.text,
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 100,
    gap: SPACING.sm,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  emptyIconCircleSuccess: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E2F7E6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  emptyIconCircleNeutral: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F3EFEA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  fab: {
    position: 'absolute',
    bottom: 84,
    right: SPACING.lg,
    backgroundColor: COLORS.primary,
    borderRadius: ROUNDS.full,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  fabText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    marginLeft: SPACING.xs,
  },
  bottomTabBar: {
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
});
