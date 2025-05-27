
"use client";

import type { Accommodation } from "@/lib/types";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription as ShadCardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { X, Star, Users, MapPin, Leaf } from "lucide-react"; // Added Leaf for default icon
import React, { useState } from "react";
import type { DateRange } from "react-day-picker";
import { format, isBefore, startOfToday } from "date-fns";
import { mapStoredAmenities } from "@/lib/amenity-icons"; // Import the mapping function

interface AccommodationDetailsPanelProps {
  accommodation: Accommodation;
  onClose: () => void;
  isSheet?: boolean;
}

// Helper to parse image URL and attempt to get data-ai-hint if it's a placeholder URL
const parseImageParts = (urlWithHint: string = '') => {
  if (!urlWithHint) return { src: 'https://placehold.co/600x400.png', hint: 'placeholder image' };
  const src = urlWithHint.split('?')[0];
  let hint = 'accommodation image'; // Default hint
  try {
    const urlObj = new URL(urlWithHint); // Use original URL to parse params
    const hintParam = urlObj.searchParams.get('data-ai-hint');
    if (hintParam) {
        hint = hintParam.split(' ').slice(0, 2).join(' ');
    }
  } catch (e) {
    // If it's not a valid URL (e.g., a Firebase Storage URL), this will fail, which is fine.
    // We keep the default hint in this case.
  }
  return { src, hint };
};

export function AccommodationDetailsPanel({ accommodation, onClose, isSheet = false }: AccommodationDetailsPanelProps) {
  const { toast } = useToast();
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  const handleBooking = () => {
    if (!dateRange || !dateRange.from || !dateRange.to) {
      toast({
        title: "Select Dates",
        description: "Please select a check-in and check-out date.",
        variant: "destructive",
      });
      return;
    }
    toast({
      title: "Booking Simulated",
      description: `Booked ${accommodation.name} from ${format(dateRange.from, "PPP")} to ${format(dateRange.to, "PPP")}`,
    });
    console.log("Booking details:", { accommodationId: accommodation.id, dateRange });
  };

  // Ensure accommodation.images exists and has items before trying to access currentImageIndex
  const safeImages = accommodation.images && accommodation.images.length > 0 ? accommodation.images : ["https://placehold.co/600x400.png?data-ai-hint=default image"];
  const mainImageParts = parseImageParts(safeImages[currentImageIndex % safeImages.length]); // Use modulo to prevent out of bounds
  const today = startOfToday();

  const modifiers = {
    ...(dateRange?.from && { checkIn: dateRange.from }),
    ...(dateRange?.to && { checkOut: dateRange.to }),
  };

  const modifiersStyles = {
    checkIn: { 
      backgroundColor: 'hsl(var(--accent) / 0.4)', 
      color: 'hsl(var(--accent-foreground))',
      borderTopLeftRadius: 'var(--radius)',
      borderBottomLeftRadius: 'var(--radius)',
      borderTopRightRadius: dateRange?.from && dateRange?.to && dateRange.from.getTime() === dateRange.to.getTime() ? 'var(--radius)' : '0px',
      borderBottomRightRadius: dateRange?.from && dateRange?.to && dateRange.from.getTime() === dateRange.to.getTime() ? 'var(--radius)' : '0px',
    },
    checkOut: { 
      backgroundColor: 'hsl(var(--destructive) / 0.4)', 
      color: 'hsl(var(--destructive))', 
      borderTopRightRadius: 'var(--radius)',
      borderBottomRightRadius: 'var(--radius)',
      borderTopLeftRadius: dateRange?.from && dateRange?.to && dateRange.from.getTime() === dateRange.to.getTime() ? 'var(--radius)' : '0px',
      borderBottomLeftRadius: dateRange?.from && dateRange?.to && dateRange.from.getTime() === dateRange.to.getTime() ? 'var(--radius)' : '0px',
    },
    today: { 
      backgroundColor: 'hsl(var(--muted) / 0.6)',
      color: 'hsl(var(--muted-foreground))',
      fontWeight: '500',
    },
  };
  
  // Map stored amenity names to Amenity objects with icons, client-side
  const amenitiesWithIcons = accommodation.amenities ? mapStoredAmenities(accommodation.amenities) : [];

  return (
    <Card className="shadow-xl h-full flex flex-col">
      <CardHeader className="relative">
        {!isSheet && (
          <Button variant="ghost" size="icon" className="absolute top-4 right-4" onClick={onClose} aria-label="Close details panel">
            <X className="h-5 w-5" />
          </Button>
        )}
        <CardTitle className="text-2xl pr-10">{accommodation.name}</CardTitle>
        <ShadCardDescription className="flex items-center flex-wrap gap-x-4 gap-y-1 pt-1">
          <span className="flex items-center gap-1"><Star className="w-4 h-4 text-yellow-500 fill-yellow-500" /> {accommodation.rating} ({accommodation.reviewsCount} reviews)</span>
          <span className="flex items-center gap-1"><Users className="w-4 h-4" /> {accommodation.maxGuests} Guests</span>
          <span className="flex items-center gap-1"><MapPin className="w-4 h-4" /> {accommodation.location}</span>
        </ShadCardDescription>
      </CardHeader>
      
      <ScrollArea className="flex-grow">
        <CardContent className="pt-0">
          <div className="aspect-video relative rounded-lg overflow-hidden mb-2">
            <Image 
              src={mainImageParts.src}
              alt={`Main image of ${accommodation.name} ${currentImageIndex + 1}`}
              layout="fill"
              objectFit="cover"
              data-ai-hint={mainImageParts.hint}
            />
          </div>

          {safeImages.length > 1 && (
            <div className="mb-4">
              <ScrollArea className="w-full whitespace-nowrap rounded-md">
                <div className="flex space-x-2 p-1">
                  {safeImages.map((imgStr, index) => {
                    const thumbParts = parseImageParts(imgStr);
                    return (
                      <button
                        key={index}
                        type="button"
                        className={`w-24 h-16 relative rounded-md overflow-hidden shrink-0 group focus:outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring ${
                          index === (currentImageIndex % safeImages.length) ? 'ring-2 ring-primary' : 'ring-1 ring-border hover:ring-primary/70'
                        }`}
                        onClick={() => setCurrentImageIndex(index)}
                        aria-label={`View image ${index + 1} of ${safeImages.length}`}
                      >
                        <Image
                          src={thumbParts.src}
                          alt={`${accommodation.name} thumbnail ${index + 1}`}
                          layout="fill"
                          objectFit="cover"
                          data-ai-hint={thumbParts.hint}
                          className="transition-transform duration-150 ease-in-out group-hover:scale-105"
                        />
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            </div>
          )}
          
          <h4 className="font-semibold text-lg mb-2 mt-4">About this place</h4>
          <p className="text-sm text-muted-foreground mb-4">{accommodation.description}</p>
          
          <Separator className="my-4" />
          
          <h4 className="font-semibold text-lg mb-3">What this place offers</h4>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 mb-4 text-sm">
            {amenitiesWithIcons.map((amenity) => (
              <li key={amenity.name} className="flex items-center gap-2">
                <amenity.icon className="w-5 h-5 text-primary" /> 
                <span>{amenity.name}</span>
              </li>
            ))}
          </ul>
          
          <Separator className="my-4" />

          <h4 className="font-semibold text-lg mb-3">Select your dates</h4>
          <div className="flex justify-center rounded-md border">
             <Calendar
                mode="range"
                selected={dateRange}
                onSelect={setDateRange}
                numberOfMonths={1}
                disabled={(date) => isBefore(date, today) || date.getTime() === today.getTime()}
                modifiers={modifiers}
                modifiersStyles={modifiersStyles}
              />
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4">
            <div>
              <Label htmlFor="checkin-date" className="text-sm font-medium">Check-in Date</Label>
              <Input
                id="checkin-date"
                type="text"
                readOnly
                value={dateRange?.from ? format(dateRange.from, "PPP") : ""}
                placeholder="Select on calendar"
                className="mt-1 bg-muted/20 cursor-default"
                aria-label="Selected check-in date"
              />
            </div>
            <div>
              <Label htmlFor="checkout-date" className="text-sm font-medium">Check-out Date</Label>
              <Input
                id="checkout-date"
                type="text"
                readOnly
                value={dateRange?.to ? format(dateRange.to, "PPP") : ""}
                placeholder="Select on calendar"
                className="mt-1 bg-muted/20 cursor-default"
                aria-label="Selected check-out date"
              />
            </div>
          </div>
        </CardContent>
      </ScrollArea>
      
      <CardFooter className="flex-col items-stretch gap-3 pt-4 border-t">
        <div className="flex justify-between items-center">
          <p className="text-xl font-bold text-accent">${accommodation.pricePerNight} <span className="text-sm font-normal text-muted-foreground">/ night</span></p>
        </div>
        <Button size="lg" className="w-full" onClick={handleBooking} disabled={!dateRange?.from || !dateRange?.to}>
          Book Now
        </Button>
      </CardFooter>
    </Card>
  );
}
