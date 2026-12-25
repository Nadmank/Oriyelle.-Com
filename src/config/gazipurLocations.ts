import type {DeliveryAreaId} from '../types';
import type {GeoCoordinates} from './storeConfig';

export interface GazipurUnionOption {
  id: string;
  nameBn: string;
  nameEn: string;
  charge: 40 | 60 | 80 | 100;
  deliveryAreaId: Extract<
    DeliveryAreaId,
    'joydebpur_0_3' | 'chowrasta_3_8' | 'tongi_8_15' | 'sreepur_15_plus'
  >;
  coords: GeoCoordinates;
}

export interface GazipurThanaOption {
  id: string;
  nameBn: string;
  nameEn: string;
  unions: GazipurUnionOption[];
}

export interface DeliveryDistrictOption {
  id: string;
  nameBn: string;
  nameEn: string;
  thanas: GazipurThanaOption[];
}

export interface SellerShopLocation {
  districtId: string;
  thanaId: string;
  unionId: string;
  gpsCoords?: GeoCoordinates;
}

export type SellerLocationsMap = Record<string, SellerShopLocation>;

export const DELIVERY_DISTRICTS: DeliveryDistrictOption[] = [
  {
    id: 'gazipur',
    nameBn: 'গাজীপুর',
    nameEn: 'Gazipur',
    thanas: [
      {
        id: 'gazipur_sadar',
        nameBn: 'গাজীপুর সদর',
        nameEn: 'Gazipur Sadar',
        unions: [
          {
            id: 'joydebpur_rajbari',
            nameBn: 'জয়দেবপুর / শিববাড়ী / রাজবাড়ী',
            nameEn: 'Joydebpur / Shib Bari / Rajbari',
            charge: 40,
            deliveryAreaId: 'joydebpur_0_3',
            coords: {lat: 23.9999, lng: 90.4203},
          },
          {
            id: 'mariyali_jorpukur',
            nameBn: 'মারিয়ালী / জোড়পুকুর',
            nameEn: 'Mariyali / Jorpukur',
            charge: 40,
            deliveryAreaId: 'joydebpur_0_3',
            coords: {lat: 24.0065, lng: 90.414},
          },
          {
            id: 'chowrasta_bhogra',
            nameBn: 'গাজীপুর চৌরাস্তা / ভোগড়া',
            nameEn: 'Chowrasta / Bhogra',
            charge: 60,
            deliveryAreaId: 'chowrasta_3_8',
            coords: {lat: 23.9896, lng: 90.382},
          },
          {
            id: 'bason_chandana',
            nameBn: 'বাসন / চান্দনা',
            nameEn: 'Bason / Chandana',
            charge: 60,
            deliveryAreaId: 'chowrasta_3_8',
            coords: {lat: 23.996, lng: 90.376},
          },
          {
            id: 'salna',
            nameBn: 'সালনা',
            nameEn: 'Salna',
            charge: 60,
            deliveryAreaId: 'chowrasta_3_8',
            coords: {lat: 24.0355, lng: 90.397},
          },
          {
            id: 'boardbazar_gacha',
            nameBn: 'বোর্ডবাজার / গাছা',
            nameEn: 'Boardbazar / Gacha',
            charge: 60,
            deliveryAreaId: 'chowrasta_3_8',
            coords: {lat: 23.9472, lng: 90.3818},
          },
          {
            id: 'kaultiya_porabari',
            nameBn: 'কাউলতিয়া / পোড়াবাড়ী',
            nameEn: 'Kaultiya / Porabari',
            charge: 60,
            deliveryAreaId: 'chowrasta_3_8',
            coords: {lat: 24.058, lng: 90.409},
          },
          {
            id: 'pubail',
            nameBn: 'পুবাইল',
            nameEn: 'Pubail',
            charge: 60,
            deliveryAreaId: 'chowrasta_3_8',
            coords: {lat: 23.937, lng: 90.459},
          },
          {
            id: 'bariya',
            nameBn: 'বাড়িয়া',
            nameEn: 'Bariya',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 24.015, lng: 90.478},
          },
          {
            id: 'mirzapur',
            nameBn: 'মির্জাপুর',
            nameEn: 'Mirzapur',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 24.088, lng: 90.417},
          },
          {
            id: 'bhawalgarh',
            nameBn: 'ভাওয়ালগড়',
            nameEn: 'Bhawalgarh',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 24.104, lng: 90.431},
          },
          {
            id: 'pirujali',
            nameBn: 'পিরুজালী',
            nameEn: 'Pirujali',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 24.118, lng: 90.41},
          },
        ],
      },
      {
        id: 'tongi',
        nameBn: 'টঙ্গী',
        nameEn: 'Tongi',
        unions: [
          {
            id: 'tongi_bazar',
            nameBn: 'টঙ্গী বাজার / স্টেশন রোড',
            nameEn: 'Tongi Bazar / Station Rd',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 23.8915, lng: 90.4024},
          },
          {
            id: 'cherag_ali',
            nameBn: 'চেরাগ আলী / এরশাদ নগর',
            nameEn: 'Cherag Ali / Ershad Nagar',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 23.914, lng: 90.3945},
          },
          {
            id: 'college_gate',
            nameBn: 'কলেজ গেট / গাজীপুরা',
            nameEn: 'College Gate / Gazipura',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 23.9245, lng: 90.392},
          },
          {
            id: 'dattapara_arichpur',
            nameBn: 'দত্তপাড়া / আরিচপুর',
            nameEn: 'Dattapara / Arichpur',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 23.8975, lng: 90.413},
          },
          {
            id: 'mill_gate_mudafa',
            nameBn: 'মিল গেট / মুদাফা',
            nameEn: 'Mill Gate / Mudafa',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 23.898, lng: 90.386},
          },
          {
            id: 'khapara_auchpara',
            nameBn: 'খাঁপাড়া / আউচপাড়া',
            nameEn: 'Khapara / Auchpara',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 23.912, lng: 90.381},
          },
        ],
      },
      {
        id: 'konabari_kashimpur',
        nameBn: 'কোনাবাড়ী / কাশিমপুর',
        nameEn: 'Konabari / Kashimpur',
        unions: [
          {
            id: 'konabari_ambag',
            nameBn: 'কোনাবাড়ী বাজার / আমবাগ',
            nameEn: 'Konabari Bazar / Ambag',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 24.0005, lng: 90.317},
          },
          {
            id: 'jorun_kodda',
            nameBn: 'জরুন / কড্ডা / দেওলিয়াবাড়ী',
            nameEn: 'Jorun / Kodda',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 23.9945, lng: 90.341},
          },
          {
            id: 'kashimpur_nayapara',
            nameBn: 'কাশিমপুর / নয়াপাড়া',
            nameEn: 'Kashimpur / Nayapara',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 23.988, lng: 90.289},
          },
          {
            id: 'sarabo_jirani',
            nameBn: 'সারাবো / জিরানী',
            nameEn: 'Sarabo / Jirani',
            charge: 80,
            deliveryAreaId: 'tongi_8_15',
            coords: {lat: 23.981, lng: 90.256},
          },
        ],
      },
      {
        id: 'sreepur',
        nameBn: 'শ্রীপুর',
        nameEn: 'Sreepur',
        unions: [
          {
            id: 'sreepur_mawna',
            nameBn: 'শ্রীপুর পৌরসভা / মাওনা চৌরাস্তা',
            nameEn: 'Sreepur / Mawna Chowrasta',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.1983, lng: 90.4675},
          },
          {
            id: 'sreepur_gazipur_union',
            nameBn: 'গাজীপুর ইউনিয়ন',
            nameEn: 'Gazipur Union',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.172, lng: 90.428},
          },
          {
            id: 'rajabari_sreepur',
            nameBn: 'রাজাবাড়ী',
            nameEn: 'Rajabari',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.142, lng: 90.483},
          },
          {
            id: 'goshinga_kaoraid',
            nameBn: 'গোসিংগা / কাওরাইদ',
            nameEn: 'Goshinga / Kaoraid',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.265, lng: 90.515},
          },
          {
            id: 'bormi_telihati',
            nameBn: 'বরমী / তেলিহাটি',
            nameEn: 'Bormi / Telihati',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.241, lng: 90.468},
          },
          {
            id: 'prahladpur',
            nameBn: 'প্রহলাদপুর',
            nameEn: 'Prahladpur',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.141, lng: 90.435},
          },
        ],
      },
      {
        id: 'kaliakoir',
        nameBn: 'কালিয়াকৈর',
        nameEn: 'Kaliakoir',
        unions: [
          {
            id: 'kaliakoir_safipur',
            nameBn: 'কালিয়াকৈর পৌরসভা / সফিপুর',
            nameEn: 'Kaliakoir / Safipur',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.0725, lng: 90.2195},
          },
          {
            id: 'chandra_mouchak',
            nameBn: 'চন্দ্রা / মৌচাক',
            nameEn: 'Chandra / Mouchak',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.041, lng: 90.256},
          },
          {
            id: 'fulbaria_boali',
            nameBn: 'ফুলবাড়ীয়া / বোয়ালী',
            nameEn: 'Fulbaria / Boali',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.145, lng: 90.268},
          },
          {
            id: 'atabaha_modhyapara',
            nameBn: 'আটাবহ / মধ্যপাড়া',
            nameEn: 'Atabaha / Modhyapara',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.094, lng: 90.295},
          },
          {
            id: 'dhaljora_chapair',
            nameBn: 'ঢালজোড়া / চাপাইর',
            nameEn: 'Dhaljora / Chapair',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.115, lng: 90.213},
          },
        ],
      },
      {
        id: 'kapasia',
        nameBn: 'কাপাসিয়া',
        nameEn: 'Kapasia',
        unions: [
          {
            id: 'kapasia_sadar',
            nameBn: 'কাপাসিয়া সদর',
            nameEn: 'Kapasia Sadar',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.1135, lng: 90.5695},
          },
          {
            id: 'rayed_singhashri',
            nameBn: 'রায়েদ / সিংহশ্রী',
            nameEn: 'Rayed / Singhashri',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.195, lng: 90.585},
          },
          {
            id: 'targaon_tok',
            nameBn: 'তরগাঁও / টোক',
            nameEn: 'Targaon / Tok',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.174, lng: 90.619},
          },
          {
            id: 'barishab_ghagotia',
            nameBn: 'বারিষাব / ঘাগটিয়া',
            nameEn: 'Barishab / Ghagotia',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.129, lng: 90.642},
          },
          {
            id: 'sanmania_karihata',
            nameBn: 'সন্মানিয়া / কড়িহাতা',
            nameEn: 'Sanmania / Karihata',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.069, lng: 90.578},
          },
          {
            id: 'chandpur_durgapur',
            nameBn: 'চাঁদপুর / দুর্গাপুর',
            nameEn: 'Chandpur / Durgapur',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 24.079, lng: 90.525},
          },
        ],
      },
      {
        id: 'kaliganj',
        nameBn: 'কালীগঞ্জ',
        nameEn: 'Kaliganj',
        unions: [
          {
            id: 'kaliganj_paurashava',
            nameBn: 'কালীগঞ্জ পৌরসভা',
            nameEn: 'Kaliganj Paurashava',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 23.9245, lng: 90.5625},
          },
          {
            id: 'tumulia_jamalpur',
            nameBn: 'তুমুলিয়া / জামালপুর',
            nameEn: 'Tumulia / Jamalpur',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 23.949, lng: 90.553},
          },
          {
            id: 'moktarpur_nagori',
            nameBn: 'মোক্তারপুর / নাগরী',
            nameEn: 'Moktarpur / Nagori',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 23.903, lng: 90.506},
          },
          {
            id: 'bahadursadi_jangalia',
            nameBn: 'বাহাদুরসাদী / জাঙ্গালিয়া',
            nameEn: 'Bahadursadi / Jangalia',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 23.981, lng: 90.559},
          },
          {
            id: 'baktarpur',
            nameBn: 'বক্তারপুর',
            nameEn: 'Baktarpur',
            charge: 100,
            deliveryAreaId: 'sreepur_15_plus',
            coords: {lat: 23.956, lng: 90.605},
          },
        ],
      },
    ],
  },
];

export const DEFAULT_DISTRICT_ID = 'gazipur';
export const DEFAULT_THANA_ID = 'gazipur_sadar';
export const DEFAULT_UNION_ID = 'chowrasta_bhogra';

export interface ResolvedLocationSelection {
  districtId: string;
  thanaId: string;
  unionId: string;
}

export function resolveGazipurLocation(
  selection: ResolvedLocationSelection,
): {
  district: DeliveryDistrictOption;
  thana: GazipurThanaOption;
  union: GazipurUnionOption;
} {
  const district =
    DELIVERY_DISTRICTS.find((d) => d.id === selection.districtId) ??
    DELIVERY_DISTRICTS[0];
  const thana =
    district.thanas.find((t) => t.id === selection.thanaId) ??
    district.thanas[0];
  const union =
    thana.unions.find((u) => u.id === selection.unionId) ?? thana.unions[0];
  return {district, thana, union};
}

export function formatLocationLabel(
  selection: ResolvedLocationSelection,
  lang: 'bn' | 'en',
): string {
  const {district, thana, union} = resolveGazipurLocation(selection);
  if (lang === 'bn') {
    return `${union.nameBn}, ${thana.nameBn}, ${district.nameBn}`;
  }
  return `${union.nameEn}, ${thana.nameEn}, ${district.nameEn}`;
}
