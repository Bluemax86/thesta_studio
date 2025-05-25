
"use client";

import React, { useState, useEffect } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { doc, getDoc, setDoc, updateDoc, type DocumentData } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { AvailabilityData } from '@/lib/types';
import { format, parse, getDaysInMonth, getYear, getMonth, setDate, startOfMonth, addMonths, subMonths, isSameDay, isBefore, startOfToday, isValid } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils'; // Added missing import

interface AvailabilityCalendarProps {
  accommodationId: string;
  ownerId: string;
}

type DayStatus = "available" | "booked" | "maintenance" | "unavailable";

export function AvailabilityCalendar({ accommodationId, ownerId }: AvailabilityCalendarProps) {
  const { toast } = useToast();
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(startOfMonth(new Date()));
  const [availability, setAvailability] = useState<Record<string, DayStatus>>({}); // Store as "YYYY-MM-DD": status
  const [isLoading, setIsLoading] = useState(false);
  const [selectedDays, setSelectedDays] = useState<Date[]>([]);
  const [editMode, setEditMode] = useState<DayStatus>("available");

  const year = getYear(currentMonthDate);
  const month = getMonth(currentMonthDate) + 1; // date-fns month is 0-indexed

  const fetchAvailability = async (currentYear: number, currentMonth: number) => {
    setIsLoading(true);
    const docId = `${accommodationId}_${currentYear}-${String(currentMonth).padStart(2, '0')}`;
    try {
      const docSnap = await getDoc(doc(db, 'availability', docId));
      const newAvailabilityMap: Record<string, DayStatus> = {};
      if (docSnap.exists()) {
        const data = docSnap.data() as AvailabilityData;
        if (data.days) {
          Object.entries(data.days).forEach(([dayOfMonth, status]) => {
            const fullDateStr = `${data.year}-${String(data.month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
            if (isValid(parse(fullDateStr, 'yyyy-MM-dd', new Date()))) {
               newAvailabilityMap[fullDateStr] = status as DayStatus;
            }
          });
        }
      }
      setAvailability(newAvailabilityMap);
    } catch (error) {
      console.error("Error fetching availability:", error);
      toast({ title: "Error", description: "Could not load availability data.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (accommodationId && ownerId) {
      fetchAvailability(year, month);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accommodationId, ownerId, year, month]); // fetch when month/year changes

  const handleDayClick = (day: Date | undefined) => {
    if (!day) return;
    const dateStr = format(day, "yyyy-MM-dd");
    setSelectedDays(prev =>
      prev.some(d => isSameDay(d, day)) ? prev.filter(d => !isSameDay(d, day)) : [...prev, day]
    );
  };

  const applyStatusToSelected = async () => {
    if (selectedDays.length === 0) {
      toast({ title: "No days selected", description: "Please select days on the calendar to update.", variant: "default" });
      return;
    }
    if (!ownerId) {
        toast({ title: "Error", description: "Owner ID is missing. Cannot save availability.", variant: "destructive" });
        return;
    }
    setIsLoading(true);

    // Group selected days by month/year
    const updatesByMonth: Record<string, Record<string, DayStatus>> = {};
    selectedDays.forEach(day => {
      const y = getYear(day);
      const m = getMonth(day) + 1;
      const d = format(day, "dd");
      const monthDocId = `${accommodationId}_${y}-${String(m).padStart(2, '0')}`;
      if (!updatesByMonth[monthDocId]) {
        updatesByMonth[monthDocId] = {};
      }
      updatesByMonth[monthDocId][d] = editMode;
    });

    try {
      for (const [docId, daysToUpdate] of Object.entries(updatesByMonth)) {
        const [_, currentYearStr, currentMonthStr] = docId.match(/_(\d{4})-(\d{2})$/) || [];
        const currentYear = parseInt(currentYearStr, 10);
        const currentMonth = parseInt(currentMonthStr, 10);

        const availabilityDocRef = doc(db, 'availability', docId);
        const docSnap = await getDoc(availabilityDocRef);

        if (docSnap.exists()) {
          const existingDays = (docSnap.data() as AvailabilityData).days || {};
          await updateDoc(availabilityDocRef, {
            days: { ...existingDays, ...daysToUpdate },
          });
        } else {
          await setDoc(availabilityDocRef, {
            accommodationId,
            ownerId,
            year: currentYear,
            month: currentMonth,
            days: daysToUpdate,
          });
        }
      }
      toast({ title: "Success", description: `Status set to "${editMode}" for selected days.` });
      setSelectedDays([]); // Clear selection
      await fetchAvailability(year, month); // Re-fetch current month's availability
    } catch (error) {
      console.error("Error updating availability:", error);
      toast({ title: "Error", description: "Could not update availability.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };
  
  const dayIsSelected = (day: Date): boolean => {
    return selectedDays.some(selectedDate => isSameDay(selectedDate, day));
  };

  const dayContent = (day: Date): React.ReactNode => {
    const dateStr = format(day, "yyyy-MM-dd");
    const status = availability[dateStr];
    let statusColor = "bg-transparent";
    if (status === "available") statusColor = "bg-green-200 dark:bg-green-700";
    else if (status === "booked") statusColor = "bg-red-300 dark:bg-red-800";
    else if (status === "maintenance") statusColor = "bg-yellow-200 dark:bg-yellow-700";
    
    const isPast = isBefore(day, startOfToday()) && !isSameDay(day, startOfToday());

    return (
      <div className={cn("relative w-full h-full flex items-center justify-center", isPast && "opacity-50")}>
        <span className={cn("absolute inset-0 opacity-50 z-0", statusColor, dayIsSelected(day) && "ring-2 ring-primary ring-inset")}></span>
        <span className="relative z-10">{format(day, "d")}</span>
      </div>
    );
  };

  return (
    <div className="flex flex-col md:flex-row gap-6">
      {/* Left Column: Controls */}
      <div className="md:w-1/3 space-y-4 p-4 border rounded-lg bg-muted/30 shadow">
        <h3 className="text-lg font-semibold">Calendar Setup</h3>
        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" size="icon" onClick={() => setCurrentMonthDate(subMonths(currentMonthDate, 1))} disabled={isLoading}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-lg font-semibold w-32 text-center">
            {format(currentMonthDate, "MMMM yyyy")}
          </span>
          <Button variant="outline" size="icon" onClick={() => setCurrentMonthDate(addMonths(currentMonthDate, 1))} disabled={isLoading}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div>
          <label htmlFor="status-select" className="block text-sm font-medium text-gray-700 mb-1">
            Set status for selected days:
          </label>
          <Select value={editMode} onValueChange={(value) => setEditMode(value as DayStatus)} disabled={isLoading}>
            <SelectTrigger id="status-select" className="w-full">
              <SelectValue placeholder="Set status to..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="available">Available</SelectItem>
              <SelectItem value="booked">Booked</SelectItem>
              <SelectItem value="maintenance">Maintenance</SelectItem>
              <SelectItem value="unavailable">Unavailable (Clear Status)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={applyStatusToSelected} disabled={isLoading || selectedDays.length === 0} className="w-full">
          {isLoading ? <Loader2 className="animate-spin mr-2"/> : null}
          Apply to Selected ({selectedDays.length})
        </Button>
        <div className="text-xs text-muted-foreground mt-4 space-y-1 pt-4 border-t">
            <p><strong>How to use:</strong></p>
            <p>1. Click on days in the calendar to select/deselect them.</p>
            <p>2. Choose the desired status from the dropdown.</p>
            <p>3. Click "Apply to Selected" to update.</p>
            <p>4. "Unavailable" clears any existing status.</p>
            <p>Note: Days without an explicit status are considered unavailable.</p>
        </div>
      </div>

      {/* Right Column: Calendar Display */}
      <div className="md:w-2/3">
        {isLoading && (
          <div className="flex items-center justify-center py-10 h-full">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="ml-3 text-muted-foreground">Loading availability...</p>
          </div>
        )}
        {!isLoading && (
          <Calendar
            month={currentMonthDate}
            onMonthChange={setCurrentMonthDate}
            mode="multiple"
            min={0} // Allow selecting multiple disconnected days
            selected={selectedDays}
            onSelect={(days) => setSelectedDays(days || [])}
            numberOfMonths={1}
            components={{
              DayContent: ({ date, activeModifiers, displayMonth }) => {
                  // Ensure date is not null or undefined
                  if (!date) return <></>;
                  if (getMonth(date) !== getMonth(displayMonth)) return <></>; // Render empty for outside days
                  return dayContent(date);
              }
            }}
            className="rounded-md border shadow-md p-0" // Added p-0 as custom content handles padding
            classNames={{
              day_selected: "", // Disable default selection styling handled by dayContent
              day_outside: "text-muted-foreground opacity-50 invisible", 
              cell: "p-0 aspect-square", // Ensure cells are square and have no padding
              day: "h-full w-full rounded-none", // Day takes full cell height/width
              caption_label: "text-lg",
              head_cell: "text-muted-foreground rounded-md w-full pb-1 text-[0.8rem]", // Full width for head cells
              row: "flex w-full mt-1.5", // Consistent row spacing
              table: "w-full border-collapse space-y-1.5", // Consistent table spacing
            }}
          />
        )}
      </div>
    </div>
  );
}
