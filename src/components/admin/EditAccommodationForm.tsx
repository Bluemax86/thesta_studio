
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useCallback, useState, useEffect } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import type { Accommodation, AccommodationType } from "@/lib/types";
import { ACCOMMODATION_TYPES } from "@/lib/types";
import { generateAccommodationDescription } from "@/ai/flows/generate-accommodation-description-flow";
import { ImageUploadArea, type StagedImageItem } from "./ImageUploadArea"; // Updated import

import { Button } from "@/components/ui/button";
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
import { Loader2, Sparkles } from "lucide-react";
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
  amenities: z.string().min(1, {message: "Please list at least one amenity."}),
  descriptionPrompt: z.string().optional(),
  description: z.string().min(20, { message: "Description must be at least 20 characters." }),
});

type EditAccommodationFormValues = z.infer<typeof formSchema>;

interface EditAccommodationFormProps {
  accommodation: Accommodation;
  onAccommodationUpdated: () => void;
}

export function EditAccommodationForm({ accommodation, onAccommodationUpdated }: EditAccommodationFormProps) {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  
  // State for ImageUploadArea output
  const [currentPrimaryImageId, setCurrentPrimaryImageId] = useState<string | null>(null);
  const [currentStagedItems, setCurrentStagedItems] = useState<StagedImageItem[]>([]);
  const [editFormKey, setEditFormKey] = useState(Date.now()); // Key for ImageUploadArea reset


  const form = useForm<EditAccommodationFormValues>({
    resolver: zodResolver(formSchema),
    // Default values are set by useEffect below
  });
  
  useEffect(() => {
    form.reset({
      name: accommodation.name,
      type: accommodation.type,
      location: accommodation.location,
      pricePerNight: accommodation.pricePerNight,
      maxGuests: accommodation.maxGuests,
      amenities: accommodation.amenities.map(a => a.name).join(', '),
      descriptionPrompt: "",
      description: accommodation.description,
    });
    // Initialize ImageUploadArea state through its props by changing its key
    setEditFormKey(Date.now()); 
  }, [accommodation, form]);

  const handleImageSelectionChange = useCallback((primaryId: string | null, items: StagedImageItem[]) => {
    setCurrentPrimaryImageId(primaryId);
    setCurrentStagedItems(items);
  }, []);

  const uploadFile = async (file: File, path: string): Promise<string> => {
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, file);
    return getDownloadURL(fileRef);
  };

  const handleGenerateDescription = async () => {
    const { name, type, location, maxGuests, amenities: amenitiesString, descriptionPrompt } = form.getValues();
    if (!name || !type || !location || !maxGuests ) {
        toast({
            title: "Missing Information",
            description: "Please fill in Name, Type, Location, and Max Guests before generating a description.",
            variant: "destructive"
        });
        return;
    }
    setIsGeneratingDescription(true);
    try {
        const amenitiesArray = amenitiesString.split(',').map(a => a.trim()).filter(a => a);
        const result = await generateAccommodationDescription({
            name,
            type,
            location,
            maxGuests: Number(maxGuests),
            amenities: amenitiesArray,
            userPrompt: descriptionPrompt || undefined,
        });
        if (result.description) {
          form.setValue('description', result.description, { shouldValidate: true });
          toast({ title: "Description Generated!" });
        } else {
          toast({ title: "AI Description Error", description: "The AI did not return a description.", variant: "destructive" });
        }
    } catch (error) {
        console.error("Error generating AI description:", error);
        toast({ title: "AI Description Error", description: String(error), variant: "destructive" });
    } finally {
        setIsGeneratingDescription(false);
    }
  };

  async function onSubmit(values: EditAccommodationFormValues) {
    if (!auth.currentUser || auth.currentUser.uid !== accommodation.ownerId) {
        toast({ title: "Authorization Error", description: "You are not authorized to update this accommodation.", variant: "destructive"});
        return;
    }
    setIsSaving(true);

    let finalThumbnailUrl: string = accommodation.thumbnailImage || ''; // Fallback to existing or empty
    const finalImageUrls: string[] = [];
    
    const newFilesToUpload: StagedImageItem[] = currentStagedItems.filter(item => item.isNew && item.file);
    const keptExistingItems: StagedImageItem[] = currentStagedItems.filter(item => !item.isNew);

    // Upload new files
    const uploadedUrlsMap = new Map<string, string>(); // Maps item.id (of new file) to its downloadURL
    for (const item of newFilesToUpload) {
        if (item.file) {
            const timestamp = Date.now();
            const path = `accommodations_images/${auth.currentUser.uid}/${accommodation.id}/img_${timestamp}_${item.file.name}`;
            try {
                const downloadURL = await uploadFile(item.file, path);
                uploadedUrlsMap.set(item.id, downloadURL);
            } catch (uploadError) {
                console.error("Error uploading file:", item.file.name, uploadError);
                toast({ title: "Image Upload Error", description: `Failed to upload ${item.file.name}.`, variant: "destructive" });
                setIsSaving(false);
                return;
            }
        }
    }

    // Determine final thumbnail
    const primaryItem = currentStagedItems.find(item => item.id === currentPrimaryImageId);
    if (primaryItem) {
        if (primaryItem.isNew) {
            finalThumbnailUrl = uploadedUrlsMap.get(primaryItem.id) || accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        } else {
            finalThumbnailUrl = primaryItem.originalUrl || accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        }
    } else if (currentStagedItems.length > 0) { // If no primary explicitly set but items exist, pick first
        const firstItem = currentStagedItems[0];
        if (firstItem.isNew) {
            finalThumbnailUrl = uploadedUrlsMap.get(firstItem.id) || accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        } else {
            finalThumbnailUrl = firstItem.originalUrl || accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        }
    } else { // No images selected at all
         finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
    }


    // Populate finalImageUrls
    currentStagedItems.forEach(item => {
        if (item.isNew) {
            const uploadedUrl = uploadedUrlsMap.get(item.id);
            if (uploadedUrl) finalImageUrls.push(uploadedUrl);
        } else {
            if(item.originalUrl) finalImageUrls.push(item.originalUrl);
        }
    });
    
    if (finalImageUrls.length === 0) {
        finalImageUrls.push('https://placehold.co/600x400.png?data-ai-hint=placeholder+view');
    }
     if (!finalThumbnailUrl && finalImageUrls.length > 0) { // If thumbnail somehow became empty, but other images exist
        finalThumbnailUrl = finalImageUrls[0];
    } else if (!finalThumbnailUrl) { // Absolute fallback
        finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
    }


    // Identify images to delete from storage
    const initialImageUrlsSet = new Set(accommodation.images.map(img => img.split('?')[0])); // Remove query params for comparison
    const keptImageUrlsSet = new Set(finalImageUrls.map(img => img.split('?')[0]));
    
    for (const initialUrl of accommodation.images) {
        const initialBaseUrl = initialUrl.split('?')[0];
        if (initialUrl && !initialUrl.includes('placehold.co') && !keptImageUrlsSet.has(initialBaseUrl)) {
            console.log(`Attempting to delete from storage: ${initialUrl}`);
            try {
                const imageRef = storageRef(storage, initialUrl); // Use the full URL here
                await deleteObject(imageRef);
                console.log(`Successfully deleted ${initialUrl} from storage.`);
            } catch (deleteError: any) {
                // Gracefully handle "object-not-found" errors as they might occur if URL format changed or file was already deleted
                if (deleteError.code === 'storage/object-not-found') {
                    console.warn(`Image not found in storage, possibly already deleted: ${initialUrl}`);
                } else {
                    console.error(`Failed to delete image ${initialUrl} from storage:`, deleteError);
                    // Optionally, you could inform the user, but for now, we'll let the update proceed
                }
            }
        }
    }


    const amenitiesArray = values.amenities.split(',').map(amenity => ({ name: amenity.trim() })).filter(a => a.name);
    const accommodationType: AccommodationType = values.type;

    const updatedAccommodationData: Partial<Accommodation> = {
        name: values.name,
        type: accommodationType,
        location: values.location,
        pricePerNight: Number(values.pricePerNight),
        maxGuests: Number(values.maxGuests),
        description: values.description,
        amenities: amenitiesArray,
        thumbnailImage: finalThumbnailUrl,
        images: finalImageUrls,
    };

    try {
      const accommodationDocRef = doc(db, "accommodations", accommodation.id);
      await updateDoc(accommodationDocRef, updatedAccommodationData);
      
      toast({ title: "Accommodation Updated", description: `${values.name} has been successfully updated.` });
      
      // Update the parent component with the new accommodation data, including potentially new image URLs
      // This assumes onAccommodationUpdated can handle the updated accommodation object
      onAccommodationUpdated(); 
      // Force re-initialization of ImageUploadArea by changing its key
      setEditFormKey(Date.now());


    } catch (error) {
      console.error("Error updating accommodation:", error);
      toast({ title: "Error Updating Accommodation", description: String(error), variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }
  

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 py-4 px-1">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Accommodation Name</FormLabel>
              <FormControl>
                <Input {...field} disabled={isSaving || isGeneratingDescription} />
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
                <Select onValueChange={field.onChange} value={field.value} disabled={isSaving || isGeneratingDescription}>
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
                  <Input {...field} disabled={isSaving || isGeneratingDescription} />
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
                  <Input type="number" {...field} disabled={isSaving || isGeneratingDescription} />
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
                  <Input type="number" {...field} disabled={isSaving || isGeneratingDescription} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        
        <ImageUploadArea
            key={editFormKey} // Used to force re-mount and re-initialization
            onSelectionChange={handleImageSelectionChange}
            initialThumbnailUrl={accommodation.thumbnailImage}
            initialImageUrls={accommodation.images}
            maxImages={15}
        />
        
        <FormField
          control={form.control}
          name="amenities"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Amenities (comma-separated)</FormLabel>
              <FormControl>
                <Input {...field} disabled={isSaving || isGeneratingDescription} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      
        <FormField
          control={form.control}
          name="descriptionPrompt"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description Prompt/Keywords (Optional)</FormLabel>
              <FormControl>
                <Input {...field} disabled={isSaving || isGeneratingDescription} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button 
          type="button" 
          variant="outline"
          onClick={handleGenerateDescription} 
          disabled={isGeneratingDescription || isSaving}
          className="w-full md:w-auto"
        >
          {isGeneratingDescription ? <Loader2 className="animate-spin mr-2" /> : <Sparkles className="mr-2 h-4 w-4" />}
          Generate Description with AI
        </Button>

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Full Description</FormLabel>
              <FormControl>
                <Textarea rows={5} {...field} disabled={isSaving || isGeneratingDescription} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        
        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={() => {
            form.reset({
                name: accommodation.name,
                type: accommodation.type,
                location: accommodation.location,
                pricePerNight: accommodation.pricePerNight,
                maxGuests: accommodation.maxGuests,
                amenities: accommodation.amenities.map(a => a.name).join(', '),
                descriptionPrompt: "",
                description: accommodation.description,
            });
            // Force re-initialization of ImageUploadArea
            setEditFormKey(Date.now());
          }} disabled={isSaving || isGeneratingDescription}>
            Reset Changes
          </Button>
          <Button type="submit" disabled={isSaving || isGeneratingDescription || !auth.currentUser}>
            {isSaving && <Loader2 className="animate-spin mr-2" />}
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
