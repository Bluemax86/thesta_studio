
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useCallback, useState, useEffect, useRef } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import type { Accommodation, AccommodationType, StagedImageItem as GlobalStagedImageItem } from "@/lib/types";
import { ACCOMMODATION_TYPES } from "@/lib/types";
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
    console.log('[EditForm] resetFormAndImages called with accData.bedrooms:', accData.bedrooms, 'Parsed as Number:', Number(accData.bedrooms ?? 0));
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
    console.log('[EditForm] Form values after resetFormAndImages (form.getValues()):', JSON.stringify(form.getValues(), null, 2));
    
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
      console.log('[EditForm] Full reset triggered for new accommodation ID:', accommodation.id);
      console.log('[EditForm] Accommodation data for full reset:', JSON.stringify(accommodation, null, 2));
      resetFormAndImages(accommodation);
      prevAccommodationIdRef.current = accommodation.id;
    } else if (accommodation) {
      // Data for the *same* accommodation has updated via onSnapshot
      console.log('[EditForm] Data update for current accommodation ID:', accommodation.id);
      console.log('[EditForm] Updated accommodation data:', JSON.stringify(accommodation, null, 2));

      // Update form fields individually using setValue to be more explicit
      // This also helps in preserving the dirty state of fields not changed by the snapshot
      if (form.getValues('name') !== (accommodation.name || "")) form.setValue('name', accommodation.name || "", { shouldDirty: true });
      
      const defaultType = (ACCOMMODATION_TYPES.includes(accommodation.type as AccommodationType))
        ? accommodation.type as AccommodationType
        : ACCOMMODATION_TYPES[0];
      if (form.getValues('type') !== defaultType) form.setValue('type', defaultType, { shouldDirty: true });
      
      if (form.getValues('location') !== (accommodation.location || "")) form.setValue('location', accommodation.location || "", { shouldDirty: true });
      if (form.getValues('pricePerNight') !== (Number(accommodation.pricePerNight) || 0)) form.setValue('pricePerNight', Number(accommodation.pricePerNight) || 0, { shouldDirty: true });
      
      const newBedroomsValue = Number(accommodation.bedrooms ?? 0);
      console.log(`[EditForm] (setValue path) Current form bedrooms: ${form.getValues('bedrooms')}, New data bedrooms: ${accommodation.bedrooms}, Setting to: ${newBedroomsValue}`);
      if (form.getValues('bedrooms') !== newBedroomsValue) form.setValue('bedrooms', newBedroomsValue, { shouldDirty: true });
      
      if (form.getValues('maxGuests') !== (Number(accommodation.maxGuests) || 1)) form.setValue('maxGuests', Number(accommodation.maxGuests) || 1, { shouldDirty: true });
      
      const amenitiesString = accommodation.amenities ? accommodation.amenities.map(a => a.name).join(', ') : "";
      if (form.getValues('amenities') !== amenitiesString) form.setValue('amenities', amenitiesString, { shouldDirty: true });
      
      // For descriptionPrompt, only update if it's not currently being edited or if the incoming value is different
      // This is tricky. For now, let's assume we don't auto-update descriptionPrompt from snapshot to avoid overwriting user input.
      // If form.getValues('descriptionPrompt') !== (accommodation.descriptionPrompt || "") form.setValue('descriptionPrompt', accommodation.descriptionPrompt || "", { shouldDirty: true });

      if (form.getValues('description') !== (accommodation.description || "")) form.setValue('description', accommodation.description || "", { shouldDirty: true });
      
      console.log('[EditForm] Form values after individual setValue calls:', JSON.stringify(form.getValues(), null, 2));
    }
  }, [accommodation, form, resetFormAndImages]);

  const handleImageSelectionChange = useCallback((primaryId: string | null, items: StagedImageItem[]) => {
    setCurrentPrimaryImageId(primaryId);
    setCurrentStagedItems(items);
    form.trigger(); 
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
        if (primaryItem.isNew && primaryItem.file) { 
            finalThumbnailUrl = uploadedUrlsMap.get(primaryItem.id) || accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        } else if (!primaryItem.isNew && primaryItem.originalUrl) { 
            finalThumbnailUrl = primaryItem.originalUrl;
        } else { 
             finalThumbnailUrl = accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        }
    } else if (currentStagedItems.length > 0) { 
        const firstItem = currentStagedItems[0];
        if (firstItem.isNew && firstItem.file) {
            finalThumbnailUrl = uploadedUrlsMap.get(firstItem.id) || accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        } else if (!firstItem.isNew && firstItem.originalUrl) {
            finalThumbnailUrl = firstItem.originalUrl;
        } else {
            finalThumbnailUrl = accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        }
    } else { 
         finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
    }


    currentStagedItems.forEach(item => {
        if (item.isNew && item.file) { 
            const uploadedUrl = uploadedUrlsMap.get(item.id);
            if (uploadedUrl) finalImageUrls.push(uploadedUrl);
        } else if (!item.isNew && item.originalUrl) { 
            finalImageUrls.push(item.originalUrl);
        }
    });
    
    if (finalImageUrls.length === 0 && currentStagedItems.length === 0) { 
        finalImageUrls.push('https://placehold.co/600x400.png?data-ai-hint=placeholder view');
        finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
    } else if (finalImageUrls.length === 0 && finalThumbnailUrl && finalThumbnailUrl !== 'https://placehold.co/300x200.png?data-ai-hint=placeholder') {
        finalImageUrls.push(finalThumbnailUrl);
    } else if (finalImageUrls.length === 0) { 
        finalImageUrls.push('https://placehold.co/600x400.png?data-ai-hint=placeholder view');
    }

     if (!finalThumbnailUrl && finalImageUrls.length > 0 && finalImageUrls[0] !== 'https://placehold.co/600x400.png?data-ai-hint=placeholder view') { 
        finalThumbnailUrl = finalImageUrls[0];
    } else if (!finalThumbnailUrl) { 
        finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
    }

    const existingImageUrlsInFirestore = accommodation.images || [];
    const newImageUrlsSet = new Set(finalImageUrls.filter(url => url && url.startsWith('https://firebasestorage.googleapis.com')));
    
    const imagesToDeleteFromStorage = existingImageUrlsInFirestore
        .filter(url => url && url.startsWith('https://firebasestorage.googleapis.com') && !newImageUrlsSet.has(url));
    
    if (accommodation.thumbnailImage && 
        accommodation.thumbnailImage.startsWith('https://firebasestorage.googleapis.com') &&
        accommodation.thumbnailImage !== finalThumbnailUrl && 
        !newImageUrlsSet.has(accommodation.thumbnailImage) ) { 
            if (!imagesToDeleteFromStorage.includes(accommodation.thumbnailImage)) {
                 imagesToDeleteFromStorage.push(accommodation.thumbnailImage);
            }
    }
    
    const uniqueImagesToDelete = Array.from(new Set(imagesToDeleteFromStorage));

    for (const urlToDelete of uniqueImagesToDelete) {
        try {
            const imageRef = storageRef(storage, urlToDelete); 
            await deleteObject(imageRef);
            console.log(`Successfully deleted ${urlToDelete} from storage.`);
        } catch (deleteError: any) {
            if (deleteError.code === 'storage/object-not-found') {
                console.warn(`Image not found for deletion, possibly already deleted or URL mismatch: ${urlToDelete}`);
            } else {
                console.error(`Failed to delete image ${urlToDelete} from storage:`, deleteError);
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
    };

    try {
      const accommodationDocRef = doc(db, "accommodations", accommodation.id);
      await updateDoc(accommodationDocRef, updatedAccommodationData);
      
      toast({ title: "Accommodation Updated", description: `${values.name} has been successfully updated.` });
      form.reset(values); 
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
                  <Input {...field} disabled={isSaving || isGeneratingDescription} />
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
                  <Input type="number" {...field} disabled={isSaving || isGeneratingDescription} />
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
                  <Input type="number" {...field} disabled={isSaving || isGeneratingDescription} />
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
                <Textarea rows={5} {...field} disabled={isSaving || isGeneratingDescription} />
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
    
