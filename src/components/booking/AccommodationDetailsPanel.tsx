"use client";

import type { Accommodation } from "@/lib/types";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { X, Star, Users, MapPin } from "lucide-react";
import React, { useState } from "react";
import type { DateRange } from "react-day-picker";

interface AccommodationDetailsPanelProps {
  accommodation: Accommodation;
  onClose: () => void;
  isSheet?: boolean;
}

export function AccommodationDetailsPanel({ accommodation, onClose, isSheet = false }: AccommodationDetailsPanelProps) {
  const { toast } = useToast();
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);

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
      description: `Booked ${accommodation.name} from ${dateRange.from.toLocaleDateString()} to ${dateRange.to.toLocaleDateString()}`,
    });
    console.log("Booking details:", { accommodationId: accommodation.id, dateRange });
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
        <CardDescription className="flex items-center gap-4 pt-1">
          <span className="flex items-center gap-1"><Star className="w-4 h-4 text-yellow-500 fill-yellow-500" /> {accommodation.rating} ({accommodation.reviewsCount} reviews)</span>
          <span className="flex items-center gap-1"><Users className="w-4 h-4" /> {accommodation.maxGuests} Guests</span>
          <span className="flex items-center gap-1"><MapPin className="w-4 h-4" /> {accommodation.location}</span>
        </CardDescription>
      </CardHeader>
      
      <ScrollArea className="flex-grow">
        <CardContent className="pt-0">
          <div className="aspect-video relative rounded-lg overflow-hidden mb-4">
            <Image 
              src={accommodation.images[0]} 
              alt={`Main image of ${accommodation.name}`}
              layout="fill"
              objectFit="cover"
              data-ai-hint="accommodation detail"
            />
          </div>
          
          <h4 className="font-semibold text-lg mb-2">About this place</h4>
          <p className="text-sm text-muted-foreground mb-4">{accommodation.longDescription}</p>
          
          <Separator className="my-4" />
          
          <h4 className="font-semibold text-lg mb-3">What this place offers</h4>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 mb-4 text-sm">
            {accommodation.amenities.map((amenity) => (
              <li key={amenity.name} className="flex items-center gap-2">
                <amenity.icon className="w-5 h-5 text-accent" />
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
                disabled={(date) => date < new Date(new Date().setDate(new Date().getDate() -1)) } // Disable past dates
              />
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
