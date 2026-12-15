
"use client";

import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MapPin } from "lucide-react";

interface InteractiveMapProps {
  onCoordinatesChange: (coords: { lat: number; lng: number }) => void;
  initialCoordinates?: string; // e.g., "17.9248, -87.9626"
  isDisplayOnly?: boolean;
  pinColor?: string; // Add pinColor to props
}

export function InteractiveMap({ onCoordinatesChange, initialCoordinates, isDisplayOnly = false, pinColor }: InteractiveMapProps) {
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 17.9248, lng: -87.9626 }); // Default to Belize
  const [inputValue, setInputValue] = useState(initialCoordinates || "17.9248, -87.9626");
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [mapId] = useState(`map-${Math.random().toString(36).substr(2, 9)}`);
  const [isMapReady, setIsMapReady] = useState(false);

  // Effect to update map when it's ready or coordinates change
  useEffect(() => {
    if (isMapReady && initialCoordinates) {
        const parts = initialCoordinates.split(',').map(s => parseFloat(s.trim()));
        if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
            const newCoords = { lat: parts[0], lng: parts[1] };
            setCoords(newCoords);
            setInputValue(initialCoordinates);
            if (iframeRef.current?.contentWindow) {
                iframeRef.current.contentWindow.postMessage({
                    type: 'setCenter',
                    ...newCoords,
                }, window.location.origin);
            }
        }
    }
  }, [isMapReady, initialCoordinates]);


  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // Basic security check
      if (event.origin !== window.location.origin) {
          return;
      }
      if (event.source !== iframeRef.current?.contentWindow) return;

      if (event.data.type === 'mapReady') {
          setIsMapReady(true);
      } else if (event.data.type === 'mapClick' && !isDisplayOnly) {
        const { lat, lng } = event.data;
        const newCoords = { lat: parseFloat(lat.toFixed(6)), lng: parseFloat(lng.toFixed(6)) };
        setCoords(newCoords);
        setInputValue(`${newCoords.lat}, ${newCoords.lng}`);
        onCoordinatesChange(newCoords);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [onCoordinatesChange, isDisplayOnly]);
  
  const updateMapFromInput = () => {
    const parts = inputValue.split(',').map(s => parseFloat(s.trim()));
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        const newCoords = { lat: parts[0], lng: parts[1] };
        setCoords(newCoords);
        if (iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage({
              type: 'setCenter',
              ...newCoords,
          }, window.location.origin);
        }
        onCoordinatesChange(newCoords);
    } else {
        alert("Invalid format. Please use 'latitude, longitude' (e.g., 17.9248, -87.9626)");
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value);
  };


  let mapUrl = `/map-click-handler.html?lat=${coords.lat}&lng=${coords.lng}&zoom=15&isDisplayOnly=${isDisplayOnly}`;
  if (isDisplayOnly && pinColor) {
      mapUrl += `&pinColor=${encodeURIComponent(pinColor)}`;
  }


  return (
    <Card>
       {!isDisplayOnly && (
         <CardHeader>
            <CardTitle>Location</CardTitle>
            <CardDescription>
                Click the map to set a pin or enter coordinates manually.
            </CardDescription>
        </CardHeader>
       )}
      <CardContent className="space-y-4 pt-6">
        <div className="aspect-square w-full bg-muted rounded-lg overflow-hidden border">
          <iframe
            ref={iframeRef}
            id={mapId}
            src={mapUrl}
            width="100%"
            height="100%"
            style={{ border: 0 }}
            loading="lazy"
            title="Interactive Location Map"
          ></iframe>
        </div>
        {!isDisplayOnly && (
            <div className="space-y-2">
                <Label htmlFor="coords-input">Coordinates (Lat, Lng)</Label>
                <div className="flex gap-2">
                    <Input
                        id="coords-input"
                        value={inputValue}
                        onChange={handleInputChange}
                        placeholder="e.g., 17.9248, -87.9626"
                    />
                    <Button type="button" onClick={updateMapFromInput}>
                        <MapPin className="mr-2 h-4 w-4" /> Update Map
                    </Button>
                </div>
            </div>
        )}
      </CardContent>
    </Card>
  );
}
