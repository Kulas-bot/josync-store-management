import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  Platform,
  ActivityIndicator,
  Alert,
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
import { useFocusEffect } from '@react-navigation/native';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { RootStackParamList } from '../../navigation/AppNavigator';
import BottomTabBar, { useBottomBarHeight } from '../../components/BottomTabBar';
import HeaderBar from '../../components/HeaderBar';
import FeatureIcon from '../../components/FeatureIcon';
import CategoryIcon from '../../components/CategoryIcon';
import KeyboardAwareScrollView from '../../components/KeyboardAwareScrollView';
import { useKeyboardMetrics } from '../../hooks/useKeyboardMetrics';
import ProductCard, { ManagedProductItem } from '../../components/ProductCard';
import ProductManagementModals, {
  AddToListPromptState,
} from '../../components/ProductManagementModals';
import {
  categoryService,
  productService,
  PRODUCT_IN_SHOPPING_LIST_DELETE_ERROR,
  shoppingListService,
} from '../../services';
import { CategoryIconId, resolveCategoryIcon } from '../../constants/categoryIcons';

// ─── Types ───────────────────────────────────────────────────────────────────

type Props = NativeStackScreenProps<RootStackParamList, 'Inventory'>;
type StockFilterMode = 'all' | 'low' | 'out';

interface Category {
  id: string;
  name: string;
  count: number;
  iconId: CategoryIconId;
  iconBgColor: string;
  lowCount?: number;
  outCount?: number;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface CategoryRowProps {
  item: Category;
  isEditing: boolean;
  onPress: (item: Category) => void;
  onEdit: (item: Category) => void;
  onDelete: (item: Category) => void;
}

function CategoryRow({ item, isEditing, onPress, onEdit, onDelete }: CategoryRowProps) {
  return (
    <TouchableOpacity
      style={styles.categoryCard}
      activeOpacity={0.75}
      onPress={() => isEditing ? undefined : onPress(item)}
    >
      {/* Icon circle */}
      <View style={[styles.categoryIconCircle, { backgroundColor: item.iconBgColor }]}>
        <CategoryIcon
          iconId={item.iconId}
          size={22}
          color={COLORS.primary}
        />
      </View>

      {/* Name + product count */}
      <View style={styles.categoryInfo}>
        <Text style={styles.categoryName}>{item.name}</Text>
        <Text style={styles.categoryCount}>
          {item.count} {item.count === 1 ? 'item' : 'items'}
        </Text>
      </View>

      {/* Low stock badge + action icon */}
      <View style={styles.categoryRight}>
        {!isEditing && (
          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
            {item.lowCount !== undefined && item.lowCount > 0 && (
              <View style={styles.lowBadge}>
                <Text style={styles.lowBadgeText}>{item.lowCount} Low</Text>
              </View>
            )}
            {item.outCount !== undefined && item.outCount > 0 && (
              <View style={[styles.lowBadge, { backgroundColor: '#FCE4E4' }]}>
                <Text style={[styles.lowBadgeText, { color: '#D32F2F' }]}>{item.outCount} Out</Text>
              </View>
            )}
          </View>
        )}
        {isEditing ? (
          <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
            <TouchableOpacity onPress={() => onEdit(item)} style={styles.editIconCircle}>
              <Feather name="edit-2" size={15} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => onDelete(item)} style={styles.deleteIconCircle}>
              <Feather name="trash-2" size={15} color="#D32F2F" />
            </TouchableOpacity>
          </View>
        ) : (
          <Feather name="chevron-right" size={18} color={COLORS.textMuted} />
        )}
      </View>
    </TouchableOpacity>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function InventoryScreen({ route, navigation }: Props) {
  const bottomBarHeight = useBottomBarHeight();
  const { isKeyboardVisible } = useKeyboardMetrics();
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [allProducts, setAllProducts] = React.useState<ManagedProductItem[]>([]);
  const [totalItems, setTotalItems] = React.useState<number>(0);
  const [lowStockCount, setLowStockCount] = React.useState<number>(0);
  const [outOfStockCount, setOutOfStockCount] = React.useState<number>(0);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [isEditing, setIsEditing] = React.useState<boolean>(false);
  const [activeStockFilter, setActiveStockFilter] = React.useState<StockFilterMode | null>(
    route.params?.stockFilter ?? null
  );

  // Direct product management modal states for filtered view
  const [selectedProduct, setSelectedProduct] = React.useState<ManagedProductItem | null>(null);
  const [statusModalVisible, setStatusModalVisible] = React.useState(false);
  const [actionModalVisible, setActionModalVisible] = React.useState(false);
  const [addToListPrompt, setAddToListPrompt] = React.useState<AddToListPromptState>({
    visible: false,
    productId: '',
    productName: '',
  });

  React.useEffect(() => {
    setActiveStockFilter(route.params?.stockFilter ?? null);
    setSearchQuery('');
  }, [route.params?.stockFilter]);

  const loadInventoryData = async () => {
    try {
      const [cats, prods, protectedIds] = await Promise.all([
        categoryService.getAllCategories(),
        productService.getAllProducts(),
        shoppingListService.getActiveShoppingListProductIds(),
      ]);

      const total = prods.length;
      const lowTotal = prods.filter(p => p.stock_status === 'low').length;
      const outTotal = prods.filter(p => p.stock_status === 'out').length;

      setTotalItems(total);
      setLowStockCount(lowTotal);
      setOutOfStockCount(outTotal);

      const categoryMetaMap = new Map(
        cats.map((cat) => [
          cat.id,
          {
            name: cat.name,
            iconId: resolveCategoryIcon(cat.icon, cat.name).id,
          },
        ])
      );
      setAllProducts(
        prods.map((p) => {
          const meta = categoryMetaMap.get(p.category_id);
          return {
            ...p,
            categoryName: meta?.name || 'Category',
            categoryIconId: meta?.iconId || 'drinks',
            isInActiveShoppingList: protectedIds.has(p.id),
          };
        })
      );

      const mappedCategories = cats.map(cat => {
        const catProds = prods.filter(p => p.category_id === cat.id);
        const lowProdsCount = catProds.filter(p => p.stock_status === 'low').length;
        const outProdsCount = catProds.filter(p => p.stock_status === 'out').length;

        const resolvedIcon = resolveCategoryIcon(cat.icon, cat.name);
        const iconBgColor = COLORS.activeTabBg;

        return {
          id: cat.id,
          name: cat.name,
          count: catProds.length,
          iconId: resolvedIcon.id,
          iconBgColor,
          lowCount: lowProdsCount > 0 ? lowProdsCount : undefined,
          outCount: outProdsCount > 0 ? outProdsCount : undefined
        };
      });

      setCategories(mappedCategories);
      setLoading(false);
    } catch (error) {
      console.error(error);
      setLoading(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      let isMounted = true;
      loadInventoryData().then(() => {
        if (!isMounted) return;
      });
      return () => {
        isMounted = false;
      };
    }, [])
  );

  const handleCategoryPress = (item: Category) => {
    navigation.navigate('CategoryProducts', { categoryId: item.id, categoryName: item.name });
  };

  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
  };

  const handleAddCategory = () => {
    navigation.navigate('AddCategory');
  };

  const handleEditCategories = () => {
    setIsEditing(!isEditing);
  };

  const handleEditCategory = (item: Category) => {
    navigation.navigate('AddCategory', { editCategoryId: item.id });
  };

  const handleDeleteCategory = (item: Category) => {
    if (item.count > 0) {
      Alert.alert('Cannot Delete', 'This category cannot be deleted while it still has items.');
      return;
    }
    Alert.alert(
      'Confirm Delete',
      `Are you sure you want to delete the category "${item.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              await categoryService.deleteCategory(item.id);
              await loadInventoryData();
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Something went wrong.');
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  const filteredCategories = categories.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredStockProducts = React.useMemo(() => {
    if (!activeStockFilter) return [];
    const q = searchQuery.trim().toLowerCase();
    return allProducts.filter((p) => {
      if (activeStockFilter === 'low' && p.stock_status !== 'low') return false;
      if (activeStockFilter === 'out' && p.stock_status !== 'out') return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [allProducts, activeStockFilter, searchQuery]);

  const handleManagedProductPress = (product: ManagedProductItem) => {
    setSelectedProduct(product);
    setStatusModalVisible(true);
  };

  const handleManagedProductAction = (product: ManagedProductItem) => {
    setSelectedProduct(product);
    setActionModalVisible(true);
  };

  const handleManagedStatusChange = async (newStatus: 'high' | 'low' | 'out') => {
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
        await loadInventoryData();

        if (newStatus === 'low' || newStatus === 'out') {
          setAddToListPrompt({ visible: true, productId, productName });
          return;
        }
      } else {
        await loadInventoryData();
      }
    } catch (err: any) {
      Alert.alert('Cannot Update Status', err.message || 'Could not update stock status.');
      await loadInventoryData();
    }
  };

  const handleManagedEditProduct = (product: ManagedProductItem) => {
    navigation.navigate('AddProduct', {
      categoryId: product.category_id,
      categoryName: product.categoryName,
      editProductId: product.id,
    });
  };

  const handleManagedDeleteProduct = (product: ManagedProductItem) => {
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
              await loadInventoryData();
            } catch (err: any) {
              Alert.alert('Cannot Delete Product', err.message || 'Could not delete product.');
              await loadInventoryData();
            }
          },
        },
      ]
    );
  };

  const handleManagedAddToListConfirm = async () => {
    const { productId } = addToListPrompt;
    setAddToListPrompt({ visible: false, productId: '', productName: '' });
    try {
      await shoppingListService.addProductToShoppingList(productId);
      await loadInventoryData();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not add item to the shopping list.');
    }
  };

  const handleManagedAddToListDismiss = () => {
    setAddToListPrompt({ visible: false, productId: '', productName: '' });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" backgroundColor={COLORS.background} />

      <HeaderBar onBack={() => navigation.goBack()} />

      <KeyboardAwareScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >

        {/* ── Search Bar ── */}
        <View style={styles.searchContainer}>
          <Feather name="search" size={16} color={COLORS.textMuted} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder={
              activeStockFilter
                ? 'Search products or categories...'
                : 'Search categories...'
            }
            placeholderTextColor={COLORS.textMuted}
            onChangeText={handleSearchChange}
            value={searchQuery}
            returnKeyType="search"
          />
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : activeStockFilter ? (
          <>
            {/* ── Section Header with 1-tap switch back to Categories ── */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                {activeStockFilter === 'low'
                  ? 'Low Stock Products'
                  : activeStockFilter === 'out'
                  ? 'Out of Stock Products'
                  : 'All Products'}
              </Text>
              <TouchableOpacity
                style={styles.categoriesBackLink}
                activeOpacity={0.75}
                onPress={() => {
                  setActiveStockFilter(null);
                  setSearchQuery('');
                }}
              >
                <Feather name="grid" size={13} color={COLORS.primary} />
                <Text style={styles.categoriesBackLinkText}>Categories</Text>
              </TouchableOpacity>
            </View>

            {/* ── Non-clipping Availability Filter Pills (All / Low Stock / Out of Stock) ── */}
            <View style={styles.stockFilterWrap}>
              <TouchableOpacity
                style={[
                  styles.stockFilterChip,
                  activeStockFilter === 'all' && styles.stockFilterChipAllActive,
                ]}
                activeOpacity={0.8}
                onPress={() => setActiveStockFilter('all')}
              >
                <Text
                  style={[
                    styles.stockFilterChipText,
                    activeStockFilter === 'all' && styles.stockFilterChipTextActive,
                  ]}
                  numberOfLines={1}
                >
                  All ({totalItems})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.stockFilterChip,
                  activeStockFilter === 'low' && styles.stockFilterChipLowActive,
                ]}
                activeOpacity={0.8}
                onPress={() => setActiveStockFilter('low')}
              >
                <MaterialCommunityIcons
                  name="alert-circle-outline"
                  size={15}
                  color={activeStockFilter === 'low' ? '#FFFFFF' : '#B45309'}
                />
                <Text
                  style={[
                    styles.stockFilterChipText,
                    activeStockFilter === 'low'
                      ? styles.stockFilterChipTextActive
                      : { color: '#B45309' },
                  ]}
                  numberOfLines={1}
                >
                  Low Stock ({lowStockCount})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.stockFilterChip,
                  activeStockFilter === 'out' && styles.stockFilterChipOutActive,
                ]}
                activeOpacity={0.8}
                onPress={() => setActiveStockFilter('out')}
              >
                <MaterialCommunityIcons
                  name="close-circle-outline"
                  size={15}
                  color={activeStockFilter === 'out' ? '#FFFFFF' : '#C62828'}
                />
                <Text
                  style={[
                    styles.stockFilterChipText,
                    activeStockFilter === 'out'
                      ? styles.stockFilterChipTextActive
                      : { color: '#C62828' },
                  ]}
                  numberOfLines={1}
                >
                  Out of Stock ({outOfStockCount})
                </Text>
              </TouchableOpacity>
            </View>

            {filteredStockProducts.length === 0 ? (
              <View style={styles.emptyFilteredCard}>
                {searchQuery.trim() ? (
                  <>
                    <View style={styles.emptyIconCircleNeutral}>
                      <MaterialCommunityIcons
                        name="magnify"
                        size={26}
                        color={COLORS.textMuted}
                      />
                    </View>
                    <Text style={styles.emptyFilteredTitle}>No matching products</Text>
                    <Text style={styles.emptyFilteredMessage}>
                      Try a different product or category name.
                    </Text>
                  </>
                ) : activeStockFilter === 'low' ? (
                  <>
                    <View style={styles.emptyIconCircleSuccess}>
                      <MaterialCommunityIcons
                        name="check-circle-outline"
                        size={28}
                        color={COLORS.success}
                      />
                    </View>
                    <Text style={styles.emptyFilteredTitle}>No low stock products</Text>
                    <Text style={styles.emptyFilteredMessage}>
                      None of your items are running low right now.
                    </Text>
                  </>
                ) : activeStockFilter === 'out' ? (
                  <>
                    <View style={styles.emptyIconCircleSuccess}>
                      <MaterialCommunityIcons
                        name="check-circle-outline"
                        size={28}
                        color={COLORS.success}
                      />
                    </View>
                    <Text style={styles.emptyFilteredTitle}>No out of stock products</Text>
                    <Text style={styles.emptyFilteredMessage}>
                      None of your products are currently out of stock.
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
                    <Text style={styles.emptyFilteredTitle}>No products yet</Text>
                    <Text style={styles.emptyFilteredMessage}>
                      Open a category to add products to your inventory.
                    </Text>
                  </>
                )}
              </View>
            ) : (
              <View style={styles.categoryList}>
                {filteredStockProducts.map((prod) => (
                  <ProductCard
                    key={prod.id}
                    product={prod}
                    showCategoryName
                    onPress={handleManagedProductPress}
                    onActionPress={handleManagedProductAction}
                  />
                ))}
              </View>
            )}
          </>
        ) : (
          <>
            {/* ── Stat Cards ── */}
            <View style={styles.statRow}>
              {/* Total Items */}
              <View style={styles.statCard}>
                <View style={styles.statIconRow}>
                  <FeatureIcon
                    feature="inventory"
                    size={16}
                    color={COLORS.textMuted}
                  />
                  <Text style={styles.statLabel}>Total Items</Text>
                </View>
                <Text style={styles.statValue}>{totalItems}</Text>
              </View>

              {/* Low Stock */}
              <View style={[styles.statCard, styles.statCardLow]}>
                <View style={styles.statIconRow}>
                  <MaterialCommunityIcons name="alert-outline" size={14} color={COLORS.primary} />
                  <Text style={[styles.statLabel, styles.statLabelLow]}>Low Stock</Text>
                </View>
                <Text style={[styles.statValue, styles.statValueLow]}>{lowStockCount}</Text>
              </View>
            </View>

            {/* ── Categories ── */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Categories</Text>
              <TouchableOpacity onPress={handleEditCategories}>
                <Text style={[styles.editButton, isEditing && { color: COLORS.primary }]}>
                  {isEditing ? 'Done' : 'Edit'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Category list */}
            <View style={styles.categoryList}>
              {filteredCategories.length === 0 ? (
                <Text style={{ textAlign: 'center', color: COLORS.textMuted, marginVertical: 20 }}>
                  No categories found.
                </Text>
              ) : (
                filteredCategories.map((item) => (
                  <CategoryRow 
                    key={item.id} 
                    item={item} 
                    isEditing={isEditing} 
                    onPress={handleCategoryPress} 
                    onEdit={handleEditCategory}
                    onDelete={handleDeleteCategory}
                  />
                ))
              )}
            </View>

            {/* ── Promo / CTA Card ── */}
            <View style={styles.promoCard}>
              {/* Geometric shapes icon group */}
              <View style={styles.promoIconGroup}>
                {/* Triangle */}
                <View style={styles.triangleWrapper}>
                  <View style={styles.triangle} />
                </View>
                <View style={styles.promoShapeRow}>
                  {/* Square */}
                  <View style={styles.promoSquare} />
                  {/* Circle */}
                  <View style={styles.promoCircle} />
                </View>
              </View>

              <Text style={styles.promoTitle}>Need a new section for your store?</Text>
              <Text style={styles.promoSubtitle}>
                Categories help you keep track of{'\n'}which items sell fast!
              </Text>
            </View>
          </>
        )}

        {/* Bottom padding so FAB doesn't overlap last content */}
        <View style={{ height: bottomBarHeight + 36 }} />
      </KeyboardAwareScrollView>

      {/* ── Floating Action Button (Categories view) ── */}
      {!activeStockFilter && !isKeyboardVisible && (
        <TouchableOpacity
          style={[styles.fab, { bottom: bottomBarHeight + 16 }]}
          activeOpacity={0.85}
          onPress={handleAddCategory}
        >
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={styles.fabText}>Add Category</Text>
        </TouchableOpacity>
      )}

      <BottomTabBar activeTab="Inventory" navigation={navigation} />

      <ProductManagementModals
        selectedProduct={selectedProduct}
        statusModalVisible={statusModalVisible}
        actionModalVisible={actionModalVisible}
        addToListPrompt={addToListPrompt}
        onCloseStatusModal={() => setStatusModalVisible(false)}
        onCloseActionModal={() => setActionModalVisible(false)}
        onSelectStatus={handleManagedStatusChange}
        onEditProduct={handleManagedEditProduct}
        onDeleteProduct={handleManagedDeleteProduct}
        onConfirmAddToList={handleManagedAddToListConfirm}
        onDismissAddToList={handleManagedAddToListDismiss}
      />
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },



  // ── Scroll ──
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
  },

  // ── Search ──
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    marginBottom: SPACING.md,
  },
  searchIcon: {
    marginRight: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    padding: 0, // Remove default Android padding
  },

  // ── Stat Cards ──
  statRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.gridCard,
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
  },
  statCardLow: {
    backgroundColor: '#FAE8E4', // Peach/blush background for low-stock card
  },
  statIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  statLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  statLabelLow: {
    color: COLORS.primary,
  },
  statValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  statValueLow: {
    color: COLORS.primary,
  },

  // ── Section Header ──
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  editButton: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },

  // ── Category Cards ──
  categoryList: {
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  categoryIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  categoryCount: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  categoryRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  lowBadge: {
    backgroundColor: '#FAE8E4',
    borderRadius: ROUNDS.full,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
  },
  lowBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
  },
  editIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E8F0FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FDE8E8',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Promo CTA Card ──
  promoCard: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    borderRadius: ROUNDS.md,
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  promoIconGroup: {
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  triangleWrapper: {
    marginBottom: 4,
  },
  triangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 14,
    borderRightWidth: 14,
    borderBottomWidth: 22,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: COLORS.border,
  },
  promoShapeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'center',
  },
  promoSquare: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 3,
  },
  promoCircle: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 10,
  },
  promoTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: SPACING.xs,
  },
  promoSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },

  // ── FAB ──
  fab: {
    position: 'absolute',
    bottom: 84, // Sits just above the tab bar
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
    fontSize: 13,
    fontWeight: 'bold',
    marginLeft: SPACING.xs,
  },
  categoriesBackLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: ROUNDS.full,
    backgroundColor: '#FAF5EE',
    borderWidth: 1,
    borderColor: '#E5D5C8',
  },
  categoriesBackLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  stockFilterWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  stockFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: ROUNDS.full,
    paddingHorizontal: 13,
    paddingVertical: 9,
    minHeight: 40,
  },
  stockFilterChipAllActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  stockFilterChipLowActive: {
    backgroundColor: '#B45309',
    borderColor: '#B45309',
  },
  stockFilterChipOutActive: {
    backgroundColor: '#C62828',
    borderColor: '#C62828',
  },
  stockFilterChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  stockFilterChipTextActive: {
    color: '#FFFFFF',
  },
  emptyFilteredCard: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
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
  emptyFilteredTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 4,
  },
  emptyFilteredMessage: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },

});
