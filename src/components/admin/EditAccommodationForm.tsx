
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useCallback, useState, useEffect } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import type { Accommodation, AccommodationType } from "@/lib/types";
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

const parseImageParts = (urlWithHint: string = '') => {
  if (!urlWithHint || typeof urlWithHint !== 'string') return { src: 'https://placehold.co/300x200.png', hint: 'placeholder image' };
  const src = urlWithHint.split('?')[0];
  let hint = 'accommodation image'; // Default hint
  try {
    const urlObj = new URL(urlWithHint);
    const hintParam = urlObj.searchParams.get('data-ai-hint');
    if (hintParam) {
        hint = hintParam.split(' ').slice(0, 2).join(' ');
    }
  } catch (e) {
    // If it's not a valid URL (e.g., a Firebase Storage URL), this will fail, which is fine.
  }
  return { src, hint };
};


export function EditAccommodationForm({ accommodation, onAccommodationUpdated }: EditAccommodationFormProps) {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  
  const [thumbnailToUpload, setThumbnailToUpload] = useState<File | null>(null);
  const [additionalImagesToUpload, setAdditionalImagesToUpload] = useState<File[]>([]);

  const [currentThumbnailUrl, setCurrentThumbnailUrl] = useState(accommodation.thumbnailImage);
  const [currentImageUrls, setCurrentImageUrls] = useState<string[]>(accommodation.images);


  const form = useForm<EditAccommodationFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: accommodation.name,
      type: accommodation.type,
      location: accommodation.location,
      pricePerNight: accommodation.pricePerNight,
      maxGuests: accommodation.maxGuests,
      amenities: accommodation.amenities.map(a => a.name).join(', '),
      descriptionPrompt: "",
      description: accommodation.description,
    },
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
    setCurrentThumbnailUrl(accommodation.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder');
    setCurrentImageUrls(accommodation.images && accommodation.images.length > 0 ? accommodation.images : ['https://placehold.co/600x400.png?data-ai-hint=placeholder view']);
  }, [accommodation, form]);


  const handleImageFilesChange = useCallback((thumbnailFile: File | null, additionalFiles: File[]) => {
    setThumbnailToUpload(thumbnailFile);
    setAdditionalImagesToUpload(additionalFiles);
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

    let finalThumbnailUrl = currentThumbnailUrl;
    let finalImageUrls = [...currentImageUrls]; 

    const newImagesWereUploaded = thumbnailToUpload || additionalImagesToUpload.length > 0;

    if (newImagesWereUploaded) {
        console.log("New images are being uploaded. Replacing existing images. Old thumbnail:", currentThumbnailUrl, "Old images:", currentImageUrls);
        
        finalImageUrls = []; // Reset to an empty array for new images

        if (thumbnailToUpload) {
            const timestamp = Date.now();
            const thumbnailPath = `accommodations_images/${auth.currentUser.uid}/${accommodation.id}/thumb_${timestamp}_${thumbnailToUpload.name}`;
            finalThumbnailUrl = await uploadFile(thumbnailToUpload, thumbnailPath);
        } else if (additionalImagesToUpload.length > 0) {
            const firstAdditionalFile = additionalImagesToUpload[0];
            const timestamp = Date.now();
            const thumbnailPath = `accommodations_images/${auth.currentUser.uid}/${accommodation.id}/thumb_${timestamp}_${firstAdditionalFile.name}`;
            finalThumbnailUrl = await uploadFile(firstAdditionalFile, thumbnailPath);
        }
        // If only thumbnailToUpload was set, finalThumbnailUrl is now the new URL.
        // If only additionalImagesToUpload, first one is thumbnail.
        // If neither, finalThumbnailUrl remains currentThumbnailUrl (or its initial placeholder)

        const uploadedAdditionalUrls: string[] = [];
        for (const file of additionalImagesToUpload) {
            const timestamp = Date.now();
            let isFileUsedAsThumbnail = false;
            if (thumbnailToUpload === file && finalThumbnailUrl.includes(file.name)) {
                isFileUsedAsThumbnail = true;
            } else if (!thumbnailToUpload && additionalImagesToUpload[0] === file && finalThumbnailUrl.includes(file.name)) {
                isFileUsedAsThumbnail = true;
            }

            if (isFileUsedAsThumbnail) continue; // Skip if already uploaded as thumbnail

            const imagePath = `accommodations_images/${auth.currentUser.uid}/${accommodation.id}/img_${timestamp}_${file.name}`;
            const downloadURL = await uploadFile(file, imagePath);
            uploadedAdditionalUrls.push(downloadURL);
        }
        finalImageUrls.push(...uploadedAdditionalUrls); // Add all *newly* uploaded additional images.

        // Ensure thumbnail is in the images array if it was a new upload
        if (finalThumbnailUrl && finalThumbnailUrl !== currentThumbnailUrl && !finalImageUrls.includes(finalThumbnailUrl)) {
           finalImageUrls.unshift(finalThumbnailUrl);
        }
        
        finalImageUrls = Array.from(new Set(finalImageUrls)); // Deduplicate

        // Fallback if all images were somehow cleared and nothing new uploaded
        if (finalImageUrls.length === 0) {
            if (finalThumbnailUrl && !finalThumbnailUrl.includes('placehold.co')) {
                 finalImageUrls.push(finalThumbnailUrl);
            } else {
                finalImageUrls.push('https://placehold.co/600x400.png?data-ai-hint=placeholder+view');
                if (finalThumbnailUrl.includes('placehold.co')) {
                    // keep placeholder thumbnail if no real images uploaded
                } else if (!finalThumbnailUrl) { // This case should not happen if logic above is correct
                     finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
                }
            }
        }
        // Ensure thumbnail is a placeholder if no real images are present after upload logic
        if (finalImageUrls.every(url => url.includes('placehold.co')) && finalThumbnailUrl && !finalThumbnailUrl.includes('placehold.co')) {
           // This means only placeholder images are left in finalImageUrls, but thumbnail was real (it might have been the only real one and got "replaced" by being re-uploaded)
           // Keep the real finalThumbnailUrl if it was set from an upload. If not, it will be placeholder from initial state.
        } else if (finalImageUrls.every(url => url.includes('placehold.co')) && (!finalThumbnailUrl || finalThumbnailUrl.includes('placehold.co'))) {
             finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        }


    } else { // No new images uploaded
        // Ensure finalThumbnailUrl and finalImageUrls are at least placeholders if current ones are empty/invalid
        if (!finalThumbnailUrl) {
            finalThumbnailUrl = 'https://placehold.co/300x200.png?data-ai-hint=placeholder';
        }
        if (!finalImageUrls || finalImageUrls.length === 0) {
            finalImageUrls = ['https://placehold.co/600x400.png?data-ai-hint=placeholder view'];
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
      setThumbnailToUpload(null);
      setAdditionalImagesToUpload([]);
      
      // Update local state to reflect saved changes
      setCurrentThumbnailUrl(finalThumbnailUrl);
      setCurrentImageUrls(finalImageUrls);
      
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
                <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isSaving || isGeneratingDescription}>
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

        <div className="space-y-2">
            <FormLabel>Current Images</FormLabel>
            <p className="text-xs text-muted-foreground">To replace images, use the upload area below. Uploading new images will replace the entire current set with the newly uploaded ones.</p>
            {currentThumbnailUrl && (
                <div className="mb-2">
                    <p className="text-sm font-medium">Current Thumbnail:</p>
                    {(() => {
                        const { src: thumbSrc, hint: thumbHint } = parseImageParts(currentThumbnailUrl);
                        return <img src={thumbSrc} alt="Current thumbnail" className="w-32 h-20 object-cover rounded-md border" data-ai-hint={thumbHint} />;
                    })()}
                </div>
            )}
            {currentImageUrls && currentImageUrls.length > 0 && (
                <div>
                    <p className="text-sm font-medium">Current Additional Images:</p>
                    <div className="flex flex-wrap gap-2">
                    {currentImageUrls.map((url, index) => {
                       if (!url) return null;
                       const { src: imgSRC, hint: imgHint } = parseImageParts(url);
                       return <img key={index} src={imgSRC} alt={`Current image ${index + 1}`} className="w-24 h-16 object-cover rounded-md border" data-ai-hint={imgHint} />;
                    })}
                    </div>
                </div>
            )}
             {(!currentThumbnailUrl || currentThumbnailUrl.includes("placehold.co")) && (!currentImageUrls || currentImageUrls.length === 0 || currentImageUrls.every(url => url.includes("placehold.co"))) && (
                <p className="text-sm text-muted-foreground">No custom images have been uploaded yet. Placeholders are shown.</p>
            )}
        </div>

        <ImageUploadArea onFilesChange={handleImageFilesChange} maxImages={15} />
        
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
            setCurrentThumbnailUrl(accommodation.thumbnailImage);
            setCurrentImageUrls(accommodation.images);
            setThumbnailToUpload(null);
            setAdditionalImagesToUpload([]);
            // Consider adding a key to ImageUploadArea or a reset function to clear its internal state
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


    