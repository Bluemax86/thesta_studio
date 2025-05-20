"use client";

import React from 'react';

// This component can be expanded to include context providers,
// QueryClientProvider for react-query, etc.
export default function AppProviders({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
