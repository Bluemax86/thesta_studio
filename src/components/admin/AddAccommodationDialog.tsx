
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useState } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Accommodation, AccommodationType } from "@/lib/types";
import { ACCOMMODATION_TYPES } from "@/lib/types";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const formSchema = z.object({
  name: z.string().min(3, { message: "Name must be at least 3 characters." }),
  type: z.enum(ACCOMMODATION_TYPES, { required_error: "Please select an accommodation type." }),
  location: z.string().min(3, { message: "Location must be at least 3 characters." }),
  pricePerNight: z.coerce.number().min(1, { message: "Price must be at least 1." }),
  maxGuests: z.coerce.number().int().min(1, { message: "Max guests must be at least 1." }),
  description: z.string().min(20, { message: "Description must be at least 20 characters." }),
  thumbnailImage: z.string().url({ message: "Please enter a valid URL." }).refine(
    (val) => val.startsWith("https://placehold.co/") || val.startsWith("https://images.unsplash.com/"),
    "URL must be from placehold.co or unsplash.com. Include ?data-ai-hint=keyword for placeholders."
  ),
  images: z.string().min(1, {message: "Please provide at least one image URL."}), // Comma-separated URLs
  amenities: z.string().min(1, {message: "Please list at least one amenity."}), // Comma-separated
});

type AddAccommodationFormValues = z.infer<typeof formSchema>;

interface AddAccommodationDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onAccommodationAdded: () => void;
}

export function AddAccommodationDialog({ isOpen, onOpenChange, onAccommodationAdded }: AddAccommodationDialogProps) {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  const form = useForm<AddAccommodationFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      type: "Villa",
      location: "",
      pricePerNight: 100,
      maxGuests: 2,
      description: "",
      thumbnailImage: "https://placehold.co/300x200.png?data-ai-hint=new accommodation",
      images: "https://placehold.co/600x400.png?data-ai-hint=main view, https://placehold.co/600x400.png?data-ai-hint=interior",
      amenities: "WiFi, Kitchenette",
    },
  });

  async function onSubmit(values: AddAccommodationFormValues) {
    setIsSaving(true);
    try {
      const amenitiesArray = values.amenities.split(',').map(amenity => ({ name: amenity.trim() })).filter(a => a.name);
      const imagesArray = values.images.split(',').map(img => img.trim()).filter(i => i);

      // Ensure type safety based on AccommodationType
      const accommodationType: AccommodationType = values.type;

      const newAccommodationData: Omit<Accommodation, 'id'> = {
        name: values.name,
        type: accommodationType,
        location: values.location,
        pricePerNight: Number(values.pricePerNight),
        maxGuests: Number(values.maxGuests),
        description: values.description,
        thumbnailImage: values.thumbnailImage,
        images: imagesArray,
        amenities: amenitiesArray,
        rating: 0, // Default for new accommodation
        reviewsCount: 0, // Default for new accommodation
        // createdAt: serverTimestamp(), // Consider adding if needed for sorting/tracking
      };

      const docRef = await addDoc(collection(db, "accommodations"), newAccommodationData);
      
      toast({
        title: "Accommodation Added",
        description: `${values.name} has been successfully added.`,
      });
      form.reset();
      onAccommodationAdded();
    } catch (error) {
      console.error("Error adding accommodation:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to add accommodation.";
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Add New Accommodation</DialogTitle>
          <DialogDescription>
            Fill in the details for the new accommodation listing. Click save when you&apos;re done.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-grow overflow-y-auto pr-2">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 py-4 px-1">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Accommodation Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Seaside Cottage" {...field} disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isSaving}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select an accommodation type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {ACCOMMODATION_TYPES.map((type) => (
                            <SelectItem key={type} value={type}>
                              {type}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Location</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., West Beach" {...field} disabled={isSaving} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="pricePerNight"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Price Per Night ($)</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="150" {...field} disabled={isSaving} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="maxGuests"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Max Guests</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="2" {...field} disabled={isSaving} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full Description</FormLabel>
                    <FormControl>
                      <Textarea rows={4} placeholder="Detailed description of the property..." {...field} disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="thumbnailImage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Thumbnail Image URL</FormLabel>
                    <FormControl>
                      <Input placeholder="https://placehold.co/300x200.png?data-ai-hint=your hint" {...field} disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
               <FormField
                control={form.control}
                name="images"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Additional Image URLs (comma-separated)</FormLabel>
                    <FormControl>
                      <Textarea rows={2} placeholder="https://placehold.co/600x400.png?data-ai-hint=hint1, https://placehold.co/600x400.png?data-ai-hint=hint2" {...field} disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="amenities"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Amenities (comma-separated)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., WiFi, Kitchen, Pool" {...field} disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="pt-4">
                <DialogClose asChild>
                    <Button type="button" variant="outline" disabled={isSaving}>Cancel</Button>
                </DialogClose>
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? <Loader2 className="animate-spin" /> : "Save Accommodation"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
