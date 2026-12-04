import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Fonts } from "../constants/theme";
import { useTheme } from "../hooks/use-theme-color";
import { useResponsive } from "../hooks/useResponsive";
import { RELATIONSHIP_TAGS, RelationshipTag } from "../services/letterMetaService";
import { WaxSealMark } from "./ArchivalMarks";

export const MAX_TITLE_LENGTH = 120;
export const MAX_CONTENT_LENGTH = 5000;
export const MAX_NAME_LENGTH = 100;
const PRESET_DELAYS = [7, 30, 90, 180, 365];

type FocusField =
  | "subject"
  | "body"
  | "recipientName"
  | "recipientEmail"
  | "triggerDays"
  | null;

export interface LetterComposerValues {
  title: string;
  content: string;
  recipientName: string;
  recipientEmail: string;
  triggerDays: string;
  relationshipTag?: RelationshipTag;
}

interface LetterComposerFormProps {
  mode: "create" | "edit";
  initialValues?: Partial<LetterComposerValues>;
  accountDefaultDays: number;
  senderName?: string | null;
  isSubmitting: boolean;
  isSealed?: boolean;
  serverError?: string;
  onClearServerError?: () => void;
  onSubmit: (values: {
    title?: string;
    content: string;
    recipientName?: string;
    recipientEmail: string;
    triggerAfterDays?: number;
    relationshipTag?: string;
  }) => Promise<void>;
  onCancel?: () => void;
}

export function LetterComposerForm({
  mode,
  initialValues,
  accountDefaultDays,
  senderName,
  isSubmitting,
  isSealed = false,
  serverError = "",
  onClearServerError,
  onSubmit,
  onCancel,
}: LetterComposerFormProps) {
  const { colors, paperShadow } = useTheme();
  const { isWide, formMaxWidth } = useResponsive();

  const [title, setTitle] = useState(initialValues?.title ?? "");
  const [content, setContent] = useState(initialValues?.content ?? "");
  const [recipientName, setRecipientName] = useState(initialValues?.recipientName ?? "");
  const [recipientEmail, setRecipientEmail] = useState(initialValues?.recipientEmail ?? "");
  const [triggerDays, setTriggerDays] = useState(initialValues?.triggerDays ?? "");
  const [relationshipTag, setRelationshipTag] = useState<string>(
    initialValues?.relationshipTag ?? "",
  );
  const [showPreview, setShowPreview] = useState(false);
  const [focusedField, setFocusedField] = useState<FocusField>(null);

  const [touched, setTouched] = useState<{
    content?: boolean;
    recipientEmail?: boolean;
    triggerDays?: boolean;
  }>({});
  const [localError, setLocalError] = useState("");

  // Micro-interaction values for the "seal letter" confirmation beat
  const [sealScale] = useState(() => new Animated.Value(1));
  const [sealBadgeOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!isSealed) {
      sealScale.setValue(1);
      sealBadgeOpacity.setValue(0);
      return;
    }

    Animated.parallel([
      Animated.sequence([
        Animated.timing(sealScale, {
          toValue: 1.18,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.spring(sealScale, {
          toValue: 1,
          friction: 5,
          tension: 90,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(sealBadgeOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isSealed, sealScale, sealBadgeOpacity]);

  const fieldErrors = useMemo(() => {
    const errors: {
      content?: string;
      recipientEmail?: string;
      triggerDays?: string;
    } = {};

    if (!content.trim()) {
      errors.content = "Please write a letter before sealing.";
    } else if (content.length > MAX_CONTENT_LENGTH) {
      errors.content = `Letters are limited to ${MAX_CONTENT_LENGTH} characters.`;
    }

    const emailTrimmed = recipientEmail.trim();
    if (!emailTrimmed) {
      errors.recipientEmail = "A recipient email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      errors.recipientEmail = "Please enter a valid email address.";
    }

    if (triggerDays.trim()) {
      const parsed = parseInt(triggerDays.trim(), 10);
      if (isNaN(parsed) || parsed <= 0 || !/^\d+$/.test(triggerDays.trim())) {
        errors.triggerDays = "Enter a whole number of days (minimum 1).";
      } else if (parsed > 3650) {
        errors.triggerDays = "Maximum delay is 3,650 days (10 years).";
      }
    }

    return errors;
  }, [content, recipientEmail, triggerDays]);

  const handlePressSubmit = async () => {
    if (isSubmitting || isSealed) return;

    setTouched({ content: true, recipientEmail: true, triggerDays: true });
    setLocalError("");
    onClearServerError?.();

    if (Object.keys(fieldErrors).length > 0) {
      setLocalError(
        fieldErrors.content ||
          fieldErrors.recipientEmail ||
          fieldErrors.triggerDays ||
          "Please review the highlighted fields.",
      );
      return;
    }

    const parsedTrigger = triggerDays.trim()
      ? parseInt(triggerDays.trim(), 10)
      : undefined;

    await onSubmit({
      title: title.trim() || undefined,
      content: content.trim(),
      recipientName: recipientName.trim() || undefined,
      recipientEmail: recipientEmail.trim(),
      triggerAfterDays: parsedTrigger,
      relationshipTag: relationshipTag.trim() || undefined,
    });
  };

  const activeError = serverError || localError;
  const wordCount = useMemo(() => {
    const words = content.trim().split(/\s+/).filter(Boolean);
    return words.length;
  }, [content]);

  const isSheetFocused = focusedField === "subject" || focusedField === "body";
  const isBusyOrSealed = isSubmitting || isSealed;
  const sheetBorderColor = isSealed
    ? colors.gold
    : touched.content && fieldErrors.content
      ? colors.danger
      : isSheetFocused
        ? colors.primary
        : colors.border;

  const webInputReset =
    Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : undefined;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[
          styles.scrollContent,
          isWide && {
            maxWidth: formMaxWidth,
            alignSelf: "center",
            width: "100%",
            paddingHorizontal: 28,
            paddingTop: 22,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Quiet Encryption Assurance Strip */}
        <View
          style={[
            styles.assuranceStrip,
            { backgroundColor: colors.primarySurface, borderColor: colors.primaryBorder },
          ]}
        >
          <Ionicons name="lock-closed-outline" size={16} color={colors.primary} />
          <Text style={[styles.assuranceText, { color: colors.textMuted }]}>
            {mode === "create"
              ? "Encrypted with AES-256-GCM. Recipients receive nothing until your check-in cadence lapses."
              : "Updates are re-sealed with AES-256-GCM without alerting recipients."}
          </Text>
        </View>

        {activeError ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerSurface, borderColor: colors.dangerBorder },
            ]}
            accessibilityRole="alert"
          >
            <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
            <Text style={[styles.errorBannerText, { color: colors.danger }]}>
              {activeError}
            </Text>
          </View>
        ) : null}

        {/* Stationery Writing Sheet */}
        <View
          style={[
            styles.stationerySheet,
            isWide && styles.stationerySheetWide,
            {
              backgroundColor: colors.surface,
              borderColor: sheetBorderColor,
            },
            paperShadow,
          ]}
        >
          <View style={[styles.stationeryTopRule, { borderBottomColor: colors.borderSubtle }]}>
            <View style={{ flex: 1 }}>
              <TextInput
                style={[styles.subjectInput, { color: colors.text }, webInputReset]}
                placeholder="Subject or letter title (optional)"
                placeholderTextColor={colors.textSubtle}
                selectionColor={colors.primary}
                value={title}
                editable={!isBusyOrSealed}
                onChangeText={setTitle}
                onFocus={() => setFocusedField("subject")}
                onBlur={() => setFocusedField(null)}
                maxLength={MAX_TITLE_LENGTH}
                returnKeyType="next"
                accessibilityLabel="Letter Subject or Title"
              />
            </View>
            <Animated.View style={{ transform: [{ scale: sealScale }] }}>
              <WaxSealMark
                size={36}
                fill={isSealed ? colors.primary : colors.gold}
                stroke={isSealed ? colors.primaryBorder : colors.goldBorder}
                innerColor="#FFFDF8"
              />
            </Animated.View>
          </View>

          <TextInput
            style={[
              styles.letterBodyInput,
              isWide && styles.letterBodyInputWide,
              { color: colors.text },
              webInputReset,
            ]}
            placeholder="Write what matters—personal words, family guidance, practical wishes, or account instructions. Take your time."
            placeholderTextColor={colors.textSubtle}
            selectionColor={colors.primary}
            value={content}
            editable={!isBusyOrSealed}
            onChangeText={(text) => {
              setContent(text);
              if (localError) setLocalError("");
              onClearServerError?.();
            }}
            onFocus={() => setFocusedField("body")}
            onBlur={() => {
              setFocusedField(null);
              setTouched((t) => ({ ...t, content: true }));
            }}
            maxLength={MAX_CONTENT_LENGTH}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Confidential Letter Body"
          />

          <View style={[styles.stationeryFooter, { borderTopColor: colors.borderSubtle }]}>
            <View style={styles.footerLeftGroup}>
              <Text style={[styles.countText, { color: colors.textSubtle }]}>
                {wordCount} {wordCount === 1 ? "word" : "words"}
              </Text>
              {isSealed && (
                <Animated.View
                  style={[
                    styles.sealedInlinePill,
                    {
                      opacity: sealBadgeOpacity,
                      backgroundColor: colors.goldSurface,
                      borderColor: colors.goldBorder,
                    },
                  ]}
                >
                  <Ionicons name="checkmark" size={12} color={colors.gold} />
                  <Text style={[styles.sealedInlineText, { color: colors.gold }]}>
                    Sealed
                  </Text>
                </Animated.View>
              )}
            </View>

            <Text
              style={[
                styles.countText,
                {
                  color:
                    content.length >= MAX_CONTENT_LENGTH
                      ? colors.danger
                      : content.length >= MAX_CONTENT_LENGTH * 0.9
                        ? colors.warning
                        : colors.textSubtle,
                },
              ]}
            >
              {content.length}/{MAX_CONTENT_LENGTH}
            </Text>
          </View>

          {touched.content && fieldErrors.content ? (
            <View style={styles.inlineErrorRow} accessibilityRole="alert">
              <Ionicons name="alert-circle" size={14} color={colors.danger} />
              <Text style={[styles.inlineErrorText, { color: colors.danger }]}>
                {fieldErrors.content}
              </Text>
            </View>
          ) : null}
        </View>

        <Text style={[styles.attachmentFootnote, { color: colors.textSubtle }]}>
          Encrypted file attachments will arrive in an upcoming release; each letter currently secures up to 5,000 characters.
        </Text>

        {/* Recipient & Relationship Section */}
        <View
          style={[
            styles.configSheet,
            isWide && styles.configSheetWide,
            { backgroundColor: colors.surface, borderColor: colors.border },
            paperShadow,
          ]}
        >
          <Text style={[styles.sectionHeading, { color: colors.text }]}>
            Recipient & Seal Tag
          </Text>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
              Recipient Name (optional)
            </Text>
            <TextInput
              style={[
                styles.fieldInput,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor:
                    focusedField === "recipientName" ? colors.primary : colors.border,
                  color: colors.text,
                },
                webInputReset,
              ]}
              placeholder="e.g. Alice Walker"
              placeholderTextColor={colors.textSubtle}
              selectionColor={colors.primary}
              value={recipientName}
              editable={!isBusyOrSealed}
              onChangeText={setRecipientName}
              onFocus={() => setFocusedField("recipientName")}
              onBlur={() => setFocusedField(null)}
              maxLength={MAX_NAME_LENGTH}
              autoCapitalize="words"
              returnKeyType="next"
              accessibilityLabel="Recipient Name"
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
              Recipient Email Address
            </Text>
            <TextInput
              style={[
                styles.fieldInput,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor:
                    touched.recipientEmail && fieldErrors.recipientEmail
                      ? colors.danger
                      : focusedField === "recipientEmail"
                        ? colors.primary
                        : colors.border,
                  color: colors.text,
                },
                webInputReset,
              ]}
              placeholder="alice@example.com"
              placeholderTextColor={colors.textSubtle}
              selectionColor={colors.primary}
              value={recipientEmail}
              editable={!isBusyOrSealed}
              onChangeText={(text) => {
                setRecipientEmail(text);
                if (localError) setLocalError("");
                onClearServerError?.();
              }}
              onFocus={() => setFocusedField("recipientEmail")}
              onBlur={() => {
                setFocusedField(null);
                setTouched((t) => ({ ...t, recipientEmail: true }));
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              accessibilityLabel="Recipient Email Address"
            />
            {touched.recipientEmail && fieldErrors.recipientEmail ? (
              <View style={styles.inlineErrorRow} accessibilityRole="alert">
                <Ionicons name="alert-circle" size={14} color={colors.danger} />
                <Text style={[styles.inlineErrorText, { color: colors.danger }]}>
                  {fieldErrors.recipientEmail}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
              Relationship or Category Tag (optional, kept local)
            </Text>
            <View style={styles.tagRow}>
              {RELATIONSHIP_TAGS.map((tag) => {
                const selected = relationshipTag === tag;
                return (
                  <TouchableOpacity
                    key={tag}
                    style={[
                      styles.tagChip,
                      {
                        backgroundColor: selected
                          ? colors.goldSurface
                          : colors.surfaceRaised,
                        borderColor: selected ? colors.gold : colors.border,
                      },
                    ]}
                    onPress={() => setRelationshipTag(selected ? "" : tag)}
                    disabled={isBusyOrSealed}
                    activeOpacity={0.75}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.tagChipText,
                        { color: selected ? colors.gold : colors.textMuted },
                        selected && { fontWeight: "700" },
                      ]}
                    >
                      {tag}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.channelBanner, { borderTopColor: colors.borderSubtle }]}>
            <Ionicons name="mail-outline" size={17} color={colors.primary} />
            <Text style={[styles.channelBannerText, { color: colors.textMuted }]}>
              Delivered via verified Email dispatch when triggered
            </Text>
          </View>
        </View>

        {/* Trigger Delay Rules */}
        <View
          style={[
            styles.configSheet,
            isWide && styles.configSheetWide,
            { backgroundColor: colors.surface, borderColor: colors.border },
            paperShadow,
          ]}
        >
          <Text style={[styles.sectionHeading, { color: colors.text }]}>
            Delivery Delay Rule
          </Text>
          <Text style={[styles.sectionDesc, { color: colors.textMuted }]}>
            Follows your account cadence ({accountDefaultDays} days) unless you specify a custom rule for this letter.
          </Text>

          <View style={styles.presetRow}>
            {PRESET_DELAYS.map((preset) => {
              const selected = parseInt(triggerDays, 10) === preset;
              return (
                <TouchableOpacity
                  key={preset}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: selected
                        ? colors.primarySurface
                        : colors.surfaceRaised,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setTriggerDays(selected ? "" : String(preset))}
                  disabled={isBusyOrSealed}
                  activeOpacity={0.75}
                  accessible={true}
                  accessibilityRole="button"
                  accessibilityLabel={`${preset} days custom delay`}
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      { color: selected ? colors.primary : colors.textMuted },
                      selected && { fontWeight: "700" },
                    ]}
                  >
                    {preset}d
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TextInput
            style={[
              styles.fieldInput,
              {
                backgroundColor: colors.inputBackground,
                borderColor:
                  touched.triggerDays && fieldErrors.triggerDays
                    ? colors.danger
                    : focusedField === "triggerDays"
                      ? colors.primary
                      : colors.border,
                color: colors.text,
                marginTop: 12,
              },
              webInputReset,
            ]}
            placeholder={`Inherit account cadence (${accountDefaultDays} days)`}
            placeholderTextColor={colors.textSubtle}
            selectionColor={colors.primary}
            value={triggerDays}
            editable={!isBusyOrSealed}
            onChangeText={(text) => {
              setTriggerDays(text);
              if (localError) setLocalError("");
            }}
            onFocus={() => setFocusedField("triggerDays")}
            onBlur={() => {
              setFocusedField(null);
              setTouched((t) => ({ ...t, triggerDays: true }));
            }}
            keyboardType="number-pad"
            maxLength={4}
            returnKeyType="done"
            accessibilityLabel="Custom Delay Days"
          />
          {touched.triggerDays && fieldErrors.triggerDays ? (
            <View style={styles.inlineErrorRow} accessibilityRole="alert">
              <Ionicons name="alert-circle" size={14} color={colors.danger} />
              <Text style={[styles.inlineErrorText, { color: colors.danger }]}>
                {fieldErrors.triggerDays}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Recipient Delivery Preview Accordion */}
        <TouchableOpacity
          style={[
            styles.previewHeaderCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          onPress={() => setShowPreview((p) => !p)}
          activeOpacity={0.8}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel="Toggle recipient delivery preview"
          accessibilityState={{ expanded: showPreview }}
        >
          <View style={styles.previewHeaderLeft}>
            <Ionicons
              name={showPreview ? "eye-outline" : "eye-off-outline"}
              size={19}
              color={colors.primary}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.previewTitle, { color: colors.text }]}>
                Recipient Delivery Preview
              </Text>
              <Text style={[styles.previewSub, { color: colors.textMuted }]}>
                See how this letter looks when delivered by Email
              </Text>
            </View>
          </View>
          <Ionicons
            name={showPreview ? "chevron-up" : "chevron-down"}
            size={18}
            color={colors.textSubtle}
          />
        </TouchableOpacity>

        {showPreview && (
          <View
            style={[
              styles.previewBodyCard,
              isWide && styles.stationerySheetWide,
              { backgroundColor: colors.surface, borderColor: colors.border },
              paperShadow,
            ]}
          >
            <View style={[styles.previewMetaBlock, { borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.previewMetaLine, { color: colors.textMuted }]}>
                To:{" "}
                <Text style={{ color: colors.text, fontWeight: "600" }}>
                  {recipientName.trim() || "Designated Recipient"} &lt;
                  {recipientEmail.trim() || "recipient@example.com"}&gt;
                </Text>
              </Text>
              <Text style={[styles.previewMetaLine, { color: colors.textMuted }]}>
                Subject:{" "}
                <Text style={{ color: colors.text, fontWeight: "600" }}>
                  {title.trim() || `Personal Letter from ${senderName || "Your Loved One"}`}
                </Text>
              </Text>
            </View>

            <Text style={[styles.previewLetterHeading, { color: colors.text }]}>
              {title.trim() || "Sealed Letter"}
            </Text>
            <Text style={[styles.previewLetterText, { color: colors.text }]}>
              {content.trim() || "Your sealed letter content will appear here."}
            </Text>

            <View style={[styles.previewFooterRule, { borderTopColor: colors.borderSubtle }]}>
              <Ionicons name="lock-closed-outline" size={13} color={colors.textSubtle} />
              <Text style={[styles.previewFooterCopy, { color: colors.textSubtle }]}>
                Released by Last Words after confirmed check-in inactivity.
              </Text>
            </View>
          </View>
        )}

        {/* Action Row */}
        <View style={styles.actionsWrap}>
          {onCancel ? (
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                { backgroundColor: colors.surfaceRaised, borderColor: colors.border },
                isBusyOrSealed && { opacity: 0.55 },
              ]}
              onPress={onCancel}
              disabled={isBusyOrSealed}
              activeOpacity={0.75}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={[styles.cancelBtnText, { color: colors.text }]}>Cancel</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={[
              styles.submitBtn,
              {
                backgroundColor: isSealed ? colors.gold : colors.primary,
              },
              isSubmitting && { opacity: 0.78 },
            ]}
            onPress={handlePressSubmit}
            disabled={isBusyOrSealed}
            activeOpacity={0.86}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={
              isSealed
                ? "Letter sealed"
                : mode === "create"
                  ? "Seal and save letter"
                  : "Re-seal letter changes"
            }
            accessibilityState={{ disabled: isBusyOrSealed, busy: isSubmitting }}
          >
            {isSubmitting ? (
              <ActivityIndicator color={colors.onPrimary} size="small" />
            ) : isSealed ? (
              <>
                <Ionicons name="checkmark-circle" size={19} color={colors.onGold} />
                <Text style={[styles.submitBtnText, { color: colors.onGold }]}>
                  {mode === "create" ? "Letter Sealed in Vault" : "Changes Re-Sealed"}
                </Text>
              </>
            ) : (
              <>
                <Ionicons name="lock-closed" size={17} color={colors.onPrimary} />
                <Text style={[styles.submitBtnText, { color: colors.onPrimary }]}>
                  {mode === "create" ? "Seal & Save Letter" : "Re-Seal Changes"}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 64,
    gap: 18,
  },
  assuranceStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  assuranceText: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    lineHeight: 18,
    flex: 1,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  errorBannerText: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    flex: 1,
  },
  stationerySheet: {
    borderRadius: 18,
    borderWidth: 1.2,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
  },
  stationerySheetWide: {
    paddingHorizontal: 32,
    paddingTop: 28,
    paddingBottom: 22,
  },
  stationeryTopRule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingBottom: 14,
    marginBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  subjectInput: {
    fontFamily: Fonts?.serif,
    fontSize: 22,
    fontWeight: "600",
    lineHeight: 30,
    paddingVertical: 4,
  },
  letterBodyInput: {
    fontFamily: Fonts?.serif,
    fontSize: 17,
    lineHeight: 29,
    minHeight: 230,
    paddingTop: 2,
    paddingBottom: 12,
  },
  letterBodyInputWide: {
    minHeight: 290,
  },
  stationeryFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerLeftGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sealedInlinePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  sealedInlineText: {
    fontFamily: Fonts?.sans,
    fontSize: 11.5,
    fontWeight: "600",
  },
  countText: {
    fontFamily: Fonts?.sans,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  attachmentFootnote: {
    fontFamily: Fonts?.sans,
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: 4,
    marginTop: -6,
  },
  configSheet: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  configSheetWide: {
    paddingHorizontal: 28,
    paddingVertical: 24,
  },
  sectionHeading: {
    fontFamily: Fonts?.serif,
    fontSize: 18.5,
    fontWeight: "600",
    marginBottom: 6,
  },
  sectionDesc: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 14,
  },
  fieldGroup: {
    marginTop: 12,
  },
  fieldLabel: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    fontWeight: "600",
    marginBottom: 6,
  },
  fieldInput: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.2,
    paddingHorizontal: 14,
    fontFamily: Fonts?.sans,
    fontSize: 15,
  },
  inlineErrorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  inlineErrorText: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  tagChip: {
    minHeight: 44,
    paddingHorizontal: 15,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  tagChipText: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    fontWeight: "500",
  },
  channelBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  channelBannerText: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
  },
  presetRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  presetChip: {
    minWidth: 58,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  presetChipText: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  previewHeaderCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 14,
    minHeight: 60,
  },
  previewHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  previewTitle: {
    fontFamily: Fonts?.sans,
    fontSize: 14.5,
    fontWeight: "600",
  },
  previewSub: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    marginTop: 2,
  },
  previewBodyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 22,
  },
  previewMetaBlock: {
    gap: 5,
    paddingBottom: 14,
    marginBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  previewMetaLine: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    lineHeight: 19,
  },
  previewLetterHeading: {
    fontFamily: Fonts?.serif,
    fontSize: 20,
    fontWeight: "600",
    lineHeight: 28,
    marginBottom: 10,
  },
  previewLetterText: {
    fontFamily: Fonts?.serif,
    fontSize: 16.5,
    lineHeight: 28,
  },
  previewFooterRule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 20,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  previewFooterCopy: {
    fontFamily: Fonts?.sans,
    fontSize: 12,
  },
  actionsWrap: {
    flexDirection: "row",
    gap: 12,
    marginTop: 4,
  },
  cancelBtn: {
    minHeight: 54,
    paddingHorizontal: 22,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontFamily: Fonts?.sans,
    fontSize: 15,
    fontWeight: "600",
  },
  submitBtn: {
    flex: 1,
    minHeight: 54,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 20,
  },
  submitBtnText: {
    fontFamily: Fonts?.sans,
    fontSize: 15.5,
    fontWeight: "600",
  },
});
