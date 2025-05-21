
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useState } from "react";
import { addDoc, collection } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage"; // Firebase Storage imports
import { db, storage } from "@/lib/firebase";
import type { Accommodation, AccommodationType } from "@/lib/types";
import { ACCOMMODATION_TYPES } from "@/lib/types";
import { generateAccommodationDescription } from "@/ai/flows/generate-accommodation-description-flow";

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
import { Loader2, Sparkles, UploadCloud } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Zod schema now expects URLs, which will be generated after upload
const formSchema = z.object({
  name: z.string().min(3, { message: "Name must be at least 3 characters." }),
  type: z.enum(ACCOMMODATION_TYPES, { required_error: "Please select an accommodation type." }),
  location: z.string().min(3, { message: "Location must be at least 3 characters." }),
  pricePerNight: z.coerce.number().min(1, { message: "Price must be at least 1." }),
  maxGuests: z.coerce.number().int().min(1, { message: "Max guests must be at least 1." }),
  amenities: z.string().min(1, {message: "Please list at least one amenity."}),
  descriptionPrompt: z.string().optional(),
  description: z.string().min(20, { message: "Description must be at least 20 characters." }),
  // These will store URLs, but the input fields will be type="file"
  thumbnailImage: z.string().url({ message: "A valid URL is required for the thumbnail." }).optional(),
  images: z.array(z.string().url()).optional(),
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
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  
  // State for file inputs
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [additionalFiles, setAdditionalFiles] = useState<FileList | null>(null);

  const form = useForm<AddAccommodationFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      type: "Villa",
      location: "",
      pricePerNight: 100,
      maxGuests: 2,
      amenities: "WiFi, Kitchenette",
      descriptionPrompt: "",
      description: "",
      // thumbnailImage and images will be populated after upload
    },
  });

  // Helper function to upload a single file to Firebase Storage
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
            throw new Error("AI did not return a description.");
        }
    } catch (error) {
        console.error("Error generating AI description:", error);
        toast({ title: "AI Description Error", description: String(error), variant: "destructive" });
    } finally {
        setIsGeneratingDescription(false);
    }
  };

  async function onSubmit(values: AddAccommodationFormValues) {
    setIsSaving(true);
    let uploadedThumbnailUrl = "https://placehold.co/300x200.png?data-ai-hint=placeholder"; // Default placeholder
    const uploadedImageUrls: string[] = [];

    try {
      // Upload thumbnail image if selected
      if (thumbnailFile) {
        const timestamp = Date.now();
        const thumbnailPath = `accommodations_images/${timestamp}_${thumbnailFile.name}`;
        uploadedThumbnailUrl = await uploadFile(thumbnailFile, thumbnailPath);
      } else {
         toast({ title: "Thumbnail Required", description: "Please select a thumbnail image.", variant: "destructive" });
         setIsSaving(false);
         return;
      }

      // Upload additional images if selected
      if (additionalFiles && additionalFiles.length > 0) {
        for (let i = 0; i < additionalFiles.length; i++) {
          const file = additionalFiles[i];
          const timestamp = Date.now();
          const imagePath = `accommodations_images/${timestamp}_${file.name}`;
          const downloadURL = await uploadFile(file, imagePath);
          uploadedImageUrls.push(downloadURL);
        }
      }  
      if (uploadedImageUrls.length === 0) {
        // Add a default placeholder if no additional images were uploaded
        uploadedImageUrls.push("https://placehold.co/600x400.png?data-ai-hint=placeholder view");
      }


      const amenitiesArray = values.amenities.split(',').map(amenity => ({ name: amenity.trim() })).filter(a => a.name);
      const accommodationType: AccommodationType = values.type;

      const newAccommodationData: Omit<Accommodation, 'id'> = {
        name: values.name,
        type: accommodationType,
        location: values.location,
        pricePerNight: Number(values.pricePerNight),
        maxGuests: Number(values.maxGuests),
        description: values.description,
        thumbnailImage: uploadedThumbnailUrl,
        images: uploadedImageUrls,
        amenities: amenitiesArray,
        rating: 0,
        reviewsCount: 0,
      };

      await addDoc(collection(db, "accommodations"), newAccommodationData);
      
      toast({ title: "Accommodation Added", description: `${values.name} has been successfully added.` });
      form.reset();
      setThumbnailFile(null);
      setAdditionalFiles(null);
      // Clear file input visuals if possible (browser dependent)
      const thumbInput = document.getElementById('thumbnailImage-input') as HTMLInputElement;
      if (thumbInput) thumbInput.value = '';
      const addImagesInput = document.getElementById('additionalImages-input') as HTMLInputElement;
      if (addImagesInput) addImagesInput.value = '';

      onAccommodationAdded();
    } catch (error) {
      console.error("Error adding accommodation:", error);
      toast({ title: "Error", description: String(error), variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  const handleDialogClose = (open: boolean) => {
    if (!open) {
        form.reset();
        setThumbnailFile(null);
        setAdditionalFiles(null);
    }
    onOpenChange(open);
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleDialogClose}>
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
                      <Input placeholder="e.g., Seaside Cottage" {...field} disabled={isSaving || isGeneratingDescription} />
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
                        <Input placeholder="e.g., West Beach" {...field} disabled={isSaving || isGeneratingDescription} />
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
                        <Input type="number" placeholder="150" {...field} disabled={isSaving || isGeneratingDescription} />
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
                        <Input type="number" placeholder="2" {...field} disabled={isSaving || isGeneratingDescription} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="amenities"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Amenities (comma-separated)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., WiFi, Kitchen, Pool" {...field} disabled={isSaving || isGeneratingDescription} />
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
                      <Input placeholder="e.g., romantic getaway, family-friendly" {...field} disabled={isSaving || isGeneratingDescription} />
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
                      <Textarea rows={5} placeholder="Detailed description..." {...field} disabled={isSaving || isGeneratingDescription} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              {/* Thumbnail Image Upload */}
              <FormItem>
                <FormLabel htmlFor="thumbnailImage-input">Thumbnail Image</FormLabel>
                <FormControl>
                  <Input 
                    id="thumbnailImage-input"
                    type="file" 
                    accept="image/*"
                    onChange={(e) => setThumbnailFile(e.target.files ? e.target.files[0] : null)}
                    disabled={isSaving}
                    className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20"
                  />
                </FormControl>
                {thumbnailFile && <p className="text-sm text-muted-foreground mt-1">Selected: {thumbnailFile.name}</p>}
                <FormMessage>{form.formState.errors.thumbnailImage?.message}</FormMessage>
              </FormItem>

              {/* Additional Images Upload */}
              <FormItem>
                <FormLabel htmlFor="additionalImages-input">Additional Images (select multiple)</FormLabel>
                <FormControl>
                  <Input 
                    id="additionalImages-input"
                    type="file" 
                    multiple 
                    accept="image/*"
                    onChange={(e) => setAdditionalFiles(e.target.files)}
                    disabled={isSaving}
                    className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20"
                  />
                </FormControl>
                 {additionalFiles && additionalFiles.length > 0 && (
                  <ul className="list-disc list-inside text-sm text-muted-foreground mt-1">
                    {Array.from(additionalFiles).map(file => <li key={file.name}>{file.name}</li>)}
                  </ul>
                )}
                <FormMessage>{form.formState.errors.images?.message}</FormMessage>
              </FormItem>

              <DialogFooter className="pt-4">
                <DialogClose asChild>
                    <Button type="button" variant="outline" disabled={isSaving || isGeneratingDescription}>Cancel</Button>
                </DialogClose>
                <Button type="submit" disabled={isSaving || isGeneratingDescription}>
                  {isSaving && <Loader2 className="animate-spin mr-2" />}
                  {isSaving ? "Saving..." : "Save Accommodation"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
