import {
  DEFAULT_SELLER_COORDS,
  DELIVERY_PRICING,
  SELLER_COORDINATES,
  type GeoCoordinates,
} from '../config/storeConfig';

export interface GpsDeliveryResult {
  straightKm: number;
  roadKm: number;
  charge: number;
  lat: number;
  lng: number;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function getSellerCoordinates(sellerName?: string): GeoCoordinates {
  if (sellerName && SELLER_COORDINATES[sellerName]) {
    return SELLER_COORDINATES[sellerName];
  }
  return DEFAULT_SELLER_COORDS;
}

/**
 * Calculates straight-line distance in kilometers between two GPS points
 * using the Haversine formula.
 */
export function calculateHaversineKm(
  from: GeoCoordinates,
  to: GeoCoordinates,
): number {
  const earthRadiusKm = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) *
      Math.cos(toRad(to.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

/**
 * Calculates local road distance (straight × 1.3) and delivery fee:
 * Base ৳40 for first 3 km + ৳8 per extra km, rounded to nearest ৳10, capped at ৳120.
 */
export function calculateGpsDelivery(
  customerCoords: GeoCoordinates,
  sellerName?: string,
): GpsDeliveryResult {
  const shopCoords = getSellerCoordinates(sellerName);
  const straightKm = calculateHaversineKm(shopCoords, customerCoords);
  const roadKm = Math.max(
    0.5,
    Math.round(straightKm * DELIVERY_PRICING.roadDistanceFactor * 10) / 10,
  );

  const extraKm = Math.max(0, roadKm - DELIVERY_PRICING.baseKm);
  const rawCharge =
    DELIVERY_PRICING.baseCharge + extraKm * DELIVERY_PRICING.extraPerKm;
  const roundedCharge =
    Math.round(rawCharge / DELIVERY_PRICING.roundToNearest) *
    DELIVERY_PRICING.roundToNearest;
  const charge = Math.min(
    DELIVERY_PRICING.maxGazipurCap,
    Math.max(DELIVERY_PRICING.baseCharge, roundedCharge),
  );

  return {
    straightKm,
    roadKm,
    charge,
    lat: customerCoords.lat,
    lng: customerCoords.lng,
  };
}

export function formatDistanceLabel(roadKm: number, lang: 'bn' | 'en'): string {
  const formatted = roadKm.toFixed(1);
  if (lang === 'bn') {
    return `দোকান থেকে আপনার দূরত্ব: প্রায় ${toBengaliDigits(formatted)} কিমি`;
  }
  return `Distance from shop: ~${formatted} km`;
}
