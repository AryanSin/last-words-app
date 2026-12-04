import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

export const RELATIONSHIP_TAGS = [
  "Family",
  "Partner",
  "Legal",
  "Financial",
  "Friend",
  "Personal",
] as const;

export type RelationshipTag = (typeof RELATIONSHIP_TAGS)[number] | string;

const META_STORAGE_KEY = "last_words_letter_meta_v1";

export interface LetterLocalMeta {
  relationshipTag?: RelationshipTag;
  updatedAt?: string;
}

const canUseStorage = (): boolean => {
  if (Platform.OS === "web" && typeof window === "undefined") {
    return false;
  }
  return true;
};

async function readAllMeta(): Promise<Record<string, LetterLocalMeta>> {
  if (!canUseStorage()) return {};
  try {
    const raw = await AsyncStorage.getItem(META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

async function writeAllMeta(map: Record<string, LetterLocalMeta>): Promise<void> {
  if (!canUseStorage()) return;
  try {
    await AsyncStorage.setItem(META_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal local metadata failure
  }
}

export const letterMetaService = {
  async getAll(): Promise<Record<string, LetterLocalMeta>> {
    return readAllMeta();
  },

  async getForMessage(messageId: string): Promise<LetterLocalMeta | null> {
    if (!messageId) return null;
    const all = await readAllMeta();
    return all[messageId] || null;
  },

  async setTag(messageId: string, relationshipTag?: RelationshipTag): Promise<void> {
    if (!messageId) return;
    const all = await readAllMeta();
    const cleaned = relationshipTag?.trim();
    if (!cleaned) {
      delete all[messageId];
    } else {
      all[messageId] = {
        relationshipTag: cleaned,
        updatedAt: new Date().toISOString(),
      };
    }
    await writeAllMeta(all);
  },

  async removeForMessage(messageId: string): Promise<void> {
    if (!messageId) return;
    const all = await readAllMeta();
    if (all[messageId]) {
      delete all[messageId];
      await writeAllMeta(all);
    }
  },
};
