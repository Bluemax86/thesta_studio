
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { doc, getDoc, setDoc, updateDoc, deleteField, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { AvailabilityData } from '@/lib/types';
import { 
  format, 
  parse, 
  getYear, 
  getMonth, 
  startOfMonth, 
  addMonths, 
  subMonths, 
  isBefore, 
  startOfToday, 
  isValid,
  eachDayOfInterval,
  isSameDay
} from 'date-fns';
import type { DateRange, DayContentProps } from "react-day-picker";
import { Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface AvailabilityCalendarProps {
  accommodationId: string;
  ownerId: string;
}

export function AvailabilityCalendar({ accommodationId, ownerId }: AvailabilityCalendarProps) {
  const { toast } = useToast();
  const today = startOfToday();

  const [currentDisplayMonth, setCurrentDisplayMonth] = useState<Date>(startOfMonth(today));
  const [selectedRange, setSelectedRange] = useState<DateRange | undefined>(undefined);
  const [unavailableDays, setUnavailableDays] = useState<Set<string>>(new Set()); // Stores "yyyy-MM-dd"
  const [isLoading, setIsLoading] = useState(false);

  const fetchUnavailableDays = useCallback(async (monthToFetch: Date) => {
    if (!accommodationId || !ownerId) return;
    setIsLoading(true);
    
    const year = getYear(monthToFetch);
    const month = getMonth(monthToFetch) + 1; // 1-12
    const docId = `${accommodationId}_${year}-${String(month).padStart(2, '0')}`;
    
    const newUnavailable = new Set<string>();

    try {
      const docSnap = await getDoc(doc(db, 'availability', docId));
      if (docSnap.exists()) {
        const data = docSnap.data() as AvailabilityData;
        if (data.days) {
          Object.entries(data.days).forEach(([dayOfMonth, status]) => {
            if (status) { 
              const fullDateStr = `${data.year}-${String(data.month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
              if (isValid(parse(fullDateStr, 'yyyy-MM-dd', new Date()))) {
                newUnavailable.add(fullDateStr);
              }
            }
          });
        }
      }
      setUnavailableDays(newUnavailable);
    } catch (error) {
      console.error("Error fetching unavailable days:", error);
      toast({ title: "Error", description: "Could not load availability data.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [accommodationId, ownerId, toast]);

  useEffect(() => {
    fetchUnavailableDays(currentDisplayMonth);
  }, [currentDisplayMonth, fetchUnavailableDays]);

  const handleDateOperation = async (markUnavailable: boolean) => {
    if (!selectedRange || !selectedRange.from) {
      toast({ title: "No date range selected", description: "Please select a start and end date.", variant: "default" });
      return;
    }
    if (!ownerId) {
        toast({ title: "Error", description: "Owner ID is missing.", variant: "destructive" });
        return;
    }
    setIsLoading(true);

    const rangeStart = selectedRange.from;
    const rangeEnd = selectedRange.to || selectedRange.from; 

    const datesToProcess = eachDayOfInterval({ start: rangeStart, end: rangeEnd });
    const updatesByMonthDoc: Record<string, { year: number, month: number, daysToModify: Record<string, any> }> = {};

    datesToProcess.forEach(date => {
      const y = getYear(date);
      const m = getMonth(date) + 1;
      const dStr = format(date, "dd"); // Corrected format for day key
      const monthDocId = `${accommodationId}_${y}-${String(m).padStart(2, '0')}`;

      if (!updatesByMonthDoc[monthDocId]) {
        updatesByMonthDoc[monthDocId] = { year: y, month: m, daysToModify: {} };
      }
      if (markUnavailable) {
        updatesByMonthDoc[monthDocId].daysToModify[`days.${dStr}`] = "unavailable"; 
      } else {
        updatesByMonthDoc[monthDocId].daysToModify[`days.${dStr}`] = deleteField(); 
      }
    });

    try {
      const batch = writeBatch(db);
      for (const [docId, { year, month, daysToModify }] of Object.entries(updatesByMonthDoc)) {
        const availabilityDocRef = doc(db, 'availability', docId);
        const docSnap = await getDoc(availabilityDocRef); // Check existence before batching

        if (docSnap.exists()) {
          batch.update(availabilityDocRef, daysToModify);
        } else if (markUnavailable) { 
          const daysToSet: Record<string, string> = {};
          Object.entries(daysToModify).forEach(([path, value]) => {
            const dayKey = path.split('.')[1];
            if (value !== deleteField()) { 
                 daysToSet[dayKey] = value as string;
            }
          });
          if (Object.keys(daysToSet).length > 0) {
            batch.set(availabilityDocRef, {
              accommodationId,
              ownerId,
              year,
              month,
              days: daysToSet,
            });
          }
        }
      }
      await batch.commit();
      const actionText = markUnavailable ? "marked as unavailable" : "made available";
      toast({ title: "Success", description: `Selected dates have been ${actionText}.` });
      setSelectedRange(undefined); 
      await fetchUnavailableDays(currentDisplayMonth); 
    } catch (error) {
      console.error("Error updating availability:", error);
      toast({ title: "Error", description: "Could not update availability.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };
  
  const dayIsUnavailable = (day: Date): boolean => {
    return unavailableDays.has(format(day, "yyyy-MM-dd")); // Corrected format
  };

  const dayIsSelected = (day: Date): boolean => {
    if (!selectedRange?.from) return false;
    if (selectedRange.to) {
      return day >= selectedRange.from && day <= selectedRange.to;
    }
    return isSameDay(day, selectedRange.from);
  };

  const dayContent = (props: DayContentProps) => {
    const { date: day } = props; 

    if (!isValid(day)) {
      console.warn("Invalid date passed to dayContent in AvailabilityCalendar:", day);
      return <div className="relative w-full h-full flex items-center justify-center p-0.5 text-destructive">!</div>;
    }

    const isPast = isBefore(day, today);
    let dayStatusStyle = "";
    if (dayIsUnavailable(day)) {
      dayStatusStyle = "bg-destructive/30 text-destructive-foreground/80 line-through";
    }
    
    return (
      <div className={cn(
          "relative w-full h-full flex items-center justify-center rounded-sm",
          isPast && "opacity-60 cursor-not-allowed",
          dayIsSelected(day) && !dayIsUnavailable(day) && "bg-primary/20",
          dayIsSelected(day) && dayIsUnavailable(day) && "bg-destructive/50", 
          !dayIsSelected(day) && dayIsUnavailable(day) && dayStatusStyle
      )}>
        <span className="relative z-10">{format(day, "d")}</span>
      </div>
    );
  };


  return (
    <Card className="shadow-lg">
      <CardHeader>
        {/* Title is now in parent page */}
        <CardDescription>
          Select a date range on the calendar. Unavailable dates will be blocked for new bookings. 
          Dates not explicitly marked unavailable are considered available.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-6">
        <div className="flex items-center justify-center gap-2 w-full max-w-md">
          <Button variant="outline" size="icon" onClick={() => setCurrentDisplayMonth(subMonths(currentDisplayMonth, 1))} disabled={isLoading}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-lg font-semibold w-40 text-center">
            {format(currentDisplayMonth, "MMMM yyyy")}
          </span>
          <Button variant="outline" size="icon" onClick={() => setCurrentDisplayMonth(addMonths(currentDisplayMonth, 1))} disabled={isLoading}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {isLoading && !unavailableDays.size && (
          <div className="flex items-center justify-center py-10 h-full w-full">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="ml-3 text-muted-foreground">Loading availability...</p>
          </div>
        )}
        
        <Calendar
          month={currentDisplayMonth}
          onMonthChange={setCurrentDisplayMonth}
          mode="range"
          selected={selectedRange}
          onSelect={setSelectedRange}
          disabled={(date) => isBefore(date, today)}
          components={{ DayContent: dayContent }}
          numberOfMonths={1}
          className="rounded-md border shadow-md p-4"
        />
        

        <div className="w-full max-w-md space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <Label htmlFor="start-date-display" className="text-sm font-medium">Selected Start Date</Label>
                    <Input 
                        id="start-date-display" 
                        readOnly 
                        value={selectedRange?.from ? format(selectedRange.from, "PPP") : "Not selected"}
                        className="mt-1 bg-muted/30"
                    />
                </div>
                <div>
                    <Label htmlFor="end-date-display" className="text-sm font-medium">Selected End Date</Label>
                    <Input 
                        id="end-date-display" 
                        readOnly 
                        value={selectedRange?.to ? format(selectedRange.to, "PPP") : (selectedRange?.from ? format(selectedRange.from, "PPP") : "Not selected")}
                        className="mt-1 bg-muted/30"
                    />
                </div>
            </div>
           <div className="flex gap-4">
            <Button 
                onClick={() => handleDateOperation(true)} 
                disabled={isLoading || !selectedRange?.from}
                className="w-full bg-destructive hover:bg-destructive/90"
            >
                {isLoading ? <Loader2 className="animate-spin mr-2"/> : null}
                Mark Range as Unavailable
            </Button>
            <Button 
                onClick={() => handleDateOperation(false)} 
                disabled={isLoading || !selectedRange?.from}
                variant="outline"
                className="w-full"
            >
                {isLoading && <Loader2 className="animate-spin mr-2"/>}
                Make Range Available
            </Button>
           </div>
           <p className="text-xs text-muted-foreground text-center pt-2">
             Unavailable dates will be blocked for new bookings. Making them available removes the block.
           </p>
        </div>
      </CardContent>
    </Card>
  );
}
