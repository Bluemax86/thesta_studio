"use client";

import type { Business } from "@/lib/types";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  X,
  MapPin,
  Clock,
  BadgeCheck,
  Heart,
  Navigation,
  Phone,
  MessageSquare,
  Volume2,
  Pause,
  ChevronDown,
  ChevronUp,
  Video as VideoIcon,
  Images,
} from "lucide-react";
import React, { useState, useEffect, useRef } from "react";
import { InteractiveMap } from "@/components/admin/InteractiveMap";
import { ShareButton } from "../misc/ShareButton";
import {
  renderContactInfo,
  formatHours,
  isBusinessOpenNow,
  formatWeeklyHours,
  getBusinessActionLinks,
} from "@/lib/business-helpers";
import { cn } from "@/lib/utils";

interface BusinessDetailsPanelProps {
  business: Business;
  onClose: () => void;
  isSheet?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  distanceLabel?: string | null;
}

export function BusinessDetailsPanel({
  business,
  onClose,
  isSheet = false,
  isFavorite = false,
  onToggleFavorite,
  distanceLabel,
}: BusinessDetailsPanelProps) {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [showVideo, setShowVideo] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [showWeeklyHours, setShowWeeklyHours] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const safeImages =
    business.imageUrls && business.imageUrls.length > 0
      ? business.imageUrls
      : ["https://picsum.photos/600/400?data-ai-hint=business"];

  const mainImageUrl = safeImages[currentImageIndex % safeImages.length];
  const coordinates = business.contactInfo?.find((c) => c.type === "coordinates")?.value;
  const openStatus = isBusinessOpenNow(business.hoursOfOperation);
  const weeklyHours = formatWeeklyHours(business.hoursOfOperation);
  const actions = getBusinessActionLinks(business);

  useEffect(() => {
    setCurrentImageIndex(0);
    setShowVideo(false);
    setShowWeeklyHours(false);
  }, [business.id]);

  useEffect(() => {
    const stopAudio = () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current = null;
      }
      setIsAudioPlaying(false);
    };

    stopAudio();

    if (business.audioUrl) {
      const audio = new Audio(business.audioUrl);
      audioRef.current = audio;

      audio.addEventListener("play", () => setIsAudioPlaying(true));
      audio.addEventListener("pause", () => setIsAudioPlaying(false));
      audio.addEventListener("ended", () => setIsAudioPlaying(false));

      const playTimeout = setTimeout(() => {
        audio.play().catch((error) => {
          setIsAudioPlaying(false);
          console.warn("Audio autoplay was blocked by the browser:", error);
        });
      }, 300);

      return () => {
        clearTimeout(playTimeout);
        stopAudio();
      };
    }

    return stopAudio;
  }, [business]);

  const toggleAudio = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isAudioPlaying) {
      audio.pause();
    } else {
      audio.play().catch((error) => {
        console.warn("Unable to play audio:", error);
      });
    }
  };

  const handleToggleVideo = (nextShowVideo: boolean) => {
    setShowVideo(nextShowVideo);
    if (nextShowVideo && audioRef.current && isAudioPlaying) {
      audioRef.current.pause();
    }
  };

  const getShareUrl = () => {
    if (typeof window === "undefined") return "";
    const slug = business.placeName.toLowerCase().replace(/\s+/g, "-");
    return `${window.location.origin}/destination/${slug}?business=${business.id}`;
  };

  return (
    <Card className="shadow-xl h-full flex flex-col border-l">
      <CardHeader className="relative pb-3">
        {!isSheet && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-4 right-4 z-10"
            onClick={onClose}
            aria-label="Close details panel"
          >
            <X className="h-5 w-5" />
          </Button>
        )}
        <div className={cn("flex items-start justify-between gap-2", !isSheet && "pr-10")}>
          <div className="flex items-center gap-2 min-w-0">
            <CardTitle className="text-2xl leading-tight">{business.name}</CardTitle>
            {business.verified && (
              <BadgeCheck
                className="w-6 h-6 text-green-600 fill-green-50 shrink-0"
                aria-label="Verified Business"
              />
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onToggleFavorite && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleFavorite}
                aria-label={isFavorite ? "Remove from saved" : "Save business"}
              >
                <Heart
                  className={cn(
                    "h-5 w-5 transition-colors",
                    isFavorite ? "fill-red-500 text-red-500" : "text-muted-foreground"
                  )}
                />
              </Button>
            )}
            <ShareButton
              title={business.name}
              text={`Check out ${business.name} at ${business.placeName}!`}
              url={getShareUrl()}
            />
          </div>
        </div>
        <CardDescription className="flex items-center flex-wrap gap-2 pt-1">
          <span className="capitalize">{business.type.join(", ")}</span>
          {openStatus.status !== "unknown" && (
            <Badge
              variant={openStatus.status === "open" ? "default" : "secondary"}
              className={cn(
                openStatus.status === "open"
                  ? "bg-emerald-600 text-white hover:bg-emerald-600"
                  : "text-muted-foreground"
              )}
            >
              {openStatus.label}
            </Badge>
          )}
          {distanceLabel && (
            <Badge variant="outline" className="text-xs font-normal">
              {distanceLabel} away
            </Badge>
          )}
        </CardDescription>

        {(actions.directionsUrl || actions.whatsappHref || actions.phoneHref || business.audioUrl) && (
          <div className="flex flex-wrap gap-2 pt-3">
            {actions.directionsUrl && (
              <Button size="sm" asChild>
                <a href={actions.directionsUrl} target="_blank" rel="noopener noreferrer">
                  <Navigation className="mr-1.5 h-4 w-4" />
                  Directions
                </a>
              </Button>
            )}
            {actions.whatsappHref && (
              <Button size="sm" variant="secondary" asChild>
                <a href={actions.whatsappHref} target="_blank" rel="noopener noreferrer">
                  <MessageSquare className="mr-1.5 h-4 w-4" />
                  WhatsApp
                </a>
              </Button>
            )}
            {actions.phoneHref && (
              <Button size="sm" variant="outline" asChild>
                <a href={actions.phoneHref}>
                  <Phone className="mr-1.5 h-4 w-4" />
                  Call
                </a>
              </Button>
            )}
            {business.audioUrl && (
              <Button size="sm" variant="outline" onClick={toggleAudio}>
                {isAudioPlaying ? (
                  <>
                    <Pause className="mr-1.5 h-4 w-4" />
                    Pause Audio
                  </>
                ) : (
                  <>
                    <Volume2 className="mr-1.5 h-4 w-4" />
                    Listen
                  </>
                )}
              </Button>
            )}
          </div>
        )}
      </CardHeader>

      <ScrollArea className="flex-grow">
        <CardContent className="pt-0">
          {business.videoUrl && (
            <div className="flex gap-2 mb-2">
              <Button
                type="button"
                size="sm"
                variant={!showVideo ? "default" : "outline"}
                onClick={() => handleToggleVideo(false)}
              >
                <Images className="mr-1.5 h-4 w-4" />
                Photos
              </Button>
              <Button
                type="button"
                size="sm"
                variant={showVideo ? "default" : "outline"}
                onClick={() => handleToggleVideo(true)}
              >
                <VideoIcon className="mr-1.5 h-4 w-4" />
                Promo Video
              </Button>
            </div>
          )}

          <div className="aspect-video relative rounded-lg overflow-hidden mb-2 bg-black/5">
            {showVideo && business.videoUrl ? (
              <video
                key={business.videoUrl}
                src={business.videoUrl}
                controls
                autoPlay
                loop
                playsInline
                className="w-full h-full object-cover bg-black"
              />
            ) : (
              mainImageUrl && (
                <Image
                  src={mainImageUrl}
                  alt={`Main image of ${business.name}`}
                  fill
                  style={{ objectFit: "cover" }}
                  data-ai-hint="business interior"
                  unoptimized={true}
                />
              )
            )}
          </div>

          {!showVideo && safeImages.length > 1 && (
            <div className="mb-4">
              <ScrollArea className="w-full whitespace-nowrap rounded-md">
                <div className="flex space-x-2 p-1">
                  {safeImages.map((imgStr, index) => (
                    <button
                      key={index}
                      type="button"
                      className={`w-24 h-16 relative rounded-md overflow-hidden shrink-0 group focus:outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring ${
                        index === currentImageIndex % safeImages.length
                          ? "ring-2 ring-primary"
                          : "ring-1 ring-border hover:ring-primary/70"
                      }`}
                      onClick={() => setCurrentImageIndex(index)}
                      aria-label={`View image ${index + 1} of ${safeImages.length}`}
                    >
                      {imgStr && (
                        <Image
                          src={imgStr}
                          alt={`${business.name} thumbnail ${index + 1}`}
                          fill
                          style={{ objectFit: "cover" }}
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
          <p className="text-sm text-muted-foreground mb-4 whitespace-pre-line">
            {business.description}
          </p>

          {(business.hoursOfOperation ||
            (business.contactInfo && business.contactInfo.length > 0)) && (
            <>
              <Separator className="my-4" />
              <div className="space-y-3">
                {business.hoursOfOperation && (
                  <div>
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center">
                        <Clock className="w-4 h-4 mr-3 flex-shrink-0 text-muted-foreground" />
                        <span>{formatHours(business.hoursOfOperation, "today")}</span>
                      </div>
                      {weeklyHours.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowWeeklyHours((prev) => !prev)}
                          className="inline-flex items-center text-xs font-medium text-primary hover:underline"
                        >
                          Weekly hours
                          {showWeeklyHours ? (
                            <ChevronUp className="ml-1 h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="ml-1 h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                    {showWeeklyHours && weeklyHours.length > 0 && (
                      <div className="mt-2 ml-7 space-y-1 rounded-md bg-muted/50 p-2.5 text-xs">
                        {weeklyHours.map((item) => (
                          <div
                            key={item.day}
                            className={cn(
                              "flex justify-between",
                              item.isToday
                                ? "font-semibold text-foreground"
                                : "text-muted-foreground"
                            )}
                          >
                            <span>{item.day}</span>
                            <span>{item.label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {business.contactInfo &&
                  business.contactInfo.map((contact) =>
                    renderContactInfo(contact, {
                      hideCoordinates: true,
                      iconClassName: "w-4 h-4 mr-3 flex-shrink-0",
                      textClassName: "flex items-center text-muted-foreground text-sm",
                    })
                  )}
              </div>
            </>
          )}

          <Separator className="my-4" />

          <div className="mt-4">
            <h4 className="font-semibold text-lg mb-3">Location</h4>
            {coordinates ? (
              <InteractiveMap
                initialCoordinates={coordinates}
                onCoordinatesChange={() => {}}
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
