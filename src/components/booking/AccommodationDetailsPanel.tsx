
"use client";

import type { Accommodation } from "@/lib/types";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { X, Star, Users, MapPin } from "lucide-react";
import React, { useState } from "react";
import type { DateRange } from "react-day-picker";
import { format, isBefore, startOfToday } from "date-fns";

interface AccommodationDetailsPanelProps {
  accommodation: Accommodation;
  onClose: () => void;
  isSheet?: boolean;
}

// Helper to parse image URL and hint from mock data structure
const parseImageParts = (urlWithHint: string = '') => {
  if (!urlWithHint) return { src: 'https://placehold.co/600x400.png', hint: 'placeholder image' };
  const parts = urlWithHint.split('?');
  const src = parts[0];
  let hint = 'accommodation image'; // Default hint
  if (parts.length > 1) {
    const params = new URLSearchParams(parts[1]);
    hint = params.get('data-ai-hint') || hint;
  }
  // Ensure hint is at most two words
  hint = hint.split(' ').slice(0, 2).join(' ');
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
    // TODO: Implement actual booking logic
    toast({
      title: "Booking Simulated",
      description: `Booked ${accommodation.name} from ${format(dateRange.from, "PPP")} to ${format(dateRange.to, "PPP")}`,
    });
    console.log("Booking details:", { accommodationId: accommodation.id, dateRange });
  };

  const mainImageParts = parseImageParts(accommodation.images[currentImageIndex]);
  const today = startOfToday();

  const modifiers = {
    ...(dateRange?.from && { checkIn: dateRange.from }),
    ...(dateRange?.to && { checkOut: dateRange.to }),
    // 'today' modifier is handled by DayPicker by default, style override below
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
      // color: 'hsl(var(--destructive-foreground))', // Destructive foreground might be too light on a light bg
      color: 'hsl(var(--destructive))', // Use destructive color for text for better contrast on light bg
      borderTopRightRadius: 'var(--radius)',
      borderBottomRightRadius: 'var(--radius)',
      borderTopLeftRadius: dateRange?.from && dateRange?.to && dateRange.from.getTime() === dateRange.to.getTime() ? 'var(--radius)' : '0px',
      borderBottomLeftRadius: dateRange?.from && dateRange?.to && dateRange.from.getTime() === dateRange.to.getTime() ? 'var(--radius)' : '0px',
    },
    today: { // Style for today's date, different from selected
      backgroundColor: 'hsl(var(--muted) / 0.6)',
      color: 'hsl(var(--muted-foreground))',
      fontWeight: '500',
    },
    // day_range_middle by default uses bg-accent, which is now Sandy Yellow. This is fine.
  };
  
  return (
    <Card className="shadow-xl h-full flex flex-col">
      <CardHeader className="relative">
        {!isSheet && (
          <Button variant="ghost" size="icon" className="absolute top-4 right-4" onClick={onClose} aria-label="Close details panel">
            <X className="h-5 w-5" />
          </Button>
        )}
        <CardTitle className="text-2xl pr-10">{accommodation.name}</CardTitle>
        <CardDescription className="flex items-center flex-wrap gap-x-4 gap-y-1 pt-1">
          <span className="flex items-center gap-1"><Star className="w-4 h-4 text-yellow-500 fill-yellow-500" /> {accommodation.rating} ({accommodation.reviewsCount} reviews)</span>
          <span className="flex items-center gap-1"><Users className="w-4 h-4" /> {accommodation.maxGuests} Guests</span>
          <span className="flex items-center gap-1"><MapPin className="w-4 h-4" /> {accommodation.location}</span>
        </CardDescription>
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

          {accommodation.images.length > 1 && (
            <div className="mb-4">
              <ScrollArea className="w-full whitespace-nowrap rounded-md">
                <div className="flex space-x-2 p-1">
                  {accommodation.images.map((imgStr, index) => {
                    const thumbParts = parseImageParts(imgStr);
                    return (
                      <button
                        key={index}
                        type="button"
                        className={`w-24 h-16 relative rounded-md overflow-hidden shrink-0 group focus:outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring ${
                          index === currentImageIndex ? 'ring-2 ring-primary' : 'ring-1 ring-border hover:ring-primary/70'
                        }`}
                        onClick={() => setCurrentImageIndex(index)}
                        aria-label={`View image ${index + 1} of ${accommodation.images.length}`}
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
          <p className="text-sm text-muted-foreground mb-4">{accommodation.longDescription}</p>
          
          <Separator className="my-4" />
          
          <h4 className="font-semibold text-lg mb-3">What this place offers</h4>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 mb-4 text-sm">
            {accommodation.amenities.map((amenity) => (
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
                disabled={(date) => isBefore(date, today) || date.getTime() === today.getTime()} // Disable today and all past dates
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
          <p className="text-xl font-bold text-primary">${accommodation.pricePerNight} <span className="text-sm font-normal text-muted-foreground">/ night</span></p>
        </div>
        <Button size="lg" className="w-full" onClick={handleBooking} disabled={!dateRange?.from || !dateRange?.to}>
          Book Now
        </Button>
      </CardFooter>
    </Card>
  );
}
