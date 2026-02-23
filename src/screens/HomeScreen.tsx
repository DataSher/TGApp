import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, Alert, Modal, ActivityIndicator,
  Image, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';

import APP_CONFIG from '../config/appConfig';
import { COLORS } from '../config/theme';
import { extractGenericDCSData, DCSReport } from '../services/claudeService';
import { generateExcel } from '../services/excelService';
import { sendReportEmail } from '../services/emailService';
import { logToGoogleSheets } from '../services/sheetsService';

// ─── Types ───────────────────────────────────────────────────────
type Stage =
  | 'select'          // User picks station + unit
  | 'capture'         // Ready to take/upload photo
  | 'processing'      // Extracting + sending
  | 'done'            // Success
  | 'error';          // Something went wrong

const PROCESSING_STEPS = [
  'Analysing DCS screen...',
  'Reading parameter values...',
  'Identifying sections...',
  'Checking alarm conditions...',
  'Building Excel report...',
  'Sending to analyst...',
];

// ─── Component ───────────────────────────────────────────────────
export default function HomeScreen() {
  const [stage, setStage] = useState<Stage>('select');
  const [selectedStation, setSelectedStation] = useState<typeof APP_CONFIG.STATIONS[0] | null>(null);
  const [selectedUnit, setSelectedUnit] = useState<string | null>(null);
  const [stepMessage, setStepMessage] = useState(PROCESSING_STEPS[0]);
  const [stepIdx, setStepIdx] = useState(0);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [lastReport, setLastReport] = useState<DCSReport | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  // ── Step message cycler ────────────────────────────────────────
  const startStepCycle = () => {
    let i = 0;
    setStepMessage(PROCESSING_STEPS[0]);
    const interval = setInterval(() => {
      i = (i + 1) % PROCESSING_STEPS.length;
      setStepMessage(PROCESSING_STEPS[i]);
      setStepIdx(i);
    }, 2000);
    return interval;
  };

  // ── Image capture ──────────────────────────────────────────────
  const handleCapture = async (fromCamera: boolean) => {
    let result: ImagePicker.ImagePickerResult;

    if (fromCamera) {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Please allow camera access to capture DCS screens.');
        return;
      }
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.95,
        allowsEditing: false,
      });
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Please allow photo library access.');
        return;
      }
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.95,
        allowsEditing: false,
      });
    }

    if (!result.canceled && result.assets[0]) {
      await processImage(result.assets[0].uri);
    }
  };

  // ── Full pipeline: extract → excel → email → sheets ───────────
  const processImage = async (imageUri: string) => {
    if (!selectedStation || !selectedUnit) return;

    setCapturedImage(imageUri);
    setStage('processing');
    const interval = startStepCycle();

    try {
      // 1. Extract data with Claude
      const report = await extractGenericDCSData(
        imageUri,
        selectedStation.name,
        selectedUnit,
      );
      setLastReport(report);

      // 2. Generate Excel
      const excelUri = await generateExcel(report);

      // 3. Send email (opens device mail app pre-filled)
      await sendReportEmail(excelUri, report);

      // 4. Log to Google Sheets (silently, non-blocking)
      logToGoogleSheets(report).catch(() => {
        // Sheets logging failure is non-critical — don't alert user
      });

      clearInterval(interval);
      setStage('done');

    } catch (err: any) {
      clearInterval(interval);
      const msg =
        err?.response?.status === 401
          ? 'API key is invalid. Please contact your administrator.'
          : err?.response?.status === 429
          ? 'Service is busy. Please wait a moment and try again.'
          : err?.message?.includes('email') || err?.message?.includes('mail')
          ? 'No email app found. Please install Gmail and try again.'
          : err?.message?.includes('JSON') || err?.message?.includes('parse')
          ? 'Could not read the DCS screen clearly. Please try again with a sharper photo.'
          : `Something went wrong: ${err.message}`;

      setErrorMessage(msg);
      setStage('error');
    }
  };

  // ── Reset ──────────────────────────────────────────────────────
  const resetToCapture = () => {
    setCapturedImage(null);
    setLastReport(null);
    setErrorMessage('');
    setStage('capture');
  };

  const resetToStart = () => {
    setCapturedImage(null);
    setLastReport(null);
    setErrorMessage('');
    setSelectedStation(null);
    setSelectedUnit(null);
    setStage('select');
  };

  // ════════════════════════════════════════════════════════════════
  //  RENDER: Stage — Select Station / Unit
  // ════════════════════════════════════════════════════════════════
  if (stage === 'select') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.appHeader}>
          <Text style={styles.appName}>{APP_CONFIG.APP_NAME}</Text>
          <Text style={styles.appCompany}>{APP_CONFIG.COMPANY_NAME}</Text>
        </View>

        <ScrollView contentContainerStyle={styles.selectContent}>
          <Text style={styles.selectPrompt}>Select your station and unit</Text>

          {/* Station Selection */}
          <Text style={styles.fieldLabel}>POWER STATION</Text>
          <View style={styles.optionGrid}>
            {APP_CONFIG.STATIONS.map(station => (
              <TouchableOpacity
                key={station.id}
                style={[
                  styles.optionCard,
                  selectedStation?.id === station.id && styles.optionCardSelected,
                ]}
                onPress={() => {
                  setSelectedStation(station);
                  setSelectedUnit(null);
                }}
              >
                <Text style={[
                  styles.optionText,
                  selectedStation?.id === station.id && styles.optionTextSelected,
                ]}>
                  {station.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Unit Selection */}
          {selectedStation && (
            <>
              <Text style={[styles.fieldLabel, { marginTop: 28 }]}>UNIT</Text>
              <View style={styles.unitGrid}>
                {selectedStation.units.map(unit => (
                  <TouchableOpacity
                    key={unit}
                    style={[
                      styles.unitCard,
                      selectedUnit === unit && styles.unitCardSelected,
                    ]}
                    onPress={() => setSelectedUnit(unit)}
                  >
                    <Text style={[
                      styles.unitText,
                      selectedUnit === unit && styles.unitTextSelected,
                    ]}>
                      {unit}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {/* Proceed Button */}
          {selectedStation && selectedUnit && (
            <TouchableOpacity
              style={styles.proceedBtn}
              onPress={() => setStage('capture')}
            >
              <Text style={styles.proceedBtnText}>Continue →</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ════════════════════════════════════════════════════════════════
  //  RENDER: Stage — Capture Photo
  // ════════════════════════════════════════════════════════════════
  if (stage === 'capture') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.appHeader}>
          <Text style={styles.appName}>{APP_CONFIG.APP_NAME}</Text>
          <TouchableOpacity onPress={() => setStage('select')}>
            <Text style={styles.backLink}>← Change</Text>
          </TouchableOpacity>
        </View>

        {/* Station/Unit Banner */}
        <View style={styles.contextBanner}>
          <Text style={styles.contextStation}>{selectedStation?.name}</Text>
          <Text style={styles.contextUnit}>{selectedUnit}</Text>
        </View>

        <View style={styles.captureContent}>
          <Text style={styles.captureInstruction}>
            Point your camera at the DCS screen and take a clear photo.
          </Text>
          <Text style={styles.captureHint}>
            Make sure the entire screen is visible and the text is readable.
          </Text>

          {/* Camera Button */}
          <TouchableOpacity
            style={styles.cameraBtn}
            onPress={() => handleCapture(true)}
          >
            <Text style={styles.cameraBtnIcon}>📷</Text>
            <Text style={styles.cameraBtnText}>Take Photo</Text>
          </TouchableOpacity>

          {/* Gallery option */}
          <TouchableOpacity
            style={styles.galleryBtn}
            onPress={() => handleCapture(false)}
          >
            <Text style={styles.galleryBtnText}>Upload from Gallery</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ════════════════════════════════════════════════════════════════
  //  RENDER: Stage — Processing
  // ════════════════════════════════════════════════════════════════
  if (stage === 'processing') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.processingContainer}>
          {capturedImage && (
            <Image
              source={{ uri: capturedImage }}
              style={styles.processingImage}
              resizeMode="cover"
            />
          )}
          <View style={styles.processingOverlay}>
            <ActivityIndicator size="large" color={COLORS.accent} />
            <Text style={styles.processingTitle}>Processing...</Text>
            <Text style={styles.processingStep}>{stepMessage}</Text>
            <View style={styles.stepDots}>
              {PROCESSING_STEPS.map((_, i) => (
                <View
                  key={i}
                  style={[styles.dot, i === stepIdx && styles.dotActive]}
                />
              ))}
            </View>
            <Text style={styles.processingNote}>
              {selectedStation?.name} — {selectedUnit}
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ════════════════════════════════════════════════════════════════
  //  RENDER: Stage — Done
  // ════════════════════════════════════════════════════════════════
  if (stage === 'done') {
    const alarmCount = lastReport?.parameters.filter(
      p => p.status === 'alarm' || p.status === 'trip'
    ).length ?? 0;

    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.doneContainer}>
          <Text style={styles.doneIcon}>✅</Text>
          <Text style={styles.doneTitle}>Report Sent!</Text>
          <Text style={styles.doneSubtitle}>
            {lastReport?.screen_type ?? 'DCS data'} from{'\n'}
            {selectedStation?.name} — {selectedUnit}
          </Text>

          <View style={styles.doneSummaryCard}>
            <View style={styles.doneSummaryRow}>
              <Text style={styles.doneSummaryLabel}>Parameters captured</Text>
              <Text style={styles.doneSummaryValue}>{lastReport?.parameters.length ?? 0}</Text>
            </View>
            <View style={styles.doneSummaryRow}>
              <Text style={styles.doneSummaryLabel}>Alarm/Trip conditions</Text>
              <Text style={[
                styles.doneSummaryValue,
                alarmCount > 0 && { color: COLORS.warning },
              ]}>
                {alarmCount}
              </Text>
            </View>
            <View style={styles.doneSummaryRow}>
              <Text style={styles.doneSummaryLabel}>Sent to</Text>
              <Text style={styles.doneSummaryValue}>{APP_CONFIG.ANALYST_EMAIL}</Text>
            </View>
          </View>

          {/* Another photo of same unit */}
          <TouchableOpacity style={styles.anotherBtn} onPress={resetToCapture}>
            <Text style={styles.anotherBtnText}>📷  Take Another Photo</Text>
          </TouchableOpacity>

          {/* Change station/unit */}
          <TouchableOpacity style={styles.changeUnitBtn} onPress={resetToStart}>
            <Text style={styles.changeUnitText}>Change Station / Unit</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ════════════════════════════════════════════════════════════════
  //  RENDER: Stage — Error
  // ════════════════════════════════════════════════════════════════
  if (stage === 'error') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.doneContainer}>
          <Text style={styles.doneIcon}>❌</Text>
          <Text style={[styles.doneTitle, { color: COLORS.danger }]}>Something went wrong</Text>
          <Text style={styles.errorMessage}>{errorMessage}</Text>

          <TouchableOpacity style={styles.anotherBtn} onPress={resetToCapture}>
            <Text style={styles.anotherBtnText}>Try Again</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.changeUnitBtn} onPress={resetToStart}>
            <Text style={styles.changeUnitText}>Go Back to Start</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return null;
}

// ─── Styles ──────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  // ── Header ──
  appHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  appName: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: 0.5,
  },
  appCompany: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  backLink: {
    color: COLORS.accentBlue,
    fontSize: 14,
    fontWeight: '600',
  },

  // ── Select Stage ──
  selectContent: {
    padding: 20,
    paddingBottom: 60,
  },
  selectPrompt: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 24,
    marginTop: 8,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecond,
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  optionGrid: {
    gap: 10,
  },
  optionCard: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 18,
    backgroundColor: COLORS.card,
  },
  optionCardSelected: {
    borderColor: COLORS.accent,
    backgroundColor: 'rgba(35, 134, 54, 0.12)',
  },
  optionText: {
    fontSize: 15,
    color: COLORS.textSecond,
    fontWeight: '500',
  },
  optionTextSelected: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  unitGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  unitCard: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 22,
    backgroundColor: COLORS.card,
    minWidth: 90,
    alignItems: 'center',
  },
  unitCardSelected: {
    borderColor: COLORS.accent,
    backgroundColor: 'rgba(35, 134, 54, 0.12)',
  },
  unitText: {
    fontSize: 15,
    color: COLORS.textSecond,
    fontWeight: '500',
  },
  unitTextSelected: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  proceedBtn: {
    marginTop: 36,
    backgroundColor: COLORS.accent,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
  },
  proceedBtnText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.5,
  },

  // ── Capture Stage ──
  contextBanner: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  contextStation: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  contextUnit: {
    color: COLORS.accent,
    fontSize: 14,
    fontWeight: '700',
    backgroundColor: 'rgba(35,134,54,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  captureContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  captureInstruction: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    lineHeight: 28,
    marginBottom: 12,
  },
  captureHint: {
    fontSize: 14,
    color: COLORS.textSecond,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 50,
  },
  cameraBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 100,
    width: 180,
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
    shadowColor: COLORS.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
  cameraBtnIcon: {
    fontSize: 52,
    marginBottom: 8,
  },
  cameraBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  galleryBtn: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 30,
  },
  galleryBtnText: {
    color: COLORS.textSecond,
    fontSize: 14,
    fontWeight: '600',
  },

  // ── Processing Stage ──
  processingContainer: {
    flex: 1,
    position: 'relative',
  },
  processingImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
    opacity: 0.3,
  },
  processingOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  processingTitle: {
    color: COLORS.text,
    fontSize: 24,
    fontWeight: '800',
    marginTop: 20,
    marginBottom: 10,
  },
  processingStep: {
    color: COLORS.textSecond,
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 20,
  },
  stepDots: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 30,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.border,
  },
  dotActive: {
    backgroundColor: COLORS.accent,
    width: 18,
  },
  processingNote: {
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },

  // ── Done Stage ──
  doneContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
  },
  doneIcon: {
    fontSize: 70,
    marginBottom: 16,
  },
  doneTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.success,
    marginBottom: 8,
  },
  doneSubtitle: {
    fontSize: 15,
    color: COLORS.textSecond,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 28,
  },
  doneSummaryCard: {
    width: '100%',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 32,
  },
  doneSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  doneSummaryLabel: {
    color: COLORS.textSecond,
    fontSize: 14,
  },
  doneSummaryValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    maxWidth: '55%',
    textAlign: 'right',
  },
  anotherBtn: {
    width: '100%',
    backgroundColor: COLORS.accent,
    borderRadius: 14,
    paddingVertical: 17,
    alignItems: 'center',
    marginBottom: 12,
  },
  anotherBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  changeUnitBtn: {
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  changeUnitText: {
    color: COLORS.accentBlue,
    fontSize: 14,
    fontWeight: '600',
  },

  // ── Error Stage ──
  errorMessage: {
    color: COLORS.textSecond,
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
    marginTop: 8,
    paddingHorizontal: 10,
  },
});
