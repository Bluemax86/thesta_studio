
"use client";

import { useState, useEffect, useRef, forwardRef } from 'react';
import type { Business } from '@/lib/types';
import { cn } from '@/lib/utils';

interface DestinationMapProps {
  businesses: Business[];
  center: string; // e.g., "17.9248, -87.9626"
  onSelectBusiness: (business: Business, source: 'map') => void;
  selectedBusinessId?: string;
}

export const DestinationMap = forwardRef<HTMLIFrameElement, DestinationMapProps>(
  function DestinationMap({ businesses, center, onSelectBusiness, selectedBusinessId }, ref) {
    const [mapId] = useState(`map-${Math.random().toString(36).substr(2, 9)}`);
    const businessesRef = useRef(businesses);
    const onSelectBusinessRef = useRef(onSelectBusiness);

    const [isMapReady, setIsMapReady] = useState(false);
    const [lat, lng] = center.split(',').map(s => parseFloat(s.trim()));

    // Keep refs in sync with current props
    useEffect(() => {
      businessesRef.current = businesses;
      onSelectBusinessRef.current = onSelectBusiness;
    }, [businesses, onSelectBusiness]);

    useEffect(() => {
      const handleMessage = (event: MessageEvent) => {
        const iframeEl = (ref as React.RefObject<HTMLIFrameElement>)?.current;
        if (event.origin !== window.location.origin || event.source !== iframeEl?.contentWindow) {
          return;
        }

        if (event.data.type === 'mapReady') {
            setIsMapReady(true);
        } else if (event.data.type === 'markerClick') {
          const clickedBusiness = businessesRef.current.find(b => b.id === event.data.businessId);
          if (clickedBusiness) {
            onSelectBusinessRef.current(clickedBusiness, 'map');
          }
        }
      };

      window.addEventListener('message', handleMessage);
      return () => {
        window.removeEventListener('message', handleMessage);
      };
    }, [ref]);


    useEffect(() => {
      if (isMapReady) {
        const iframeEl = (ref as React.RefObject<HTMLIFrameElement>)?.current;
        if (iframeEl?.contentWindow) {
          iframeEl.contentWindow.postMessage({
            type: 'setMarkers',
            businesses: businesses,
            selectedBusinessId: selectedBusinessId,
          }, window.location.origin);
        }
      }
    }, [isMapReady, businesses, selectedBusinessId, ref]);
    
    useEffect(() => {
      // This effect specifically handles highlighting a marker when the selectedBusinessId changes.
      if (isMapReady) {
        const iframeEl = (ref as React.RefObject<HTMLIFrameElement>)?.current;
        if (iframeEl?.contentWindow) {
           iframeEl.contentWindow.postMessage({
            type: 'highlightMarker',
            businessId: selectedBusinessId,
          }, window.location.origin);
        }
      }
    }, [isMapReady, selectedBusinessId, ref]);

    const mapUrl = `/map-click-handler.html?lat=${lat}&lng=${lng}&zoom=15&isMultiPin=true`;

    return (
      <div className={cn("w-full bg-muted rounded-lg overflow-hidden border", "h-[70vh]", "md:aspect-auto md:h-[calc(100vh-20rem)]")}>
        <iframe
          ref={ref}
          id={mapId}
          src={mapUrl}
          width="100%"
          height="100%"
          style={{ border: 0 }}
          loading="lazy"
          title="Destination Map"
        ></iframe>
      </div>
    );
  }
);
DestinationMap.displayName = 'DestinationMap';
