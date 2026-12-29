import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  DEFAULT_OFFER_SETTINGS,
  type CartLineItem,
  type ClothingItem,
  type DeliveryZoneConfig,
  type OfferSettings,
} from '../types';
import type {SellerLocationsMap} from '../config/gazipurLocations';
import {fetchMarketplaceSettings} from '../services/sellerApi';
import {DEFAULT_FALLBACK_DELIVERY_CHARGE} from '../utils/deliveryRuleMatcher';

const CART_STORAGE_KEY = 'oriyelle_cart_v1';
export const WINTER_OFFER_CODE = 'WINTER-OFFER';

interface AddToCartOptions {
  item: ClothingItem;
  quantity?: number;
  selectedSize?: string;
  selectedColor?: string;
  selectedYards?: number;
  unitPriceOverride?: number;
}

interface CartContextValue {
  items: CartLineItem[];
  isOpen: boolean;
  offerSettings: OfferSettings;
  sellerLocations: SellerLocationsMap;
  deliveryZones: DeliveryZoneConfig[];
  defaultDeliveryCharge: number;
  freeDeliveryThreshold: number;
  offerQualified: boolean;
  offerIsManual: boolean;
  discountAmount: number;
  totalItems: number;
  subtotal: number;
  toastText: string | null;
  setOfferSettings: (next: OfferSettings) => void;
  setSellerLocations: (next: SellerLocationsMap) => void;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (options: AddToCartOptions) => void;
  updateQuantity: (key: string, nextQty: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  dismissToast: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function loadStoredCart(): CartLineItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartLineItem[]) : [];
  } catch {
    return [];
  }
}

export function CartProvider({
  children,
  initialOfferSettings = DEFAULT_OFFER_SETTINGS,
}: {
  children: React.ReactNode;
  initialOfferSettings?: OfferSettings;
}) {
  const [items, setItems] = useState<CartLineItem[]>(() =>
    typeof window !== 'undefined' ? loadStoredCart() : [],
  );
  const [offerSettings, setOfferSettings] =
    useState<OfferSettings>(initialOfferSettings);
  const [sellerLocations, setSellerLocations] = useState<SellerLocationsMap>({});
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZoneConfig[]>([]);
  const [defaultDeliveryCharge, setDefaultDeliveryCharge] = useState<number>(
    DEFAULT_FALLBACK_DELIVERY_CHARGE,
  );
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState<number>(0);
  const [isOpen, setIsOpen] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  useEffect(() => {
    setOfferSettings(initialOfferSettings);
  }, [initialOfferSettings]);

  useEffect(() => {
    let cancelled = false;
    fetchMarketplaceSettings()
      .then((res) => {
        if (cancelled) return;
        if (Array.isArray(res.deliveryZones)) {
          setDeliveryZones(res.deliveryZones);
        }
        if (
          typeof res.defaultDeliveryCharge === 'number' &&
          Number.isFinite(res.defaultDeliveryCharge)
        ) {
          setDefaultDeliveryCharge(Math.max(0, Math.round(res.defaultDeliveryCharge)));
        }
        if (
          typeof res.freeDeliveryThreshold === 'number' &&
          Number.isFinite(res.freeDeliveryThreshold)
        ) {
          setFreeDeliveryThreshold(Math.max(0, Math.round(res.freeDeliveryThreshold)));
        }
      })
      .catch(() => {
        // Keep defaults if settings endpoint is temporarily unavailable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  useEffect(() => {
    if (!toastText) return;
    const timer = window.setTimeout(() => setToastText(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastText]);

  const addToCart = useCallback((options: AddToCartOptions) => {
    const {item} = options;
    const isFabric = item.category === 'থান/গজ কাপড়';
    const yards = isFabric ? options.selectedYards ?? 2.5 : undefined;
    const size =
      options.selectedSize ||
      (isFabric ? `${yards} গজ` : item.sizes[0] || 'M');
    const color = options.selectedColor || item.colors[0] || 'স্ট্যান্ডার্ড';
    const unitPrice =
      options.unitPriceOverride ??
      (isFabric ? Math.round(item.price * (yards ?? 2.5)) : item.price);
    const qtyToAdd = Math.max(1, Math.round(options.quantity ?? 1));
    const key = `${item.id}::${size}::${color}::${yards ?? ''}`;

    setItems((prev) => {
      const existing = prev.find((line) => line.key === key);
      if (existing) {
        return prev.map((line) =>
          line.key === key
            ? {...line, quantity: Math.min(20, line.quantity + qtyToAdd)}
            : line,
        );
      }
      return [
        ...prev,
        {
          key,
          item,
          quantity: qtyToAdd,
          selectedSize: size,
          selectedColor: color,
          selectedYards: yards,
          unitPrice,
        },
      ];
    });
    setToastText(item.name);
  }, []);

  const updateQuantity = useCallback((key: string, nextQty: number) => {
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((line) => line.key !== key));
      return;
    }
    setItems((prev) =>
      prev.map((line) =>
        line.key === key ? {...line, quantity: Math.min(20, nextQty)} : line,
      ),
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((line) => line.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);
  const dismissToast = useCallback(() => setToastText(null), []);

  const totalItems = useMemo(
    () => items.reduce((sum, line) => sum + line.quantity, 0),
    [items],
  );

  const subtotal = useMemo(
    () => items.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
    [items],
  );

  const offerQualified =
    offerSettings.enabled && totalItems >= offerSettings.minItems && subtotal > 0;

  const offerIsManual = offerQualified && offerSettings.mode === 'manual';

  const discountAmount = useMemo(() => {
    if (!offerQualified) return 0;
    if (offerSettings.mode === 'fixed') {
      return Math.min(Math.round(offerSettings.value), subtotal);
    }
    if (offerSettings.mode === 'percent') {
      const pct = Math.min(Math.max(0, offerSettings.value), 90);
      return Math.round((subtotal * pct) / 100);
    }
    return 0;
  }, [offerQualified, offerSettings, subtotal]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      isOpen,
      offerSettings,
      sellerLocations,
      deliveryZones,
      defaultDeliveryCharge,
      freeDeliveryThreshold,
      offerQualified,
      offerIsManual,
      discountAmount,
      totalItems,
      subtotal,
      toastText,
      setOfferSettings,
      setSellerLocations,
      openCart,
      closeCart,
      addToCart,
      updateQuantity,
      removeItem,
      clearCart,
      dismissToast,
    }),
    [
      items,
      isOpen,
      offerSettings,
      sellerLocations,
      deliveryZones,
      defaultDeliveryCharge,
      freeDeliveryThreshold,
      offerQualified,
      offerIsManual,
      discountAmount,
      totalItems,
      subtotal,
      toastText,
      openCart,
      closeCart,
      addToCart,
      updateQuantity,
      removeItem,
      clearCart,
      dismissToast,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within CartProvider');
  }
  return ctx;
}
