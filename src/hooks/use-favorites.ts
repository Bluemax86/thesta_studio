"use client";

import { useState, useEffect, useCallback } from 'react';

const FAVORITES_STORAGE_KEY = 'thesta:favorite-businesses';

export function useFavorites() {
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setFavoriteIds(new Set(parsed.filter((id): id is string => typeof id === 'string')));
        }
      }
    } catch {
      // Ignore storage read errors in restricted browsing contexts
    }
  }, []);

  const toggleFavorite = useCallback((businessId: string) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(businessId)) {
        next.delete(businessId);
      } else {
        next.add(businessId);
      }
      try {
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(Array.from(next)));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  const isFavorite = useCallback(
    (businessId: string) => favoriteIds.has(businessId),
    [favoriteIds]
  );

  return { favoriteIds, toggleFavorite, isFavorite };
}
