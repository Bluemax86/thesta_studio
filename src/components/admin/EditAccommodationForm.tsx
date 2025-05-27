
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useCallback, useState, useEffect, useRef } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import type { Accommodation, AccommodationType } from "@/lib/types";
import { ACCOMMODATION_TYPES, type StagedImageItem as GlobalStagedImageItem } from "@/lib/types";
import { generateAccommodationDescription } from "@/ai/flows/generate-accommodation-description-flow";
import { ImageUploadArea } from "./ImageUploadArea";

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

type StagedImageItem = GlobalStagedImageItem;


const formSchema = z.object({
  name: z.string().min(3, { message: "Name must be at least 3 characters." }),
  type: z.enum(ACCOMMODATION_TYPES, { required_error: "Please select an accommodation type." }),
  location: z.string().min(3, { message: "Location must be at least 3 characters." }),
  pricePerNight: z.coerce.number().min(1, { message: "Price must be at least 1." }),
  bedrooms: z.coerce.number().int().min(0, { message: "Bedrooms must be 0 or more." }),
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
  
  const [currentPrimaryImageId, setCurrentPrimaryImageId] = useState<string | null>(null);
  const [currentStagedItems, setCurrentStagedItems] = useState<StagedImageItem[]>([]);
  const prevAccommodationIdRef = useRef<string | undefined>();
  
  const form = useForm<EditAccommodationFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { 
      name: accommodation?.name || "",
      type: (accommodation?.type && ACCOMMODATION_TYPES.includes(accommodation.type as AccommodationType)) 
            ? accommodation.type as AccommodationType 
            : ACCOMMODATION_TYPES[0],
      location: accommodation?.location || "",
      pricePerNight: accommodation?.pricePerNight || 0,
      bedrooms: Number(accommodation?.bedrooms ?? 0),
      maxGuests: accommodation?.maxGuests || 1,
      amenities: accommodation?.amenities ? accommodation.amenities.map(a => a.name).join(', ') : "",
      descriptionPrompt: "", 
      description: accommodation?.description || "",
    },
  });
  
  const resetFormAndImages = useCallback((accData: Accommodation) => {
    let effectiveType: AccommodationType = ACCOMMODATION_TYPES[0];
    if (accData.type && ACCOMMODATION_TYPES.includes(accData.type as AccommodationType)) {
        effectiveType = accData.type as AccommodationType;
    } else if (ACCOMMODATION_TYPES.length > 0) {
        effectiveType = ACCOMMODATION_TYPES[0];
    }

    form.reset({
      name: accData.name || "",
      type: effectiveType,
      location: accData.location || "",
      pricePerNight: Number(accData.pricePerNight) || 0,
      bedrooms: Number(accData.bedrooms ?? 0),
      maxGuests: Number(accData.maxGuests) || 1,
      amenities: accData.amenities ? accData.amenities.map(a => a.name).join(', ') : "",
      descriptionPrompt: "", 
      description: accData.description || "",
    });
    
    const initialItems: StagedImageItem[] = [];
    let newPrimaryId: string | null = null;
    const initialImageUrls = accData.images || [];
    const initialThumbnail = accData.thumbnailImage;

    initialImageUrls.forEach(url => {
        if (url) {
            const id = Math.random().toString(36).substr(2, 9); 
            initialItems.push({ id, previewUrl: url, originalUrl: url, isNew: false, file: undefined });
            if (url === initialThumbnail && !newPrimaryId) {
                newPrimaryId = id;
            }
        }
    });

    if (!newPrimaryId && initialThumbnail && !initialItems.find(item => item.originalUrl === initialThumbnail)) {
        const id = Math.random().toString(36).substr(2, 9);
        initialItems.unshift({ id, previewUrl: initialThumbnail, originalUrl: initialThumbnail, isNew: false, file: undefined });
        newPrimaryId = id;
    }
    
    if (!newPrimaryId && initialItems.length > 0) {
        newPrimaryId = initialItems[0].id;
    }
    setCurrentStagedItems(initialItems);
    setCurrentPrimaryImageId(newPrimaryId);

  }, [form]);


  useEffect(() => {
    if (accommodation && (accommodation.id !== prevAccommodationIdRef.current || !prevAccommodationIdRef.current)) {
      console.log(`[EditAccommodationForm] Accommodation changed (ID: ${accommodation.id}). Resetting form and images.`);
      resetFormAndImages(accommodation);
      prevAccommodationIdRef.current = accommodation.id;
    } else if (accommodation) {
      // If only accommodation content changed but not ID (e.g., onSnapshot update of same doc)
      // just reset the form fields, not necessarily the images if they are being actively managed.
      // However, for simplicity and to ensure consistency with onSnapshot, a full reset is often safer.
      // For now, the above condition handles major changes. If subtle issues persist with onSnapshot updates,
      // we might need to refine this further, e.g., by deep comparing specific fields.
      // The key is that `resetFormAndImages` if called too often can cause loops if it affects parent state.
      // By keying off accommodation.id, we limit full resets to when the actual entity changes.
      // We might need a more nuanced update if onSnapshot sends new obj refs for the *same* accommodation.
      // For now, let's see if the ID check helps.
      // One common pattern is to simply call form.reset with the new accommodation data if the ID is the same
      // but other content might have changed.
      const defaultType = (ACCOMMODATION_TYPES.includes(accommodation.type as AccommodationType))
        ? accommodation.type as AccommodationType
        : ACCOMMODATION_TYPES[0];
      form.reset({
        name: accommodation.name || "",
        type: defaultType,
        location: accommodation.location || "",
        pricePerNight: Number(accommodation.pricePerNight) || 0,
        bedrooms: Number(accommodation.bedrooms ?? 0),
        maxGuests: Number(accommodation.maxGuests) || 1,
        amenities: accommodation.amenities ? accommodation.amenities.map(a => a.name).join(', ') : "",
        descriptionPrompt: form.getValues().descriptionPrompt || "", // Keep user's prompt if they were typing
        description: accommodation.description || "",
      }, { keepValues: false, keepDirty: form.formState.isDirty }); // Adjust keepDirty as needed
    }
  }, [accommodation, form, resetFormAndImages]);

  const handleImageSelectionChange = useCallback((primaryId: string | null, items: StagedImageItem[]) => {
    setCurrentPrimaryImageId(primaryId);
    setCurrentStagedItems(items);
    form.trigger(); // Trigger validation to update formState.isDirty
  }, [form]);

  const uploadFile = async (file: File, path: string): Promise<string> => {
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, file);
    return getDownloadURL(fileRef);
  };

  const handleGenerateDescription = async () => {
    const { name, type, location, maxGuests, amenities: amenitiesString, descriptionPrompt, bedrooms } = form.getValues();
    if (!name || !type || !location || maxGuests === undefined || bedrooms === undefined) {
        toast({
            title: "Missing Information",
            description: "Please fill in Name, Type, Location, Bedrooms, and Max Guests before generating a description.",
            variant: "destructive"
        });
        return;
    }
    setIsGeneratingDescription(true);
    try {
        const amenitiesArray = amenitiesString.split(',').map(a => a.trim()).filter(a => a);
        const result = await generateAccommodationDescription({
            name,
            type: type as AccommodationType,
            location,
            bedrooms: Number(bedrooms),
            maxGuests: Number(maxGuests),
            amenities: amenitiesArray,
            userPrompt: descriptionPrompt || undefined,
        });
        if (result.description) {
          form.setValue('description', result.description, { shouldValidate: true, shouldDirty: true });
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

    let finalThumbnailUrl: string = accommodation.thumbnailImage || ''; 
    const finalImageUrls: string[] = [];
    
    const newFilesToUpload: StagedImageItem[] = currentStagedItems.filter(item => item.isNew && item.file);
    
    const uploadedUrlsMap = new Map<string, string>(); 
    for (const item of newFilesToUpload) {
        if (item.file) {
            const timestamp = Date.now();
            // Ensure accommodation.id is present; if not, this is a new unsaved accommodation, which this form isn't for.
            // This form should only edit existing accommodations with an ID.
            const path = `accommodations_images/${auth.currentUser.uid}/${accommodation.id || 'unknown_acc_id'}/img_${timestamp}_${item.file.name}`;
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

    const primaryItem = currentStagedItems.find(item => item.id === currentPrimaryImageId);
    if (primaryItem) {
        if (primaryItem.isNew && primaryItem.file) { // Newly uploaded primary
            finalThumbnailUrl = uploadedUrlsMap.get(primaryItem.id) || accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        } else if (!primaryItem.isNew && primaryItem.originalUrl) { // Existing image set as primary
            finalThumbnailUrl = primaryItem.originalUrl;
        } else { // Fallback if primaryItem is somehow malformed
             finalThumbnailUrl = accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        }
    } else if (currentStagedItems.length > 0) { // No primary explicitly set, pick first from current list
        const firstItem = currentStagedItems[0];
        if (firstItem.isNew && firstItem.file) {
            finalThumbnailUrl = uploadedUrlsMap.get(firstItem.id) || accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        } else if (!firstItem.isNew && firstItem.originalUrl) {
            finalThumbnailUrl = firstItem.originalUrl;
        } else {
            finalThumbnailUrl = accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        }
    } else { // No images staged at all
         finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
    }


    currentStagedItems.forEach(item => {
        if (item.isNew && item.file) { // New file, use its uploaded URL
            const uploadedUrl = uploadedUrlsMap.get(item.id);
            if (uploadedUrl) finalImageUrls.push(uploadedUrl);
        } else if (!item.isNew && item.originalUrl) { // Existing image, keep its original URL
            finalImageUrls.push(item.originalUrl);
        }
    });
    
    // Ensure at least one image (placeholder if none) and thumbnail
    if (finalImageUrls.length === 0 && currentStagedItems.length === 0) { 
        finalImageUrls.push('https://placehold.co/600x400.png?data-ai-hint=placeholder view');
        finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
    } else if (finalImageUrls.length === 0 && finalThumbnailUrl && finalThumbnailUrl !== 'https://placehold.co/300x200.png?data-ai-hint=placeholder') {
        finalImageUrls.push(finalThumbnailUrl);
    } else if (finalImageUrls.length === 0) { // If thumbnail is a placeholder but no other images
        finalImageUrls.push('https://placehold.co/600x400.png?data-ai-hint=placeholder view');
    }

     if (!finalThumbnailUrl && finalImageUrls.length > 0 && finalImageUrls[0] !== 'https://placehold.co/600x400.png?data-ai-hint=placeholder view') { 
        finalThumbnailUrl = finalImageUrls[0];
    } else if (!finalThumbnailUrl) { // Last resort placeholder
        finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
    }


    // Image Deletion from Storage Logic
    const existingImageUrlsInFirestore = accommodation.images || [];
    const newImageUrlsSet = new Set(finalImageUrls.filter(url => url && url.startsWith('https://firebasestorage.googleapis.com')));

    const imagesToDeleteFromStorage = existingImageUrlsInFirestore
        .filter(url => url && url.startsWith('https://firebasestorage.googleapis.com') && !newImageUrlsSet.has(url));
    
    // Also check if the original thumbnail was a storage image and is being replaced or removed
    if (accommodation.thumbnailImage && 
        accommodation.thumbnailImage.startsWith('https://firebasestorage.googleapis.com') &&
        accommodation.thumbnailImage !== finalThumbnailUrl && 
        !newImageUrlsSet.has(accommodation.thumbnailImage) ) { 
            // Ensure not to add duplicates to imagesToDeleteFromStorage
            if (!imagesToDeleteFromStorage.includes(accommodation.thumbnailImage)) {
                 imagesToDeleteFromStorage.push(accommodation.thumbnailImage);
            }
    }
    
    const uniqueImagesToDelete = Array.from(new Set(imagesToDeleteFromStorage));

    for (const urlToDelete of uniqueImagesToDelete) {
        try {
            // Storage URLs include a path after /o/ that needs to be decoded for refFromURL
            // e.g. https://firebasestorage.googleapis.com/v0/b/bucket/o/folder%2Fimage.jpg?alt=media...
            // The path part is "folder%2Fimage.jpg"
            const imageRef = storageRef(storage, urlToDelete); 
            await deleteObject(imageRef);
            console.log(`Successfully deleted ${urlToDelete} from storage.`);
        } catch (deleteError: any) {
            if (deleteError.code === 'storage/object-not-found') {
                console.warn(`Image not found for deletion, possibly already deleted or URL mismatch: ${urlToDelete}`);
            } else {
                console.error(`Failed to delete image ${urlToDelete} from storage:`, deleteError);
                // Optionally, decide if this should halt the save process or just warn
            }
        }
    }

    const amenitiesArray = values.amenities.split(',').map(amenity => ({ name: amenity.trim() })).filter(a => a.name);
    
    const updatedAccommodationData = { 
        name: values.name,
        type: values.type as AccommodationType, 
        location: values.location,
        pricePerNight: Number(values.pricePerNight),
        bedrooms: Number(values.bedrooms),
        maxGuests: Number(values.maxGuests),
        description: values.description,
        amenities: amenitiesArray,
        thumbnailImage: finalThumbnailUrl,
        images: finalImageUrls,
        // ownerId is not changed here, it's set on creation
        // rating and reviewsCount are typically updated by other processes (e.g., reviews system)
    };

    try {
      const accommodationDocRef = doc(db, "accommodations", accommodation.id);
      await updateDoc(accommodationDocRef, updatedAccommodationData);
      
      toast({ title: "Accommodation Updated", description: `${values.name} has been successfully updated.` });
      form.reset(values); // Reset form with the new saved values, making it not dirty
      onAccommodationUpdated(); 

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
                <Input {...field} value={field.value || ""} disabled={isSaving || isGeneratingDescription} />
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
                <Select 
                  onValueChange={field.onChange} 
                  value={field.value} 
                  disabled={isSaving || isGeneratingDescription}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select an accommodation type" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {ACCOMMODATION_TYPES.map((typeOption) => (
                      <SelectItem key={typeOption} value={typeOption}>
                        {typeOption}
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
                  <Input {...field} value={field.value || ""} disabled={isSaving || isGeneratingDescription} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FormField
            control={form.control}
            name="pricePerNight"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Price Per Night ($)</FormLabel>
                <FormControl>
                  <Input type="number" {...field} value={field.value || ""} disabled={isSaving || isGeneratingDescription} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="bedrooms"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Bedrooms</FormLabel>
                <FormControl>
                  <Input 
                    type="number" 
                    {...field}
                    disabled={isSaving || isGeneratingDescription} 
                  />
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
                  <Input type="number" {...field} value={field.value || ""} disabled={isSaving || isGeneratingDescription} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        
        <ImageUploadArea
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
                <Input {...field} value={field.value || ""} disabled={isSaving || isGeneratingDescription} />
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
                <Input placeholder="e.g., romantic getaway, family-friendly" {...field} value={field.value || ""} disabled={isSaving || isGeneratingDescription} />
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
                <Textarea rows={5} {...field} value={field.value || ""} disabled={isSaving || isGeneratingDescription} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        
        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={() => {
            if (accommodation) { 
                resetFormAndImages(accommodation);
            }
          }} disabled={isSaving || isGeneratingDescription}>
            Reset Changes
          </Button>
          <Button 
            type="submit" 
            disabled={isSaving || isGeneratingDescription || !auth.currentUser || !form.formState.isDirty}
          >
            {isSaving && <Loader2 className="animate-spin mr-2" />}
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
    
