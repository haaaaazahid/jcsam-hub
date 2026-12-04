import { useState, useRef } from "react";
import { uploadToCloudinary } from "@/services/cloudinaryService";
import { FiUpload, FiTrash2, FiImage, FiLoader } from "react-icons/fi";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

async function optimizeImage(file: File): Promise<File> {
  // Avoid spending upload time on already-small files.
  if (file.size <= 500 * 1024 || !file.type.startsWith("image/") || file.type === "image/gif" || file.type === "image/svg+xml") {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }

    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const optimized = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.82)
    );

    if (!optimized || optimized.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([optimized], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } catch {
    // Compression is an optimization, not a reason to block uploads.
    return file;
  }
}

async function uploadImageFile(file: File): Promise<string> {
  const optimizedFile = await optimizeImage(file);
  const result = await uploadToCloudinary(optimizedFile);

  if (!result?.success || !result?.secure_url) {
    throw new Error(result?.error || "Cloudinary upload failed");
  }

  return result.secure_url;
}

interface ImageUploaderProps {
  bucket: string;
  currentUrl?: string;
  onUpload: (url: string) => void;
  onRemove?: () => void;
  label?: string;
  className?: string;
  accept?: string;
}

export const ImageUploader = ({
  bucket: _bucket,
  currentUrl,
  onUpload,
  onRemove,
  label = "Upload Image",
  className = "",
  accept = "image/*",
}: ImageUploaderProps) => {
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Only image files are allowed");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("File too large (max 10MB)");
      return;
    }

    setUploading(true);

    try {
      const url = await uploadImageFile(file);
      onUpload(url);
      toast.success("Image uploaded!");
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploading(false);

      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {currentUrl && (
        <div className="relative group w-full rounded-lg overflow-hidden border border-border bg-muted">
          <img
            src={currentUrl}
            alt="Preview"
            className="w-full h-36 object-cover"
          />

          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="absolute top-2 right-2 p-1.5 rounded-lg bg-destructive text-destructive-foreground opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <FiTrash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border-2 border-dashed border-border hover:border-primary text-muted-foreground hover:text-primary transition-colors text-sm"
      >
        {uploading ? (
          <FiLoader className="animate-spin" />
        ) : (
          <FiUpload />
        )}

        {uploading ? "Uploading..." : label}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={handleUpload}
      />
    </div>
  );
};

// Multi-image uploader for sports
interface MultiImageUploaderProps {
  bucket: string;
  images: { id: string; url: string; caption: string }[];
  onAdd: (url: string, caption: string) => void;
  onDelete: (id: string) => void;
  onCaptionChange?: (id: string, caption: string) => void;
}

export const MultiImageUploader = ({
  bucket: _bucket,
  images,
  onAdd,
  onDelete,
}: MultiImageUploaderProps) => {
  const [uploading, setUploading] = useState(false);
  const [caption, setCaption] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Only image files are allowed");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("File too large (max 10MB)");
      return;
    }

    setUploading(true);

    try {
      const url = await uploadImageFile(file);
      onAdd(url, caption);
      setCaption("");
      toast.success("Image uploaded!");
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploading(false);

      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <input
          type="text"
          placeholder="Caption (optional)"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          className="w-full px-3 py-2 rounded-lg bg-muted border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary"
        />

        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 border-dashed border-border hover:border-primary text-muted-foreground hover:text-primary transition-colors text-sm font-medium"
        >
          {uploading ? (
            <FiLoader className="animate-spin" />
          ) : (
            <FiUpload />
          )}

          {uploading ? "Uploading..." : "Add Image"}
        </button>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleUpload}
        />
      </div>

      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <AnimatePresence>
            {images.map((img) => (
              <motion.div
                key={img.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="relative group rounded-lg overflow-hidden border border-border bg-muted aspect-video"
              >
                <img
                  src={img.url}
                  alt={img.caption}
                  className="w-full h-full object-cover"
                />

                {img.caption && (
                  <div className="absolute bottom-0 inset-x-0 bg-foreground/60 text-background text-xs px-2 py-1 truncate">
                    {img.caption}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onDelete(img.id)}
                  className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-destructive text-destructive-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <FiTrash2 className="w-3 h-3" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {images.length === 0 && (
        <div className="flex flex-col items-center justify-center py-6 rounded-lg border border-dashed border-border text-muted-foreground text-sm gap-2">
          <FiImage className="w-6 h-6" />
          <span>No images yet</span>
        </div>
      )}
    </div>
  );
};

export default ImageUploader;
