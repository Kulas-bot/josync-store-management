import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { MaterialCommunityIcons, Feather } from '@expo/vector-icons';
import { COLORS, SPACING, ROUNDS } from '../theme';
import {
  PRODUCT_IN_SHOPPING_LIST_DELETE_ERROR,
  PRODUCT_IN_SHOPPING_LIST_STATUS_ERROR,
} from '../services';
import { ManagedProductItem } from './ProductCard';

export interface AddToListPromptState {
  visible: boolean;
  productId: string;
  productName: string;
}

interface ProductManagementModalsProps {
  selectedProduct: ManagedProductItem | null;
  statusModalVisible: boolean;
  actionModalVisible: boolean;
  addToListPrompt: AddToListPromptState;
  onCloseStatusModal: () => void;
  onCloseActionModal: () => void;
  onSelectStatus: (status: 'high' | 'low' | 'out') => void;
  onEditProduct: (product: ManagedProductItem) => void;
  onDeleteProduct: (product: ManagedProductItem) => void;
  onConfirmAddToList: () => void;
  onDismissAddToList: () => void;
}

/**
 * Shared set of product management modals (Update Stock Status, Manage Product,
 * and Add to Shopping List confirmation) reused identically across filtered
 * Inventory views and CategoryProductsScreen.
 */
export default function ProductManagementModals({
  selectedProduct,
  statusModalVisible,
  actionModalVisible,
  addToListPrompt,
  onCloseStatusModal,
  onCloseActionModal,
  onSelectStatus,
  onEditProduct,
  onDeleteProduct,
  onConfirmAddToList,
  onDismissAddToList,
}: ProductManagementModalsProps) {
  const isLocked = Boolean(selectedProduct?.isInActiveShoppingList);

  return (
    <>
      {/* 1. Update Stock Status Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={statusModalVisible}
        onRequestClose={onCloseStatusModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Update Stock Status</Text>
            <Text style={styles.modalSubTitle}>{selectedProduct?.name}</Text>

            {isLocked && (
              <View style={styles.protectedNoticeBox}>
                <View style={styles.protectedHeader}>
                  <MaterialCommunityIcons name="lock" size={15} color={COLORS.primary} />
                  <Text style={styles.protectedTitle}>In Shopping List</Text>
                </View>
                <Text style={styles.protectedMessage}>
                  {PRODUCT_IN_SHOPPING_LIST_STATUS_ERROR}
                </Text>
              </View>
            )}

            <View style={styles.statusOptionsContainer}>
              {/* In Stock */}
              <TouchableOpacity
                style={[
                  styles.statusOptionBtn,
                  isLocked
                    ? styles.statusOptionBtnLocked
                    : { backgroundColor: '#E2F7E6', borderColor: '#2D8A4E' },
                ]}
                disabled={isLocked}
                onPress={() => onSelectStatus('high')}
                activeOpacity={isLocked ? 1 : 0.8}
                accessibilityRole="button"
                accessibilityState={{ disabled: isLocked }}
              >
                <View style={styles.statusOptionInner}>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: isLocked ? '#8C827A' : '#15803D' },
                    ]}
                  />
                  <Text
                    style={[
                      styles.statusOptionText,
                      { color: isLocked ? '#8C827A' : '#2D8A4E' },
                    ]}
                  >
                    In Stock
                  </Text>
                  {isLocked && (
                    <MaterialCommunityIcons name="lock" size={14} color="#8C827A" />
                  )}
                </View>
              </TouchableOpacity>

              {/* Low Stock */}
              <TouchableOpacity
                style={[
                  styles.statusOptionBtn,
                  isLocked
                    ? styles.statusOptionBtnLocked
                    : { backgroundColor: '#FDF0DC', borderColor: '#C87619' },
                ]}
                disabled={isLocked}
                onPress={() => onSelectStatus('low')}
                activeOpacity={isLocked ? 1 : 0.8}
                accessibilityRole="button"
                accessibilityState={{ disabled: isLocked }}
              >
                <View style={styles.statusOptionInner}>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: isLocked ? '#8C827A' : '#F59E0B' },
                    ]}
                  />
                  <Text
                    style={[
                      styles.statusOptionText,
                      { color: isLocked ? '#8C827A' : '#B45309' },
                    ]}
                  >
                    Low Stock
                  </Text>
                  {isLocked && (
                    <MaterialCommunityIcons name="lock" size={14} color="#8C827A" />
                  )}
                </View>
              </TouchableOpacity>

              {/* Out of Stock */}
              <TouchableOpacity
                style={[
                  styles.statusOptionBtn,
                  isLocked
                    ? styles.statusOptionBtnLocked
                    : { backgroundColor: '#FCE4E4', borderColor: '#D32F2F' },
                ]}
                disabled={isLocked}
                onPress={() => onSelectStatus('out')}
                activeOpacity={isLocked ? 1 : 0.8}
                accessibilityRole="button"
                accessibilityState={{ disabled: isLocked }}
              >
                <View style={styles.statusOptionInner}>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: isLocked ? '#8C827A' : '#DC2626' },
                    ]}
                  />
                  <Text
                    style={[
                      styles.statusOptionText,
                      { color: isLocked ? '#8C827A' : '#C62828' },
                    ]}
                  >
                    Out of Stock
                  </Text>
                  {isLocked && (
                    <MaterialCommunityIcons name="lock" size={14} color="#8C827A" />
                  )}
                </View>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={onCloseStatusModal}
            >
              <Text style={styles.modalCancelBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 2. Manage Product Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={actionModalVisible}
        onRequestClose={onCloseActionModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Manage Product</Text>
            <Text style={styles.modalSubTitle}>{selectedProduct?.name}</Text>

            {isLocked && (
              <View style={styles.protectedNoticeBox}>
                <View style={styles.protectedHeader}>
                  <MaterialCommunityIcons name="lock" size={15} color={COLORS.primary} />
                  <Text style={styles.protectedTitle}>In Shopping List</Text>
                </View>
                <Text style={styles.protectedMessage}>
                  {PRODUCT_IN_SHOPPING_LIST_DELETE_ERROR}
                </Text>
              </View>
            )}

            <View style={styles.statusOptionsContainer}>
              <TouchableOpacity
                style={[
                  styles.statusOptionBtn,
                  { backgroundColor: '#FAF5EE', borderColor: '#E5D5C8' },
                ]}
                onPress={() => {
                  const target = selectedProduct;
                  onCloseActionModal();
                  if (target) onEditProduct(target);
                }}
              >
                <Feather
                  name="edit-2"
                  size={16}
                  color={COLORS.primary}
                  style={{ marginRight: 8 }}
                />
                <Text style={[styles.statusOptionText, { color: COLORS.primary }]}>
                  Edit Product
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.statusOptionBtn,
                  isLocked
                    ? styles.statusOptionBtnLocked
                    : { backgroundColor: '#FCE4E4', borderColor: '#D32F2F' },
                ]}
                disabled={isLocked}
                activeOpacity={isLocked ? 1 : 0.8}
                onPress={() => {
                  const target = selectedProduct;
                  onCloseActionModal();
                  if (target) onDeleteProduct(target);
                }}
                accessibilityRole="button"
                accessibilityState={{ disabled: isLocked }}
              >
                <MaterialCommunityIcons
                  name={isLocked ? 'lock' : 'trash-can-outline'}
                  size={16}
                  color={isLocked ? '#8C827A' : '#D32F2F'}
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={[
                    styles.statusOptionText,
                    { color: isLocked ? '#8C827A' : '#D32F2F' },
                  ]}
                >
                  Delete
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={onCloseActionModal}
            >
              <Text style={styles.modalCancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 3. Add to Shopping List? Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={addToListPrompt.visible}
        onRequestClose={onDismissAddToList}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmModalContent}>
            <Text style={styles.confirmModalTitle}>Add to Shopping List?</Text>
            <Text style={styles.confirmModalMessage}>
              Would you like to add "{addToListPrompt.productName}" to your Shopping List?
            </Text>
            <View style={styles.confirmModalActions}>
              <TouchableOpacity
                style={styles.confirmBtnCancel}
                activeOpacity={0.8}
                onPress={onDismissAddToList}
              >
                <Text style={styles.confirmBtnCancelText}>Not Now</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtnAdd}
                activeOpacity={0.8}
                onPress={onConfirmAddToList}
              >
                <Text style={styles.confirmBtnAddText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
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
    maxWidth: 330,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  modalSubTitle: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginBottom: SPACING.md,
    textAlign: 'center',
  },
  protectedNoticeBox: {
    backgroundColor: '#FCEAE3',
    padding: SPACING.sm,
    borderRadius: ROUNDS.sm,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: '#F0D5C9',
  },
  protectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginBottom: 4,
  },
  protectedTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  protectedMessage: {
    fontSize: 12,
    color: COLORS.text,
    lineHeight: 17,
    textAlign: 'center',
  },
  statusOptionsContainer: {
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  statusOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
  },
  statusOptionBtnLocked: {
    backgroundColor: '#EFECE9',
    borderColor: '#D1CAC2',
    opacity: 0.7,
  },
  statusOptionInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusOptionText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  modalCancelBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: SPACING.xs,
  },
  modalCancelBtnText: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: 'bold',
  },
  confirmModalContent: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: SPACING.lg,
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  confirmModalTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 10,
  },
  confirmModalMessage: {
    fontSize: 15,
    color: COLORS.textMuted,
    lineHeight: 22,
    marginBottom: SPACING.lg,
  },
  confirmModalActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  confirmBtnCancel: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: ROUNDS.full,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnCancelText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  confirmBtnAdd: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: ROUNDS.full,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnAddText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
});
