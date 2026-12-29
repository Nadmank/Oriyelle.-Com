import {useCallback, useEffect, useState} from 'react';

const WISHLIST_STORAGE_KEY = 'oriyelle_wishlist_v1';

function readWishlistIds(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    const raw = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

export function useWishlist() {
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readWishlistIds(),
  );

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          WISHLIST_STORAGE_KEY,
          JSON.stringify(wishlistIds),
        );
      }
    } catch {
      // Ignore storage quota or private-mode errors safely
    }
  }, [wishlistIds]);

  const isWishlisted = useCallback(
    (id: string) => wishlistIds.includes(id),
    [wishlistIds],
  );

  const toggleWishlist = useCallback((id: string) => {
    setWishlistIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  return {wishlistIds, isWishlisted, toggleWishlist};
}
