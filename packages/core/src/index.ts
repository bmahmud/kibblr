export {
  BASE_UNITS,
  DISPLAY_UNITS,
  UNIT_LABELS,
  baseUnitOf,
  defaultSizeUnit,
  formatNumber,
  formatSize,
  fromBase,
  isBaseUnit,
  parseNumber,
  roundBase,
  sizeDisplayUnit,
  toBase,
} from './units';
export type { BaseUnit, DisplayUnit, Size } from './units';

export { CONTAINER_LABELS, defaultContainer, formatCount, formatCountDelta, roundCount } from './count';

export * from './schemas';

export { DEFAULT_HOUSEHOLD_NAME, DEFAULT_HOUSEHOLD_SETTINGS, newHousehold } from './household';
export type { NewHousehold } from './household';

export { MIN_PASSWORD_LENGTH, validateCredentials } from './auth';
export type { AuthMode, CredentialErrors, CredentialInput } from './auth';

export { computeAdjustment, computeStockChange, undoDelta } from './stock';
export type { StockChange } from './stock';

export { formatRunway, groupInventory, runwayDays, stockStatus, stockTotals } from './inventory';
export type {
  InventoryFilter,
  InventoryItem,
  InventoryProduct,
  LearnedRateOf,
  StockStatus,
  StockTotals,
  StockTotalsProduct,
} from './inventory';

export {
  ALERT_LIMIT,
  LEARN_MIN_DAYS,
  LEARN_WINDOW_DAYS,
  autoDeductBaseline,
  autoDeductPlan,
  calendarDaysBetween,
  effectiveRate,
  learnedRate,
  learnedRates,
  lowStockAlertAt,
  lowStockMessage,
  nextNotifyTime,
  planLowStockAlerts,
  startOfLocalDay,
  usageFormValues,
  usagePatch,
  validateUsageForm,
} from './prediction';
export type {
  AlertProduct,
  AutoDeductPlan,
  FiredAlerts,
  LowStockAlert,
  LowStockMode,
  RateEvent,
  UsageFields,
  UsageFormInput,
  UsageFormResult,
} from './prediction';

export { newProductDraft, productFormValues, validateProductForm } from './product-form';
export type { ProductDraft, ProductFields, ProductFormErrors, ProductFormInput, ProductFormResult } from './product-form';

export { formatRelativeTime } from './time';

export { ean13Modules, expandUpcE, formatGtin13, isValidGtin, normalizeGtin } from './gtin';
export type { BarcodeHint } from './gtin';

export { QUICK_USE, SCAN_DEBOUNCE_MS, parseMultiplier, scanUseAction, shouldHandleScan } from './scan';
export type { LastScan } from './scan';

export { parseSizeText } from './size';

export { LOOKUP_SOURCES, LOOKUP_SOURCE_LABELS, barcodeLookupSchema, lookupFormInput } from './lookup';
export type { BarcodeLookup, LookupSource } from './lookup';

export { PET_NAME_MAX, SPECIES_LABELS, activePets, newPetDraft, petDeletePlan, petFoods, petInitials, validatePetForm } from './pets';
export type { PetDraft, PetFields, PetFormResult } from './pets';
export {
  NEW_PRODUCT_DAYS,
  PLANNED_CATEGORIES,
  feedingsToday,
  isDinner,
  isNewProduct,
  lastPortion,
  mealsToday,
  planMeals,
  standingFeedings,
} from './feeding';
export type { FeedEvent, Feeding, MealSlot, PlanInput, PlanPet, PlanProduct } from './feeding';
export { isSeafood, nameLooksSeafood } from './seafood';

export {
  NOTE_MAX,
  REACTION_LABELS,
  VERDICT_LABELS,
  latestRatingByPet,
  promptPets,
  ratingPromptReason,
  validateNote,
} from './ratings';
export type { RatingPromptReason } from './ratings';

export { shoppingList, shoppingListText } from './shopping';
export type { ShoppingItem, ShoppingProduct } from './shopping';

export { buildExport, eventsForPet, exportFileName } from './export';
export type { ExportInput, KibblrExport } from './export';
export { addedToday } from './added';
export type { AddedEvent } from './added';
