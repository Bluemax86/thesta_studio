
"use client";

import { useState, useEffect } from 'react';
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import type { BusinessType } from './BusinessTypeManager';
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
import { Loader2 } from 'lucide-react';

interface EditBusinessTypeDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onSave: (data: BusinessType, index: number | null) => void;
  businessType: BusinessType | null;
  businessTypeIndex: number | null;
  isSaving: boolean;
}

const formSchema = z.object({
  name: z.string().min(1, "Name is required."),
  synonyms: z.string().optional(),
  pinColor: z.string().regex(/^#[0-9A-F]{6}$/i, "Must be a valid hex color code."),
});

type FormValues = z.infer<typeof formSchema>;

export function EditBusinessTypeDialog({
  isOpen,
  onOpenChange,
  onSave,
  businessType,
  businessTypeIndex,
  isSaving,
}: EditBusinessTypeDialogProps) {
  
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      synonyms: '',
      pinColor: '#FF0000',
    },
  });

  useEffect(() => {
    if (isOpen) {
      form.reset({
        name: businessType?.name || '',
        synonyms: businessType?.synonyms.join(', ') || '',
        pinColor: businessType?.pinColor || '#FF0000',
      });
    }
  }, [isOpen, businessType, form]);

  const handleSubmit = (values: FormValues) => {
    const finalData: BusinessType = {
      name: values.name,
      synonyms: values.synonyms ? values.synonyms.split(',').map(s => s.trim()).filter(Boolean) : [],
      pinColor: values.pinColor,
    };
    onSave(finalData, businessTypeIndex);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{businessType ? 'Edit' : 'Add'} Business Type</DialogTitle>
          <DialogDescription>
            {businessType ? 'Update the' : 'Create a new'} business type details below.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4 py-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Type Name</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="e.g., Restaurant" disabled={isSaving} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="synonyms"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Synonyms (comma-separated)</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="food, cafe, diner" disabled={isSaving} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
             <FormField
              control={form.control}
              name="pinColor"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Pin Color</FormLabel>
                  <div className="flex items-center gap-2">
                    <FormControl>
                      <Input
                        type="color"
                        {...field}
                        className="p-1 h-10 w-14"
                        disabled={isSaving}
                      />
                    </FormControl>
                    <Input
                      {...field}
                      placeholder="#FF0000"
                      className="flex-1"
                      disabled={isSaving}
                    />
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className="pt-4">
              <DialogClose asChild>
                <Button type="button" variant="secondary" disabled={isSaving}>Cancel</Button>
              </DialogClose>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Save
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
