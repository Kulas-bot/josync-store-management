import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  Platform,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  MaterialCommunityIcons,
  Ionicons,
  Feather,
} from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import HeaderBar from '../../components/HeaderBar';
import BottomTabBar from '../../components/BottomTabBar';
import CategoryIcon from '../../components/CategoryIcon';
import KeyboardAwareScrollView from '../../components/KeyboardAwareScrollView';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { categoryService } from '../../services';
import {
  CATEGORY_ICON_OPTIONS,
  CategoryIconId,
  DEFAULT_CATEGORY_ICON,
  resolveCategoryIcon,
} from '../../constants/categoryIcons';

type Props = NativeStackScreenProps<RootStackParamList, 'AddCategory'>;

const ICON_COLUMNS = 3;
const ICON_ROWS = [
  CATEGORY_ICON_OPTIONS.slice(0, 3),
  CATEGORY_ICON_OPTIONS.slice(3, 6),
  CATEGORY_ICON_OPTIONS.slice(6, 7),
];

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function AddCategoryScreen({ route, navigation }: Props) {
  const [categoryName, setCategoryName] = useState('');
  const [selectedIconId, setSelectedIconId] = useState<CategoryIconId>(DEFAULT_CATEGORY_ICON.id);
  const hasUserSelectedIconRef = useRef(false);
  const editCategoryId = route.params?.editCategoryId;

  const selectedIcon = useMemo(
    () =>
      CATEGORY_ICON_OPTIONS.find((option) => option.id === selectedIconId) ??
      DEFAULT_CATEGORY_ICON,
    [selectedIconId]
  );

  useEffect(() => {
    hasUserSelectedIconRef.current = false;

    if (!editCategoryId) {
      return;
    }

    let isMounted = true;

    const loadCategory = async () => {
      try {
        const category = await categoryService.getCategoryById(editCategoryId);
        if (isMounted && category) {
          setCategoryName(category.name);
          if (!hasUserSelectedIconRef.current) {
            const savedIcon = resolveCategoryIcon(category.icon, category.name);
            setSelectedIconId(savedIcon.id);
          }
        }
      } catch (error) {
        console.error('Failed to load category:', error);
      }
    };

    loadCategory();

    return () => {
      isMounted = false;
    };
  }, [editCategoryId]);

  const handleSelectIcon = (iconId: CategoryIconId) => {
    hasUserSelectedIconRef.current = true;
    setSelectedIconId(iconId);
  };

  const handleSave = async () => {
    try {
      if (editCategoryId) {
        await categoryService.updateCategory(editCategoryId, categoryName, selectedIconId);
      } else {
        await categoryService.createCategory(categoryName, selectedIconId);
      }
      navigation.goBack();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not save category.');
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
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        {/* 2. Category Name Input Section */}
        <View style={styles.section}>
          <Text style={styles.fieldLabel}>Category Name</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Cold Drinks, Chips..."
            placeholderTextColor={COLORS.textMuted}
            value={categoryName}
            onChangeText={setCategoryName}
            maxLength={30}
          />
        </View>

        {/* 3. Category Icon Selection Card */}
        <View style={styles.iconSelectionCard}>
          <View style={styles.selectionHeader}>
            <Text style={styles.selectionTitle}>Category Icon</Text>
            <Text style={styles.activeIconLabel}>{selectedIcon.label}</Text>
          </View>

          {/* Compact Selected Icon Preview */}
          <View style={styles.previewIconWrapper}>
            <View style={styles.previewIconCircle}>
              <CategoryIcon
                iconId={selectedIcon.id}
                size={28}
                color={COLORS.primary}
              />
            </View>
          </View>

          {/* 3-Column Compact Icon Selector Grid (7 options) */}
          <View style={styles.iconGrid}>
            {ICON_ROWS.map((row, rowIndex) => {
              const emptySlots = ICON_COLUMNS - row.length;
              return (
                <View key={`icon-row-${rowIndex}`} style={styles.iconGridRow}>
                  {row.map((option) => {
                    const isSelected = option.id === selectedIconId;
                    return (
                      <TouchableOpacity
                        key={option.id}
                        style={[
                          styles.gridTile,
                          isSelected ? styles.gridTileSelected : styles.gridTileUnselected,
                        ]}
                        onPress={() => handleSelectIcon(option.id)}
                        activeOpacity={0.8}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: isSelected }}
                        accessibilityLabel={option.label}
                      >
                        <View style={styles.iconGlyphBox}>
                          <CategoryIcon
                            iconId={option.id}
                            size={24}
                            color={isSelected ? COLORS.primary : COLORS.textMuted}
                          />
                        </View>
                        <Text
                          style={[
                            styles.gridTileLabel,
                            isSelected && styles.gridTileLabelSelected,
                          ]}
                          numberOfLines={2}
                        >
                          {option.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  {emptySlots > 0 &&
                    Array.from({ length: emptySlots }).map((_, spacerIdx) => (
                      <View
                        key={`spacer-${rowIndex}-${spacerIdx}`}
                        style={styles.gridSpacer}
                        pointerEvents="none"
                      />
                    ))}
                </View>
              );
            })}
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
              name="check"
              size={18}
              color="#FFFFFF"
              style={styles.saveIcon}
            />
            <Text style={styles.saveButtonText}>Save Category</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            activeOpacity={0.85}
            onPress={handleCancel}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAwareScrollView>

      {/* 6. Bottom Navigation Bar */}
      <BottomTabBar activeTab="Inventory" navigation={navigation} />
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
    paddingBottom: SPACING.xl,
  },

  // ── Input Section ──
  section: {
    marginBottom: SPACING.lg,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  textInput: {
    backgroundColor: COLORS.surface,
    borderColor: '#D1CAC2',
    borderWidth: 1.5,
    borderRadius: ROUNDS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 14 : 10,
    fontSize: 14,
    color: COLORS.text,
  },

  // ── Icon Selection Card ──
  iconSelectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  selectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  selectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  activeIconLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  previewIconWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
  previewIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FCEAE3',
    borderWidth: 1,
    borderColor: '#F0D5C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGrid: {
    gap: SPACING.sm,
  },
  iconGridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.sm,
  },
  gridTile: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    height: 80,
    borderRadius: ROUNDS.md,
    borderWidth: 1.5,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridSpacer: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    height: 80,
    borderWidth: 1.5,
    borderColor: 'transparent',
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  gridTileSelected: {
    backgroundColor: '#FCEAE3',
    borderColor: COLORS.primary,
  },
  gridTileUnselected: {
    backgroundColor: '#F7F4F0',
    borderColor: COLORS.border,
  },
  iconGlyphBox: {
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  gridTileLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  gridTileLabelSelected: {
    color: COLORS.primary,
    fontWeight: '700',
  },

  // ── Action Buttons ──
  actionsContainer: {
    marginTop: SPACING.md,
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
});
