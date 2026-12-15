
"use client";

import type { Business, HoursOfOperation } from "@/lib/types";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { X, MapPin, Clock, Mail, Phone, MessageSquare, Facebook, Globe, BadgeCheck } from "lucide-react";
import React, { useState, useEffect, useRef } from "react";
import { InteractiveMap } from "@/components/admin/InteractiveMap";
import { format } from 'date-fns';
import { ShareButton } from "../misc/ShareButton";

interface BusinessDetailsPanelProps {
  business: Business;
  onClose: () => void;
  isSheet?: boolean;
}

const contactIconMap: { [key: string]: React.ElementType } = {
  email: Mail,
  phone: Phone,
  whatsapp: MessageSquare,
  facebook: Facebook,
  website: Globe,
  coordinates: MapPin,
};

function renderContactInfo(contact: { type: string, value: string }) {
    if (!contact || typeof contact.type !== 'string' || typeof contact.value !== 'string') {
        return null; 
    }

    const Icon = contactIconMap[contact.type.toLowerCase()] || Globe;
    let link = contact.value;
    if (contact.type === 'email') {
        link = `mailto:${contact.value}`;
    } else if (contact.type === 'phone') {
        link = `tel:${contact.value}`;
    } else if (contact.type === 'whatsapp') {
        link = `https://wa.me/${contact.value.replace(/[^0-9]/g, '')}`;
    } else if (contact.type === 'facebook' && !contact.value.startsWith('http')) {
        link = `https://facebook.com/${contact.value}`;
    } else if (contact.type === 'coordinates') {
        return null; // We display coordinates on the map
    } else if (!contact.value.startsWith('http')) {
        link = `https://${contact.value}`;
    }


    return (
        <div key={`${contact.type}-${contact.value}`} className="flex items-center text-muted-foreground text-sm">
            <Icon className="w-4 h-4 mr-3 flex-shrink-0" />
            <a href={link} target="_blank" rel="noopener noreferrer" className="hover:underline break-all">
                {contact.value}
            </a>
        </div>
    );
}

function formatHours(hours?: HoursOfOperation): string {
    if (!hours) return 'Not available';

    switch (hours.mode) {
        case 'appointment': return 'By Appointment Only';
        case 'open_door': return 'Open if door is open';
        case 'variable': return 'Variable Hours';
        case 'closed': return 'Closed Today';
        case 'daily': {
            const today = new Date().toLocaleString('en-US', { weekday: 'long' }).toLowerCase();
            const todayHours = hours.days[today as keyof typeof hours.days];

            if (!todayHours || !todayHours.enabled) {
                return 'Closed Today';
            }

            const formatTime = (time: string) => {
                const [h, m] = time.split(':');
                const date = new Date();
                date.setHours(parseInt(h, 10), parseInt(m, 10));
                return format(date, 'h:mm a');
            };
            
            return `${formatTime(todayHours.start)} - ${formatTime(todayHours.end)}`;
        }
        default: return 'Not available';
    }
}


export function BusinessDetailsPanel({ business, onClose, isSheet = false }: BusinessDetailsPanelProps) {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const safeImages = business.imageUrls && business.imageUrls.length > 0
    ? business.imageUrls
    : ["https://picsum.photos/600/400?data-ai-hint=business"];

  const mainImageUrl = safeImages[currentImageIndex % safeImages.length];
  const coordinates = business.contactInfo?.find(c => c.type === 'coordinates')?.value;
  
  useEffect(() => {
    // Stop any previously playing audio when the business changes or the component unmounts
    const stopAudio = () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current = null;
      }
    };
    
    stopAudio();

    // If there's an audio URL, create a new Audio object and play it
    if (business.audioUrl) {
      const audio = new Audio(business.audioUrl);
      audioRef.current = audio;
      
      // Delay play slightly to ensure the panel transition completes
      const playTimeout = setTimeout(() => {
        audio.play().catch(error => {
          // Autoplay can be blocked by browsers, log this for debugging
          console.warn("Audio autoplay was blocked by the browser:", error);
        });
      }, 300); // 300ms delay

      return () => {
        clearTimeout(playTimeout);
        stopAudio();
      };
    }
    
    // Cleanup function for when the component unmounts
    return stopAudio;

  }, [business]); // This effect re-runs whenever the 'business' prop changes

  const getShareUrl = () => {
      if (typeof window === 'undefined') return '';
      const slug = business.placeName.toLowerCase().replace(/\s+/g, '-');
      return `${window.location.origin}/destination/${slug}?business=${business.id}`;
  };


  return (
    <Card className="shadow-xl h-full flex flex-col border-l">
      <CardHeader className="relative">
        {!isSheet && (
          <Button variant="ghost" size="icon" className="absolute top-4 right-4 z-10" onClick={onClose} aria-label="Close details panel">
            <X className="h-5 w-5" />
          </Button>
        )}
        <div className="flex items-center justify-between pr-10">
          <div className="flex items-center gap-2">
            <CardTitle className="text-2xl">{business.name}</CardTitle>
            {business.verified && (
              <BadgeCheck className="w-6 h-6 text-green-600 fill-green-50" aria-label="Verified Business" />
            )}
          </div>
           <ShareButton 
              title={business.name}
              text={`Check out ${business.name} at ${business.placeName}!`}
              url={getShareUrl()}
            />
        </div>
        <CardDescription className="flex items-center flex-wrap gap-x-4 gap-y-1 pt-1 capitalize">
           {business.type.join(', ')}
        </CardDescription>
      </CardHeader>

      <ScrollArea className="flex-grow">
        <CardContent className="pt-0">
          <div className="aspect-video relative rounded-lg overflow-hidden mb-2">
            {mainImageUrl && (
              <Image
                src={mainImageUrl}
                alt={`Main image of ${business.name}`}
                fill
                style={{ objectFit: 'cover' }}
                data-ai-hint="business interior"
                unoptimized={true}
              />
            )}
          </div>

          {safeImages.length > 1 && (
            <div className="mb-4">
              <ScrollArea className="w-full whitespace-nowrap rounded-md">
                <div className="flex space-x-2 p-1">
                  {safeImages.map((imgStr, index) => (
                      <button
                        key={index}
                        type="button"
                        className={`w-24 h-16 relative rounded-md overflow-hidden shrink-0 group focus:outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring ${
                          index === (currentImageIndex % safeImages.length) ? 'ring-2 ring-primary' : 'ring-1 ring-border hover:ring-primary/70'
                        }`}
                        onClick={() => setCurrentImageIndex(index)}
                        aria-label={`View image ${index + 1} of ${safeImages.length}`}
                      >
                        {imgStr && (
                          <Image
                            src={imgStr}
                            alt={`${business.name} thumbnail ${index + 1}`}
                            fill
                            style={{ objectFit: 'cover' }} 
                            data-ai-hint="business photo"
                            className="transition-transform duration-150 ease-in-out group-hover:scale-105"
                            unoptimized={true}
                          />
                        )}
                      </button>
                    ))}
                </div>
              </ScrollArea>
            </div>
          )}

          <h4 className="font-semibold text-lg mb-2 mt-4">About this business</h4>
          <p className="text-sm text-muted-foreground mb-4">{business.description}</p>
          
          {(business.hoursOfOperation || (business.contactInfo && business.contactInfo.length > 0)) && (
            <>
              <Separator className="my-4" />
              <div className="space-y-3">
                {business.hoursOfOperation && (
                   <div className="flex items-center text-sm">
                      <Clock className="w-4 h-4 mr-3 flex-shrink-0 text-muted-foreground" />
                      <span>{formatHours(business.hoursOfOperation)}</span>
                   </div>
                )}
                 {business.contactInfo && business.contactInfo.map(contact => renderContactInfo(contact))}
              </div>
            </>
          )}


          <Separator className="my-4" />
          
          <div className="mt-4">
            <h4 className="font-semibold text-lg mb-3">Location</h4>
             {coordinates ? (
                <InteractiveMap 
                    initialCoordinates={coordinates} 
                    onCoordinatesChange={() => {}} // No-op for display only
                    isDisplayOnly={true} 
                    pinColor={business.pinColor}
                />
            ) : (
                <div className="flex items-center text-sm text-muted-foreground">
                    <MapPin className="w-4 h-4 mr-3" />
                    <span>{business.placeName}</span>
                </div>
            )}
          </div>
        </CardContent>
      </ScrollArea>
    </Card>
  );
}
