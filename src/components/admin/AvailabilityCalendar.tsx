
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { doc, getDoc, setDoc, updateDoc, FieldValue, deleteField } from 'firebase/firestore';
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
  isSameDay, 
  isBefore, 
  startOfToday, 
  isValid,
  eachDayOfInterval,
  endOfMonth
} from 'date-fns';
import type { DateRange } from "react-day-picker";
import { Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface AvailabilityCalendarProps {
  accommodationId: string;
  ownerId: string;
}

export function AvailabilityCalendar({ accommodationId, ownerId }: AvailabilityCalendarProps) {
  const { toast } = useToast();
  const today = startOfToday();

  const [currentDisplayMonth, setCurrentDisplayMonth] = useState<Date>(startOfMonth(today));
  const [selectedRange, setSelectedRange] = useState<DateRange | undefined>(undefined);
  const [unavailableDays, setUnavailableDays] = useState<Set<string>>(new Set()); // Stores "YYYY-MM-DD"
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
            // Assuming any entry in `days` means it's unavailable for some reason
            if (status) { // Check if status is truthy (e.g., "unavailable", "maintenance")
              const fullDateStr = `${data.year}-${String(data.month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
              if (isValid(parse(fullDateStr, 'yyyy-MM-dd', new Date()))) {
                newUnavailable.add(fullDateStr);
              }
            }
          });
        }
      }
      // For simplicity, this only fetches one month. A multi-month calendar view would need to fetch for all visible months.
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
    const rangeEnd = selectedRange.to || selectedRange.from; // If no 'to', assume single day range

    const datesToProcess = eachDayOfInterval({ start: rangeStart, end: rangeEnd });
    const updatesByMonthDoc: Record<string, { year: number, month: number, daysToModify: Record<string, any> }> = {};

    datesToProcess.forEach(date => {
      const y = getYear(date);
      const m = getMonth(date) + 1;
      const dStr = format(date, "dd");
      const monthDocId = `${accommodationId}_${y}-${String(m).padStart(2, '0')}`;

      if (!updatesByMonthDoc[monthDocId]) {
        updatesByMonthDoc[monthDocId] = { year: y, month: m, daysToModify: {} };
      }
      if (markUnavailable) {
        updatesByMonthDoc[monthDocId].daysToModify[`days.${dStr}`] = "unavailable"; // Path for updating specific map field
      } else {
        updatesByMonthDoc[monthDocId].daysToModify[`days.${dStr}`] = deleteField(); // Path for deleting map field
      }
    });

    try {
      for (const [docId, { year, month, daysToModify }] of Object.entries(updatesByMonthDoc)) {
        const availabilityDocRef = doc(db, 'availability', docId);
        const docSnap = await getDoc(availabilityDocRef);

        if (docSnap.exists()) {
          await updateDoc(availabilityDocRef, daysToModify);
        } else if (markUnavailable) { // Only create if marking unavailable and doc doesn't exist
          // Reformat daysToModify for setDoc (remove 'days.' prefix)
          const daysToSet: Record<string, string> = {};
          Object.entries(daysToModify).forEach(([path, value]) => {
            const dayKey = path.split('.')[1];
            if (value !== deleteField()) { // only set if not deleting
                 daysToSet[dayKey] = value as string;
            }
          });
          if (Object.keys(daysToSet).length > 0) {
            await setDoc(availabilityDocRef, {
              accommodationId,
              ownerId,
              year,
              month,
              days: daysToSet,
            });
          }
        }
      }
      const actionText = markUnavailable ? "marked as unavailable" : "made available";
      toast({ title: "Success", description: `Selected dates have been ${actionText}.` });
      setSelectedRange(undefined); // Clear selection
      await fetchUnavailableDays(currentDisplayMonth); // Re-fetch current month's availability
    } catch (error) {
      console.error("Error updating availability:", error);
      toast({ title: "Error", description: "Could not update availability.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const unavailableDateObjects = Array.from(unavailableDays).map(dateStr => parse(dateStr, "yyyy-MM-dd", new Date()));
  
  const modifiers = { 
    unavailable: unavailableDateObjects,
    selected: selectedRange ? (selectedRange.to ? [selectedRange] : [selectedRange.from as Date]) : []
  };
  
  const modifiersStyles = {
    unavailable: { 
        backgroundColor: 'hsl(var(--destructive) / 0.2)', 
        color: 'hsl(var(--destructive) / 0.9)',
        textDecoration: 'line-through' 
    },
    selected: {
        backgroundColor: 'hsl(var(--primary) / 0.3)',
    }
  };

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-xl">Set Unavailable Dates</CardTitle>
        <CardDescription>
          Select a date range on the calendar and mark it as unavailable for booking. 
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

        {isLoading && (
          <div className="flex items-center justify-center py-10 h-full w-full">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="ml-3 text-muted-foreground">Loading availability...</p>
          </div>
        )}
        {!isLoading && (
          <Calendar
            month={currentDisplayMonth}
            onMonthChange={setCurrentDisplayMonth}
            mode="range"
            selected={selectedRange}
            onSelect={setSelectedRange}
            disabled={(date) => isBefore(date, today)}
            modifiers={modifiers}
            modifiersClassNames={{ unavailable: "opacity-70 line-through !bg-destructive/20 !text-destructive-foreground/70", selected: "!bg-primary/30" }}
            numberOfMonths={1}
            className="rounded-md border shadow-md p-4"
          />
        )}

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
                {isLoading ? <Loader2 className="animate-spin mr-2"/> : null}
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

    