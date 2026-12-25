import {
  DEFAULT_SELLER_COORDS,
  DELIVERY_PRICING,
  SELLER_COORDINATES,
  type GeoCoordinates,
} from '../config/storeConfig';
import {
  DEFAULT_DISTRICT_ID,
  DEFAULT_THANA_ID,
  DEFAULT_UNION_ID,
  resolveGazipurLocation,
  type ResolvedLocationSelection,
  type SellerLocationsMap,
} from '../config/gazipurLocations';
import type {DeliveryAreaId} from '../types';

export interface GpsDeliveryResult {
  straightKm: number;
  roadKm: number;
  charge: number;
  lat: number;
  lng: number;
}

export interface RouteDeliveryResult {
  charge: number;
  roadKm: number;
  straightKm: number;
  isSameArea: boolean;
  usedSellerName: string;
  sellerAreaBn: string;
  sellerAreaEn: string;
  customerAreaBn: string;
  customerAreaEn: string;
  deliveryAreaId: DeliveryAreaId;
  multiSellerCount: number;
  usedCustomSellerLocation: boolean;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

function resolveSellerOrigin(
  sellerName: string | undefined,
  sellerLocations?: SellerLocationsMap,
): {
  coords: GeoCoordinates;
  areaBn: string;
  areaEn: string;
  unionId: string;
  isCustom: boolean;
} {
  const cleanName = sellerName?.trim() ?? '';
  const saved = cleanName ? sellerLocations?.[cleanName] : undefined;

  if (saved) {
    const resolved = resolveGazipurLocation(saved);
    return {
      coords: saved.gpsCoords ?? resolved.union.coords,
      areaBn: `${resolved.union.nameBn}, ${resolved.thana.nameBn}`,
      areaEn: `${resolved.union.nameEn}, ${resolved.thana.nameEn}`,
      unionId: resolved.union.id,
      isCustom: true,
    };
  }

  if (cleanName && SELLER_COORDINATES[cleanName]) {
    const fallbackResolved = resolveGazipurLocation({
      districtId: DEFAULT_DISTRICT_ID,
      thanaId: DEFAULT_THANA_ID,
      unionId: DEFAULT_UNION_ID,
    });
    return {
      coords: SELLER_COORDINATES[cleanName],
      areaBn: `${fallbackResolved.union.nameBn}, ${fallbackResolved.thana.nameBn}`,
      areaEn: `${fallbackResolved.union.nameEn}, ${fallbackResolved.thana.nameEn}`,
      unionId: fallbackResolved.union.id,
      isCustom: true,
    };
  }

  const defaultResolved = resolveGazipurLocation({
    districtId: DEFAULT_DISTRICT_ID,
    thanaId: DEFAULT_THANA_ID,
    unionId: DEFAULT_UNION_ID,
  });
  return {
    coords: DEFAULT_SELLER_COORDS,
    areaBn: `${defaultResolved.union.nameBn}, ${defaultResolved.thana.nameBn}`,
    areaEn: `${defaultResolved.union.nameEn}, ${defaultResolved.thana.nameEn}`,
    unionId: defaultResolved.union.id,
    isCustom: false,
  };
}

export function getSellerCoordinates(
  sellerName?: string,
  sellerLocations?: SellerLocationsMap,
): GeoCoordinates {
  return resolveSellerOrigin(sellerName, sellerLocations).coords;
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
 * Converts estimated road distance to a smooth ৳10-step delivery fee
 * clamped strictly between ৳40 and ৳100 (Gazipur only).
 */
export function roadKmToDeliveryCharge(roadKm: number): {
  charge: number;
  deliveryAreaId: Exclude<DeliveryAreaId, 'gps_distance' | 'inside_gazipur' | 'outside_gazipur'>;
} {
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

  const deliveryAreaId =
    charge <= 40
      ? 'joydebpur_0_3'
      : charge <= 60
        ? 'chowrasta_3_8'
        : charge <= 80
          ? 'tongi_8_15'
          : 'sreepur_15_plus';

  return {charge, deliveryAreaId};
}

/**
 * Calculates local road distance (straight × 1.3) and delivery fee:
 * Base ৳40 for first 3 km + ৳8 per extra km, rounded to nearest ৳10, capped at ৳100 (Gazipur only).
 */
export function calculateGpsDelivery(
  customerCoords: GeoCoordinates,
  sellerName?: string,
  sellerLocations?: SellerLocationsMap,
): GpsDeliveryResult {
  const shopCoords = getSellerCoordinates(sellerName, sellerLocations);
  const straightKm = calculateHaversineKm(shopCoords, customerCoords);
  const roadKm = Math.max(
    0.5,
    Math.round(straightKm * DELIVERY_PRICING.roadDistanceFactor * 10) / 10,
  );
  const {charge} = roadKmToDeliveryCharge(roadKm);

  return {
    straightKm,
    roadKm,
    charge,
    lat: customerCoords.lat,
    lng: customerCoords.lng,
  };
}

/**
 * Calculates point-to-point delivery fee from one or more sellers to the customer.
 * - Same union (when not overridden by customer GPS) => ৳40 base rate.
 * - Different areas / GPS => Haversine × 1.3 road factor, smooth ৳10 steps (৳40–৳100).
 * - Multi-seller cart => single fee calculated from the farthest seller.
 */
export function calculateCartRouteDelivery(options: {
  sellerNames: string[];
  sellerLocations: SellerLocationsMap;
  customerLocation: ResolvedLocationSelection;
  customerGps?: GeoCoordinates | null;
}): RouteDeliveryResult {
  const uniqueSellers = Array.from(
    new Set(
      options.sellerNames
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    ),
  );
  const sellersToCheck = uniqueSellers.length > 0 ? uniqueSellers : [''];
  const customerResolved = resolveGazipurLocation(options.customerLocation);
  const isCustomerGps = Boolean(options.customerGps);
  const customerCoords = options.customerGps ?? customerResolved.union.coords;
  const customerAreaBn = isCustomerGps
    ? 'GPS লোকেশন'
    : `${customerResolved.union.nameBn}, ${customerResolved.thana.nameBn}`;
  const customerAreaEn = isCustomerGps
    ? 'GPS Location'
    : `${customerResolved.union.nameEn}, ${customerResolved.thana.nameEn}`;

  let best: RouteDeliveryResult | null = null;

  for (const sellerName of sellersToCheck) {
    const origin = resolveSellerOrigin(sellerName, options.sellerLocations);
    const isSameUnion =
      !isCustomerGps && origin.unionId === customerResolved.union.id;

    let straightKm = 0;
    let roadKm = 0;
    let charge: number = DELIVERY_PRICING.baseCharge;
    let deliveryAreaId: DeliveryAreaId = 'joydebpur_0_3';

    if (isSameUnion) {
      roadKm = 1.5;
      charge = DELIVERY_PRICING.baseCharge;
      deliveryAreaId = 'joydebpur_0_3';
    } else {
      straightKm = calculateHaversineKm(origin.coords, customerCoords);
      roadKm = Math.max(
        0.5,
        Math.round(straightKm * DELIVERY_PRICING.roadDistanceFactor * 10) / 10,
      );
      const priced = roadKmToDeliveryCharge(roadKm);
      charge = priced.charge;
      deliveryAreaId = isCustomerGps ? 'gps_distance' : priced.deliveryAreaId;
    }

    const candidate: RouteDeliveryResult = {
      charge,
      roadKm,
      straightKm,
      isSameArea: isSameUnion || roadKm <= DELIVERY_PRICING.baseKm,
      usedSellerName: sellerName || 'Oriyelle.com',
      sellerAreaBn: origin.areaBn,
      sellerAreaEn: origin.areaEn,
      customerAreaBn,
      customerAreaEn,
      deliveryAreaId,
      multiSellerCount: sellersToCheck.length,
      usedCustomSellerLocation: origin.isCustom,
    };

    if (
      !best ||
      candidate.charge > best.charge ||
      (candidate.charge === best.charge && candidate.roadKm > best.roadKm)
    ) {
      best = candidate;
    }
  }

  return best!;
}

export function formatDistanceLabel(roadKm: number, lang: 'bn' | 'en'): string {
  const formatted = roadKm.toFixed(1);
  if (lang === 'bn') {
    return `দোকান থেকে আপনার দূরত্ব: প্রায় ${toBengaliDigits(formatted)} কিমি`;
  }
  return `Distance from shop: ~${formatted} km`;
}
