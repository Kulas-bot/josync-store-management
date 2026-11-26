import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import HeaderBar from '../../components/HeaderBar';
import { COLORS, SPACING, ROUNDS } from '../../theme';
import { RootStackParamList } from '../../navigation/AppNavigator';
import {
  backupFileHelper,
  LastBackupMetadata,
  RecoveryBackupInfo,
} from '../../services/backupFileHelper';
import { JoSyncBackupPayload } from '../../services/backupService';
import { refreshIntegrityReport } from '../../database';
import { DatabaseIntegrityReport } from '../../database/integrity';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

export default function SettingsScreen({ navigation }: Props) {
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [lastBackup, setLastBackup] = useState<LastBackupMetadata | null>(null);
  const [recoveryInfo, setRecoveryInfo] = useState<RecoveryBackupInfo>({ exists: false });
  const [healthReport, setHealthReport] = useState<DatabaseIntegrityReport | null>(null);

  // Restore confirmation modal state
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    payload: JoSyncBackupPayload;
  } | null>(null);
  const [showRecoveryConfirmModal, setShowRecoveryConfirmModal] = useState(false);

  const loadSettingsState = async () => {
    try {
      setLoading(true);
      const [meta, recovery, report] = await Promise.all([
        backupFileHelper.getLastBackupMetadata(),
        backupFileHelper.getRecoveryBackupInfo(),
        refreshIntegrityReport(),
      ]);
      setLastBackup(meta);
      setRecoveryInfo(recovery);
      setHealthReport(report);
    } catch (err) {
      console.error('[Settings] Failed to load backup/health state:', err);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadSettingsState();
    }, [])
  );

  const handleCreateBackup = async () => {
    try {
      setExporting(true);
      const result = await backupFileHelper.exportBackupToExternalFolder();
      if (result.cancelled) {
        return;
      }

      await loadSettingsState();
      Alert.alert(
        'Backup Saved',
        `Your store data has been backed up to:\n${result.fileName}\n\nDate: ${result.createdAtPH}`
      );
    } catch (err: any) {
      Alert.alert(
        'Backup Failed',
        err?.message || 'Could not create backup file. Please try again.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleSelectBackupToRestore = async () => {
    try {
      const result = await backupFileHelper.pickAndValidateBackupFile();
      if (result.cancelled || !result.payload) {
        return;
      }
      setPendingRestore({
        fileName: result.fileName || 'Backup File',
        payload: result.payload,
      });
    } catch (err: any) {
      Alert.alert(
        'Invalid Backup File',
        err?.message || 'The selected file could not be used to restore data.'
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    const target = pendingRestore;
    try {
      setRestoring(true);
      await backupFileHelper.restoreValidatedBackup(target.payload);
      setPendingRestore(null);
      await loadSettingsState();
      Alert.alert(
        'Restore Complete',
        `Your store data from ${target.payload.createdAtPH} has been restored successfully.`
      );
    } catch (err: any) {
      Alert.alert(
        'Restore Failed',
        err?.message ||
          'Could not restore the backup. Your existing data was kept safe.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmRecoveryRestore = async () => {
    try {
      setRestoring(true);
      await backupFileHelper.restoreFromRecoveryBackup();
      setShowRecoveryConfirmModal(false);
      await loadSettingsState();
      Alert.alert(
        'Previous Data Restored',
        'Your store data has been reverted to the automatic recovery backup.'
      );
    } catch (err: any) {
      Alert.alert(
        'Recovery Failed',
        err?.message || 'Could not restore the recovery backup.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const isBusy = exporting || restoring;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" backgroundColor={COLORS.background} />

      <HeaderBar onBack={() => navigation.goBack()} showProfile={false} />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.subheader}>
          <Text style={styles.subheaderTitle}>Store Settings</Text>
          <Text style={styles.subheaderSubtitle}>
            Back up and restore all JoSync store records offline.
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 32 }} />
        ) : (
          <>
            {/* 1. Export Backup Card */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.iconCircle}>
                  <Feather name="download" size={20} color={COLORS.primary} />
                </View>
                <View style={styles.cardHeaderText}>
                  <Text style={styles.cardTitle}>Back Up Store Data</Text>
                  <Text style={styles.cardSubtitle}>
                    Save all your store records (inventory, shopping lists, borrowers, and payments) to a folder on your device.
                  </Text>
                </View>
              </View>

              <View style={styles.metaBox}>
                <Feather name="clock" size={14} color={COLORS.textMuted} />
                <Text style={styles.metaText}>
                  {lastBackup
                    ? `Last backup: ${lastBackup.createdAtPH}`
                    : 'No backup exported yet.'}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, isBusy && styles.btnDisabled]}
                activeOpacity={0.85}
                onPress={handleCreateBackup}
                disabled={isBusy}
                accessibilityRole="button"
                accessibilityLabel="Create and export backup"
              >
                {exporting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Feather name="folder-plus" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Create & Export Backup</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* 2. Restore Backup Card */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.iconCircle}>
                  <Feather name="upload" size={20} color={COLORS.primary} />
                </View>
                <View style={styles.cardHeaderText}>
                  <Text style={styles.cardTitle}>Restore From Backup</Text>
                  <Text style={styles.cardSubtitle}>
                    Choose a previously exported JoSync backup file. A safety copy of your current data is saved automatically before restoring.
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.outlineBtn, isBusy && styles.btnDisabled]}
                activeOpacity={0.85}
                onPress={handleSelectBackupToRestore}
                disabled={isBusy}
                accessibilityRole="button"
                accessibilityLabel="Select backup file to restore"
              >
                <Feather name="file-text" size={18} color={COLORS.primary} />
                <Text style={styles.outlineBtnText}>Select Backup File</Text>
              </TouchableOpacity>
            </View>

            {/* 3. Automatic Safety Recovery Backup Card (shown when available) */}
            {recoveryInfo.exists && (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={[styles.iconCircle, { backgroundColor: '#FEF3C7' }]}>
                    <Feather name="rotate-ccw" size={20} color="#B45309" />
                  </View>
                  <View style={styles.cardHeaderText}>
                    <Text style={styles.cardTitle}>Automatic Recovery Copy</Text>
                    <Text style={styles.cardSubtitle}>
                      Saved automatically before your last restore on {recoveryInfo.createdAtPH}.
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.secondaryBtn, isBusy && styles.btnDisabled]}
                  activeOpacity={0.85}
                  onPress={() => setShowRecoveryConfirmModal(true)}
                  disabled={isBusy}
                >
                  <Feather name="refresh-ccw" size={16} color={COLORS.text} />
                  <Text style={styles.secondaryBtnText}>Restore Previous Data</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* 4. Database Health Summary Card */}
            {healthReport && (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={[styles.iconCircle, { backgroundColor: '#E2F7E6' }]}>
                    <MaterialCommunityIcons
                      name="shield-check-outline"
                      size={22}
                      color={COLORS.success}
                    />
                  </View>
                  <View style={styles.cardHeaderText}>
                    <Text style={styles.cardTitle}>Data Integrity Status</Text>
                    <Text style={styles.cardSubtitle}>
                      Offline SQLite database checks
                    </Text>
                  </View>
                </View>

                <View style={styles.healthRow}>
                  <Text style={styles.healthLabel}>Database Check</Text>
                  <Text
                    style={[
                      styles.healthValue,
                      { color: healthReport.integrityOk ? COLORS.success : COLORS.danger },
                    ]}
                  >
                    {healthReport.integrityOk ? 'Healthy' : 'Attention Needed'}
                  </Text>
                </View>

                <View style={styles.healthRow}>
                  <Text style={styles.healthLabel}>Foreign Key Protection</Text>
                  <Text
                    style={[
                      styles.healthValue,
                      {
                        color: healthReport.foreignKeysEnabled
                          ? COLORS.success
                          : '#B45309',
                      },
                    ]}
                  >
                    {healthReport.foreignKeysEnabled ? 'Active' : 'Inactive'}
                  </Text>
                </View>

                {healthReport.foreignKeyViolations.length > 0 && (
                  <View style={styles.warningBox}>
                    <MaterialCommunityIcons
                      name="alert-outline"
                      size={18}
                      color="#B45309"
                    />
                    <Text style={styles.warningText}>
                      Found {healthReport.foreignKeyViolations.length} legacy reference issue(s). Existing records were preserved without modification.
                    </Text>
                  </View>
                )}

                {healthReport.legacyDecimalRecordsCount > 0 && (
                  <View style={styles.infoNoteBox}>
                    <Feather name="info" size={14} color={COLORS.textMuted} />
                    <Text style={styles.infoNoteText}>
                      {healthReport.legacyDecimalRecordsCount} earlier decimal-valued ledger record(s) are preserved safely.
                    </Text>
                  </View>
                )}
              </View>
            )}
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Restore Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={Boolean(pendingRestore)}
        onRequestClose={restoring ? undefined : () => setPendingRestore(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Restore Backup Data?</Text>
            <Text style={styles.modalSubtitle}>
              This will replace your current JoSync data with the selected backup. A safety copy of your current data will be saved first.
            </Text>

            {pendingRestore && (
              <View style={styles.previewBox}>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>File</Text>
                  <Text style={styles.previewValue} numberOfLines={1}>
                    {pendingRestore.fileName}
                  </Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Backup Date</Text>
                  <Text style={styles.previewValue}>
                    {pendingRestore.payload.createdAtPH}
                  </Text>
                </View>
                <View style={styles.previewDivider} />
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Borrowers</Text>
                  <Text style={styles.previewValue}>
                    {pendingRestore.payload.counts.borrowers}
                  </Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Borrowed Records</Text>
                  <Text style={styles.previewValue}>
                    {pendingRestore.payload.counts.borrowed_items}
                  </Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Payments</Text>
                  <Text style={styles.previewValue}>
                    {pendingRestore.payload.counts.payments}
                  </Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Products / Categories</Text>
                  <Text style={styles.previewValue}>
                    {pendingRestore.payload.counts.products} /{' '}
                    {pendingRestore.payload.counts.categories}
                  </Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Shopping Lists</Text>
                  <Text style={styles.previewValue}>
                    {pendingRestore.payload.counts.shopping_lists}
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleConfirmRestore}
                disabled={restoring}
                activeOpacity={0.85}
              >
                {restoring ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Restore Data</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                onPress={() => setPendingRestore(null)}
                disabled={restoring}
                activeOpacity={0.85}
              >
                <Text style={styles.cancelModalBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Recovery Backup Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showRecoveryConfirmModal}
        onRequestClose={restoring ? undefined : () => setShowRecoveryConfirmModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Restore Previous Data?</Text>
            <Text style={styles.modalSubtitle}>
              This will revert your store data to the automatic safety copy saved on{' '}
              {recoveryInfo.createdAtPH}.
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleConfirmRecoveryRestore}
                disabled={restoring}
                activeOpacity={0.85}
              >
                {restoring ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Restore Previous Data</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                onPress={() => setShowRecoveryConfirmModal(false)}
                disabled={restoring}
                activeOpacity={0.85}
              >
                <Text style={styles.cancelModalBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    marginBottom: SPACING.lg,
  },
  subheaderTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  subheaderSubtitle: {
    fontSize: 14,
    color: COLORS.textMuted,
    lineHeight: 20,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.activeTabBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 19,
  },
  metaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.background,
    borderRadius: ROUNDS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    marginBottom: SPACING.md,
  },
  metaText: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '500',
    flex: 1,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: ROUNDS.full,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.lg,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  outlineBtn: {
    minHeight: 50,
    borderRadius: ROUNDS.full,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.lg,
  },
  outlineBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primary,
  },
  secondaryBtn: {
    minHeight: 46,
    borderRadius: ROUNDS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.lg,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  healthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3EFEA',
  },
  healthLabel: {
    fontSize: 14,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  healthValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: ROUNDS.sm,
    padding: SPACING.sm,
    marginTop: SPACING.sm,
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
    lineHeight: 18,
  },
  infoNoteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.background,
    borderRadius: ROUNDS.sm,
    padding: SPACING.sm,
    marginTop: SPACING.sm,
  },
  infoNoteText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 17,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    padding: SPACING.lg,
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: SPACING.md,
  },
  previewBox: {
    backgroundColor: COLORS.background,
    borderRadius: ROUNDS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 6,
    marginBottom: SPACING.md,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  previewLabel: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  previewValue: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  previewDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 4,
  },
  modalActions: {
    gap: SPACING.sm,
  },
  cancelModalBtn: {
    minHeight: 46,
    borderRadius: ROUNDS.full,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelModalBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
});
